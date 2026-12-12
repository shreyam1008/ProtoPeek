package grpcui

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"mime"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/golang/protobuf/jsonpb" //lint:ignore SA1019 we have to import this because it appears in grpcurl APIs used herein
	"github.com/golang/protobuf/proto"  //lint:ignore SA1019 we have to import this because it appears in grpcurl APIs used herein
	"github.com/golang/protobuf/protoc-gen-go/descriptor"
	"github.com/jhump/protoreflect/desc"
	"github.com/jhump/protoreflect/desc/protoprint"
	// Services need not import the standard google.rpc status details in their
	// schemas. Register them for grpcurl's descriptor-first Any fallback.
	_ "google.golang.org/genproto/googleapis/rpc/errdetails"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"

	"github.com/fullstorydev/grpcurl"
	"github.com/shreyam1008/ProtoPeek/internal"
)

const (
	maxInvokeRequestBodyBytes      = 8 << 20
	maxInvokeRetainedResponses     = 512
	maxInvokeRetainedResponseBytes = 8 << 20
	maxInvokeDuration              = 60 * time.Second
	invokeLimitResponseCount       = "response-count"
	invokeLimitResponseBytes       = "response-bytes"
	invokeLimitDuration            = "duration"
)

var (
	errInvokeResponseCountLimit = errors.New("ProtoPeek retained response count limit reached")
	errInvokeResponseBytesLimit = errors.New("ProtoPeek retained response byte limit reached")
	errInvokeDurationLimit      = errors.New("ProtoPeek invoke duration limit reached")
)

// RPCInvokeHandler returns an HTTP handler that can be used to invoke RPCs. The
// request includes request data, header metadata, and an optional timeout.
//
// The handler accepts POST requests with JSON bodies and returns a JSON payload
// in response. The URI path should name an RPC method ("/service/method"). The
// format of the request and response bodies matches the formats sent and
// expected by the JavaScript client code embedded in WebFormContents.
//
// The returned handler expects to serve "/". If it will instead be handling a
// sub-path (e.g. handling "/rpc/invoke/") then use http.StripPrefix.
//
// Note that the returned handler does not implement any CSRF protection. To
// provide that, you will need to wrap the returned handler with one that first
// enforces CSRF checks.
func RPCInvokeHandler(ch grpc.ClientConnInterface, descs []*desc.MethodDescriptor) http.Handler {
	return RPCInvokeHandlerWithOptions(ch, descs, InvokeOptions{})
}

// InvokeOptions contains optional arguments when creating a gRPCui invocation
// handler.
type InvokeOptions struct {
	// The set of metadata to add to all outgoing RPCs. If the invocation
	// request includes conflicting metadata, these values override, and the
	// values in the request will not be sent.
	ExtraMetadata []string
	// The set of HTTP header names that will be preserved. These are HTTP
	// request headers included in the invocation request that will be added as
	// request metadata when invoking the RPC. If the invocation request
	// includes conflicting metadata, the values in the HTTP request headers
	// will override, and the values in the request will not be sent.
	PreserveHeaders []string
	// Whether or not default values should be emitted in the JSON response
	EmitDefaults bool
	// MaxDuration is a ProtoPeek-owned wall for one invocation. Zero uses the
	// built-in 60-second safety wall; larger values are capped at that wall.
	MaxDuration time.Duration
	// If verbosity is greater than zero, the handler may log events, such as
	// cases where the request included metadata that conflicts with the
	// ExtraMetadata and PreserveHeaders fields above. It is an int, instead
	// of a bool "verbose" flag, so that additional logs may be added in the
	// future and the caller control how detailed those logs will be.
	Verbosity int
}

// RPCInvokeHandlerWithOptions is the same as RPCInvokeHandler except that it
// accepts an additional argument, options. This can be used to add extra
// request metadata to all RPCs invoked.
func RPCInvokeHandlerWithOptions(ch grpc.ClientConnInterface, descs []*desc.MethodDescriptor, options InvokeOptions) http.Handler {
	return rpcInvokeHandlerWithLimits(ch, descs, options, invokeSafetyLimits{maxDuration: options.MaxDuration})
}

type invokeSafetyLimits struct {
	maxDuration        time.Duration
	streamWriteTimeout time.Duration
	onEvent            func(rpcStreamEvent) error
	now                func() time.Time
}

func rpcInvokeHandlerWithLimits(ch grpc.ClientConnInterface, descs []*desc.MethodDescriptor, options InvokeOptions, limits invokeSafetyLimits) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			w.Header().Set("Allow", "POST")
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		contentType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || !strings.EqualFold(contentType, "application/json") {
			http.Error(w, "Request must be JSON", http.StatusUnsupportedMediaType)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, maxInvokeRequestBodyBytes)

		method := strings.TrimPrefix(r.URL.Path, "/")

		for _, md := range descs {
			if md.GetFullyQualifiedName() == method {
				descSource, err := grpcurl.DescriptorSourceFromFileDescriptors(md.GetFile())
				if err != nil {
					http.Error(w, "Failed to create descriptor source: "+err.Error(), http.StatusInternalServerError)
					return
				}
				requestLimits := limits
				var stream *rpcStreamWriter
				if RPCInvokeStreamRequested(r) {
					stream, err = newRPCStreamWriter(w, limits.streamWriteTimeout)
					if err != nil {
						http.Error(w, "Streaming response deadlines are unsupported", http.StatusInternalServerError)
						return
					}
					defer stream.close()
					requestLimits.onEvent = stream.write
				}
				results, err := invokeRPCWithLimits(r.Context(), method, ch, descSource, r.Header, r.Body, &options, requestLimits)
				if stream != nil && stream.started {
					if stream.err == nil && results != nil {
						terminal := *results
						terminal.Responses = nil // Messages have already been delivered once.
						terminal.Headers = nil   // The headers event already delivered this evidence.
						finalObserved := results.finalStatusSeen && results.contextErr == nil && results.LocalLimit == nil && err == nil
						terminal.FinalStatusObserved = &finalObserved
						if !finalObserved {
							terminal.Error, terminal.Trailers, terminal.Timings.TrailersMs = nil, []rpcMetadata{}, nil
						}
						failure := ""
						if err != nil {
							if requestError, ok := err.(errBadInput); ok {
								failure = requestError.Error()
							} else {
								failure = "RPC relay ended before a final server status was observed."
							}
						} else if results.contextErr != nil && results.LocalLimit == nil {
							failure = "The local request ended before a final server status was observed."
							if errors.Is(results.contextErr, context.DeadlineExceeded) {
								failure = "The local request deadline expired before a final server status was observed."
							}
						}
						_ = stream.write(rpcStreamEvent{Type: "complete", Result: &terminal, RelayError: failure})
					}
					return
				}
				if err != nil {
					var maxBytesErr *http.MaxBytesError
					if errors.As(err, &maxBytesErr) {
						http.Error(w, "Request body is too large", http.StatusRequestEntityTooLarge)
						return
					}
					if _, ok := err.(errReadFail); ok {
						http.Error(w, "Failed to read request", 499)
						return
					}
					if _, ok := err.(errBadInput); ok {
						http.Error(w, "Failed to parse JSON: "+err.Error(), http.StatusBadRequest)
						return
					}
					http.Error(w, "Unexpected error: "+err.Error(), http.StatusInternalServerError)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				enc := json.NewEncoder(w)
				enc.SetIndent("", "  ")
				enc.Encode(results)
				return
			}
		}

		http.NotFound(w, r)
	})
}

// RPCMetadataHandler returns an HTTP handler that can be used to get metadata
// for a specified method.
//
// The handler accepts GET requests, using a query parameter to indicate the
// method whose schema metadata should be fetched. The response payload will be
// JSON. The format of the response body matches the format expected by the
// JavaScript client code embedded in WebFormContents.
func RPCMetadataHandler(methods []*desc.MethodDescriptor, files []*desc.FileDescriptor) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" {
			w.Header().Set("Allow", "GET")
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		method := r.URL.Query().Get("method")
		var results *schema
		if method == "*" {
			// This means gather *all* message types. This is used to
			// provide a drop-down for Any messages.
			results = gatherAllMessageMetadata(files)
		} else {
			for _, md := range methods {
				if md.GetFullyQualifiedName() == method {
					r, err := gatherMetadataForMethod(md)
					if err != nil {
						http.Error(w, "Failed to gather metadata for RPC Method", http.StatusUnprocessableEntity)
						return
					}

					results = r
					break
				}
			}
		}

		if results == nil {
			http.Error(w, "Unknown RPC Method", http.StatusUnprocessableEntity)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		enc := json.NewEncoder(w)

		enc.SetIndent("", "  ")
		// TODO: what if enc.Encode returns a non-I/O error?
		enc.Encode(results)
	})
}

// TODO(jaime, jhump): schema is playing double duty here. It's both a vehicle for all
// message and enum metadata. As well as RPC method scoped metadata for a single method.
// What if we wanted to load metadata for all methods? We should consider splitting this
// into 2 separate types for metadata to respond with accordingly.
type schema struct {
	RequestType   string                  `json:"requestType"`
	RequestStream bool                    `json:"requestStream"`
	MessageTypes  map[string][]fieldDef   `json:"messageTypes"`
	EnumTypes     map[string][]enumValDef `json:"enumTypes"`
	protoPrinter  protoprint.Printer
}

type fieldDef struct {
	Name        string      `json:"name"`
	ProtoName   string      `json:"protoName"`
	Type        fieldType   `json:"type"`
	OneOfFields []fieldDef  `json:"oneOfFields"`
	IsMessage   bool        `json:"isMessage"`
	IsEnum      bool        `json:"isEnum"`
	IsArray     bool        `json:"isArray"`
	IsMap       bool        `json:"isMap"`
	IsRequired  bool        `json:"isRequired"`
	DefaultVal  interface{} `json:"defaultVal"`
	Description string      `json:"description"`
}

type enumValDef struct {
	Num  int32  `json:"num"`
	Name string `json:"name"`
}

type fieldType string

const (
	typeString   fieldType = "string"
	typeBytes    fieldType = "bytes"
	typeInt32    fieldType = "int32"
	typeInt64    fieldType = "int64"
	typeSint32   fieldType = "sint32"
	typeSint64   fieldType = "sint64"
	typeUint32   fieldType = "uint32"
	typeUint64   fieldType = "uint64"
	typeFixed32  fieldType = "fixed32"
	typeFixed64  fieldType = "fixed64"
	typeSfixed32 fieldType = "sfixed32"
	typeSfixed64 fieldType = "sfixed64"
	typeFloat    fieldType = "float"
	typeDouble   fieldType = "double"
	typeBool     fieldType = "bool"
	typeOneOf    fieldType = "oneof"
)

var typeMap = map[descriptor.FieldDescriptorProto_Type]fieldType{
	descriptor.FieldDescriptorProto_TYPE_STRING:   typeString,
	descriptor.FieldDescriptorProto_TYPE_BYTES:    typeBytes,
	descriptor.FieldDescriptorProto_TYPE_INT32:    typeInt32,
	descriptor.FieldDescriptorProto_TYPE_INT64:    typeInt64,
	descriptor.FieldDescriptorProto_TYPE_SINT32:   typeSint32,
	descriptor.FieldDescriptorProto_TYPE_SINT64:   typeSint64,
	descriptor.FieldDescriptorProto_TYPE_UINT32:   typeUint32,
	descriptor.FieldDescriptorProto_TYPE_UINT64:   typeUint64,
	descriptor.FieldDescriptorProto_TYPE_FIXED32:  typeFixed32,
	descriptor.FieldDescriptorProto_TYPE_FIXED64:  typeFixed64,
	descriptor.FieldDescriptorProto_TYPE_SFIXED32: typeSfixed32,
	descriptor.FieldDescriptorProto_TYPE_SFIXED64: typeSfixed64,
	descriptor.FieldDescriptorProto_TYPE_FLOAT:    typeFloat,
	descriptor.FieldDescriptorProto_TYPE_DOUBLE:   typeDouble,
	descriptor.FieldDescriptorProto_TYPE_BOOL:     typeBool,
}

func gatherAllMessageMetadata(files []*desc.FileDescriptor) *schema {
	result := &schema{
		MessageTypes: map[string][]fieldDef{},
		EnumTypes:    map[string][]enumValDef{},
		protoPrinter: newProtoPrinter(),
	}
	for _, fd := range files {
		gatherAllMessages(fd.GetMessageTypes(), result)
	}
	return result
}

func gatherAllMessages(msgs []*desc.MessageDescriptor, result *schema) {
	for _, md := range msgs {
		result.visitMessage(md)
		gatherAllMessages(md.GetNestedMessageTypes(), result)
	}
}

func gatherMetadataForMethod(md *desc.MethodDescriptor) (*schema, error) {
	msg := md.GetInputType()
	result := &schema{
		RequestType:   msg.GetFullyQualifiedName(),
		RequestStream: md.IsClientStreaming(),
		MessageTypes:  map[string][]fieldDef{},
		EnumTypes:     map[string][]enumValDef{},
		protoPrinter:  newProtoPrinter(),
	}

	result.visitMessage(msg)

	return result, nil
}

func (s *schema) visitMessage(md *desc.MessageDescriptor) {
	if _, ok := s.MessageTypes[md.GetFullyQualifiedName()]; ok {
		// already visited
		return
	}

	fields := make([]fieldDef, 0, len(md.GetFields()))
	s.MessageTypes[md.GetFullyQualifiedName()] = fields

	oneOfsSeen := map[*desc.OneOfDescriptor]struct{}{}
	for _, fd := range md.GetFields() {
		ood := fd.GetOneOf()
		if ood != nil {
			if _, ok := oneOfsSeen[ood]; ok {
				// already processed this one
				continue
			}
			oneOfsSeen[ood] = struct{}{}
			fields = append(fields, s.processOneOf(ood))
		} else {
			fields = append(fields, s.processField(fd))
		}
	}

	s.MessageTypes[md.GetFullyQualifiedName()] = fields
}

func (s *schema) processField(fd *desc.FieldDescriptor) fieldDef {
	def := fieldDef{
		Name:       fd.GetJSONName(),
		ProtoName:  fd.GetName(),
		IsEnum:     fd.GetEnumType() != nil,
		IsMessage:  fd.GetMessageType() != nil,
		IsArray:    fd.IsRepeated() && !fd.IsMap(),
		IsMap:      fd.IsMap(),
		IsRequired: fd.IsRequired(),
		DefaultVal: fd.GetDefaultValue(),
	}

	if def.IsMap {
		// fd.GetDefaultValue returns empty map[interface{}]interface{}
		// as the default for map fields, but "encoding/json" refuses
		// to encode a map with interface{} keys (even if it's empty).
		// So we fix up the key type here.
		def.DefaultVal = map[string]interface{}{}
	}

	// 64-bit int values are represented as strings in JSON
	if i, ok := def.DefaultVal.(int64); ok {
		def.DefaultVal = fmt.Sprintf("%d", i)
	} else if u, ok := def.DefaultVal.(uint64); ok {
		def.DefaultVal = fmt.Sprintf("%d", u)
	} else if b, ok := def.DefaultVal.([]byte); ok && b == nil {
		// bytes fields may have []byte(nil) as default value, but
		// that gets rendered as JSON null, not empty array
		def.DefaultVal = []byte{}
	}

	switch fd.GetType() {
	case descriptor.FieldDescriptorProto_TYPE_ENUM:
		def.Type = fieldType(fd.GetEnumType().GetFullyQualifiedName())
		s.visitEnum(fd.GetEnumType())
		// DefaultVal will be int32 for enums, but we want to instead
		// send enum name as string
		if val, ok := def.DefaultVal.(int32); ok {
			valDesc := fd.GetEnumType().FindValueByNumber(val)
			if valDesc != nil {
				def.DefaultVal = valDesc.GetName()
			}
		}

	case descriptor.FieldDescriptorProto_TYPE_GROUP, descriptor.FieldDescriptorProto_TYPE_MESSAGE:
		def.Type = fieldType(fd.GetMessageType().GetFullyQualifiedName())
		s.visitMessage(fd.GetMessageType())

	default:
		def.Type = typeMap[fd.GetType()]
	}

	desc, err := s.protoPrinter.PrintProtoToString(fd)
	if err != nil {
		// generate simple description with no comments or options
		var label string
		if fd.IsRequired() {
			label = "required "
		} else if fd.IsRepeated() {
			label = "repeated "
		} else if fd.IsProto3Optional() || !fd.GetFile().IsProto3() {
			label = "optional "
		}
		desc = fmt.Sprintf("%s%s %s = %d;", label, def.Type, fd.GetName(), fd.GetNumber())
	}
	def.Description = desc

	return def
}

func (s *schema) processOneOf(ood *desc.OneOfDescriptor) fieldDef {
	choices := make([]fieldDef, len(ood.GetChoices()))
	for i, fd := range ood.GetChoices() {
		choices[i] = s.processField(fd)
	}
	return fieldDef{
		Name:        ood.GetName(),
		Type:        typeOneOf,
		OneOfFields: choices,
	}
}

func (s *schema) visitEnum(ed *desc.EnumDescriptor) {
	if _, ok := s.EnumTypes[ed.GetFullyQualifiedName()]; ok {
		// already visited
		return
	}

	enumVals := make([]enumValDef, len(ed.GetValues()))
	for i, evd := range ed.GetValues() {
		enumVals[i] = enumValDef{
			Num:  evd.GetNumber(),
			Name: evd.GetName(),
		}
	}

	s.EnumTypes[ed.GetFullyQualifiedName()] = enumVals
}

type errBadInput string

func (e errBadInput) Error() string {
	return string(e)
}

type errReadFail struct {
	err error
}

func (e errReadFail) Error() string {
	return e.err.Error()
}

func (e errReadFail) Unwrap() error {
	return e.err
}

func invokeRPC(ctx context.Context, methodName string, ch grpc.ClientConnInterface, descSource grpcurl.DescriptorSource, reqHdrs http.Header, body io.Reader, options *InvokeOptions) (*rpcResult, error) {
	return invokeRPCWithLimits(ctx, methodName, ch, descSource, reqHdrs, body, options, invokeSafetyLimits{maxDuration: maxInvokeDuration})
}

func invokeRPCWithLimits(ctx context.Context, methodName string, ch grpc.ClientConnInterface, descSource grpcurl.DescriptorSource, reqHdrs http.Header, body io.Reader, options *InvokeOptions, limits invokeSafetyLimits) (*rpcResult, error) {
	js, err := io.ReadAll(body)
	if err != nil {
		return nil, errReadFail{err: err}
	}

	var input rpcInput
	if err := json.Unmarshal(js, &input); err != nil {
		return nil, errBadInput(err.Error())
	}

	reqStats := rpcRequestStats{
		Total: len(input.Data),
	}
	decoder := jsonpb.Unmarshaler{AnyResolver: dynamicAnyResolver{grpcurl.AnyResolverFromDescriptorSource(descSource)}}
	var requestError error
	requestFunc := func(m proto.Message) error {
		if len(input.Data) == 0 {
			return io.EOF
		}
		req := input.Data[0]
		input.Data = input.Data[1:]
		if err := decoder.Unmarshal(bytes.NewReader(req), m); err != nil {
			detail := err.Error()
			if len(detail) > 768 {
				detail = detail[:768]
			}
			if reqStats.Sent > 0 {
				noun := "messages"
				if reqStats.Sent == 1 {
					noun = "message"
				}
				detail += fmt.Sprintf("; %d earlier %s may already have been processed", reqStats.Sent, noun)
			}
			requestError = errBadInput(fmt.Sprintf("Request message %d could not be converted to protobuf: %s", reqStats.Sent+1, strings.ToValidUTF8(detail, "?")))
			return status.Error(codes.InvalidArgument, requestError.Error())
		}
		reqStats.Sent++
		return nil
	}

	webFormHdrs := make(metadata.MD, len(input.Metadata))
	for _, hdr := range input.Metadata {
		webFormHdrs.Append(hdr.Name, hdr.Value)
	}
	invokeHdrs := options.computeHeaders(reqHdrs, webFormHdrs)

	if limits.maxDuration <= 0 || limits.maxDuration > maxInvokeDuration {
		limits.maxDuration = maxInvokeDuration
	}
	requestedTimeout := time.Duration(input.TimeoutSeconds * float32(time.Second))
	// If the timeout is too huge that it overflows int64, cap it off.
	if input.TimeoutSeconds > 0 && requestedTimeout < 0 {
		requestedTimeout = time.Duration(math.MaxInt64)
	}
	var cancelDeadline context.CancelFunc
	if requestedTimeout > 0 && requestedTimeout <= limits.maxDuration {
		ctx, cancelDeadline = context.WithTimeout(ctx, requestedTimeout)
	} else {
		var cancelOwnedWall context.CancelCauseFunc
		ctx, cancelOwnedWall = context.WithCancelCause(ctx)
		ownedWall := time.AfterFunc(limits.maxDuration, func() {
			cancelOwnedWall(errInvokeDurationLimit)
		})
		cancelDeadline = func() {
			ownedWall.Stop()
			cancelOwnedWall(nil)
		}
	}
	defer cancelDeadline()

	ctx, cancelLocalLimit := context.WithCancelCause(ctx)
	defer cancelLocalLimit(nil)
	now := limits.now
	if now == nil {
		now = time.Now
	}
	result := newRPCResultWithClock(descSource, options.EmitDefaults, &reqStats, now)
	result.maxDuration = limits.maxDuration
	result.cancelLocalLimit = cancelLocalLimit
	result.contextCause = func() error { return context.Cause(ctx) }
	result.contextError = func() error { return invokeContextError(ctx, result.now()) }
	result.onEvent = limits.onEvent
	if result.onEvent != nil {
		result.emit(rpcStreamEvent{Type: "started", TotalRequests: reqStats.Total})
		if result.streamErr != nil {
			return &result, result.streamErr
		}
	}
	invokeErr := grpcurl.InvokeRPC(ctx, descSource, dynamicChannel{ch}, methodName, invokeHdrs, &result, requestFunc)
	if !result.finalStatusSeen && result.contextErr == nil {
		result.contextErr = result.contextError()
	}
	// Disarm the local wall as soon as transport work returns. If a transport
	// error wins just before the wall, the timer must not relabel it while the
	// result is being finalized. A wall that actually fired has already won the
	// CancelCauseFunc race, so this remains a no-op for genuine local limits.
	cancelDeadline()
	result.finish()
	result.applyDurationLimit(limits.maxDuration)
	if result.streamErr != nil {
		return &result, result.streamErr
	}
	if result.LocalLimit != nil {
		return &result, nil
	}
	if requestError != nil {
		if result.onEvent != nil {
			return &result, requestError
		}
		return nil, requestError
	}
	if invokeErr != nil {
		if result.onEvent != nil {
			return &result, invokeErr
		}
		return nil, invokeErr
	}

	return &result, nil
}

// A transport can observe a reached deadline before the context timer publishes
// Err. Compare the same monotonic deadline when deciding whether final status
// was observed; an asynchronously delayed timer must not turn a local RST into
// evidence of the server's final gRPC status.
func invokeContextError(ctx context.Context, now time.Time) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if deadline, ok := ctx.Deadline(); ok && !now.Before(deadline) {
		return context.DeadlineExceeded
	}
	return nil
}

func (opts *InvokeOptions) overrideHeaders(reqHdrs http.Header) metadata.MD {
	hdrs := grpcurl.MetadataFromHeaders(opts.ExtraMetadata)
	for _, name := range opts.PreserveHeaders {
		vals := reqHdrs.Values(name)
		if opts.Verbosity > 0 {
			if existing := hdrs.Get(name); len(existing) > 0 {
				internal.LogInfof("preserving HTTP header %q, which overrides given extra header", name)
			}
		}
		hdrs.Set(name, vals...)
	}
	return hdrs
}

func (opts *InvokeOptions) computeHeaders(reqHdrs http.Header, webFormHdrs metadata.MD) []string {
	// add extra headers, overriding whatever was in the web form
	overrideHdrs := opts.overrideHeaders(reqHdrs)
	for k, v := range overrideHdrs {
		if opts.Verbosity > 0 {
			if existing := webFormHdrs.Get(k); len(existing) > 0 {
				internal.LogInfof("web form included metadata %q, but it will be ignored due to given extra/preserved headers", k)
			}
		}
		webFormHdrs[k] = v
	}

	// convert them back to the form that the grpcurl lib expects
	totalLen := 0
	keys := make([]string, 0, len(webFormHdrs))
	for k, vs := range webFormHdrs {
		totalLen += len(vs)
		keys = append(keys, k)
	}
	sort.Strings(keys)
	result := make([]string, 0, totalLen)
	for _, k := range keys {
		for _, v := range webFormHdrs[k] {
			result = append(result, fmt.Sprintf("%s: %s", k, v))
		}
	}
	return result
}

type rpcMetadata struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

type rpcInput struct {
	TimeoutSeconds float32           `json:"timeout_seconds"`
	Metadata       []rpcMetadata     `json:"metadata"`
	Data           []json.RawMessage `json:"data"`
}

type rpcResponseElement struct {
	Data      json.RawMessage `json:"message"`
	IsError   bool            `json:"isError"`
	Sequence  int             `json:"sequence,omitempty"`
	ElapsedMs *int64          `json:"elapsedMs,omitempty"`
}

type rpcRequestStats struct {
	Total int `json:"total"`
	Sent  int `json:"sent"`
}

type rpcError struct {
	Code    uint32               `json:"code"`
	Name    string               `json:"name"`
	Message string               `json:"message"`
	Details []rpcResponseElement `json:"details"`
}

type rpcTimings struct {
	HeadersMs      *float64 `json:"headersMs"`
	FirstMessageMs *float64 `json:"firstMessageMs"`
	TrailersMs     *float64 `json:"trailersMs"`
	TotalMs        float64  `json:"totalMs"`
}

type rpcLocalLimit struct {
	Reason                string  `json:"reason"`
	Message               string  `json:"message"`
	RetainedResponses     int     `json:"retainedResponses"`
	RetainedResponseBytes int     `json:"retainedResponseBytes"`
	MaxResponses          int     `json:"maxResponses"`
	MaxResponseBytes      int     `json:"maxResponseBytes"`
	MaxDurationSeconds    float64 `json:"maxDurationSeconds"`
}

type rpcResult struct {
	descSource          grpcurl.DescriptorSource
	emitDefaults        bool
	startedAt           time.Time
	now                 func() time.Time
	cancelLocalLimit    context.CancelCauseFunc
	contextCause        func() error
	contextError        func() error
	retainedBytes       int
	maxDuration         time.Duration
	finalStatusSeen     bool
	onEvent             func(rpcStreamEvent) error
	streamErr           error
	contextErr          error
	FinalStatusObserved *bool                `json:"finalStatusObserved,omitempty"`
	Headers             []rpcMetadata        `json:"headers"`
	Error               *rpcError            `json:"error"`
	Responses           []rpcResponseElement `json:"responses"`
	Requests            *rpcRequestStats     `json:"requests"`
	Trailers            []rpcMetadata        `json:"trailers"`
	Timings             rpcTimings           `json:"timings"`
	LocalLimit          *rpcLocalLimit       `json:"localLimit"`
}

func newRPCResult(descSource grpcurl.DescriptorSource, emitDefaults bool, requests *rpcRequestStats) rpcResult {
	return newRPCResultWithClock(descSource, emitDefaults, requests, time.Now)
}

func newRPCResultWithClock(descSource grpcurl.DescriptorSource, emitDefaults bool, requests *rpcRequestStats, now func() time.Time) rpcResult {
	return rpcResult{
		descSource:   descSource,
		emitDefaults: emitDefaults,
		startedAt:    now(),
		now:          now,
		maxDuration:  maxInvokeDuration,
		Headers:      make([]rpcMetadata, 0),
		Responses:    make([]rpcResponseElement, 0),
		Requests:     requests,
		Trailers:     make([]rpcMetadata, 0),
	}
}

func (*rpcResult) OnResolveMethod(*desc.MethodDescriptor) {}

func (*rpcResult) OnSendHeaders(metadata.MD) {}

func (r *rpcResult) OnReceiveHeaders(md metadata.MD) {
	elapsedMs := r.elapsedMilliseconds()
	if r.Timings.HeadersMs == nil {
		r.Timings.HeadersMs = &elapsedMs
	}
	r.Headers = responseMetadata(md)
	r.emit(rpcStreamEvent{Type: "headers", Headers: r.Headers, ElapsedMs: &elapsedMs})
}

func (r *rpcResult) OnReceiveResponse(m proto.Message) {
	if r.LocalLimit != nil {
		return
	}
	if len(r.Responses) >= maxInvokeRetainedResponses {
		r.stopAtLocalLimit(invokeLimitResponseCount, errInvokeResponseCountLimit)
		return
	}
	elapsedMs := r.elapsedMilliseconds()
	if r.Timings.FirstMessageMs == nil {
		r.Timings.FirstMessageMs = &elapsedMs
	}
	response := responseToJSON(r.descSource, m, r.emitDefaults)
	response.Sequence = len(r.Responses) + 1
	responseElapsedMs := int64(elapsedMs)
	response.ElapsedMs = &responseElapsedMs
	if len(response.Data) > maxInvokeRetainedResponseBytes-r.retainedBytes {
		r.stopAtLocalLimit(invokeLimitResponseBytes, errInvokeResponseBytesLimit)
		return
	}
	r.Responses = append(r.Responses, response)
	r.retainedBytes += len(response.Data)
	r.emit(rpcStreamEvent{Type: "message", Response: &response})
}

func (r *rpcResult) emit(event rpcStreamEvent) {
	if r.onEvent == nil || r.streamErr != nil {
		return
	}
	if err := r.onEvent(event); err != nil {
		r.streamErr = err
		if r.cancelLocalLimit != nil {
			r.cancelLocalLimit(err)
		}
	}
}

func (r *rpcResult) stopAtLocalLimit(reason string, cause error) {
	if r.LocalLimit != nil {
		return
	}
	r.LocalLimit = &rpcLocalLimit{
		Reason: reason,
		Message: fmt.Sprintf(
			"ProtoPeek stopped this RPC after retaining %d response messages (%d serialized bytes); the server's final gRPC status was not observed.",
			len(r.Responses),
			r.retainedBytes,
		),
		RetainedResponses:     len(r.Responses),
		RetainedResponseBytes: r.retainedBytes,
		MaxResponses:          maxInvokeRetainedResponses,
		MaxResponseBytes:      maxInvokeRetainedResponseBytes,
		MaxDurationSeconds:    r.maxDuration.Seconds(),
	}
	if r.cancelLocalLimit != nil {
		r.cancelLocalLimit(cause)
	}
}

func (r *rpcResult) stopAtDurationLimit(duration time.Duration) {
	r.Error = nil
	r.Trailers = make([]rpcMetadata, 0)
	r.Timings.TrailersMs = nil
	r.LocalLimit = &rpcLocalLimit{
		Reason: invokeLimitDuration,
		Message: fmt.Sprintf(
			"ProtoPeek stopped this RPC at its %g-second local wall limit; the server's final gRPC status was not observed.",
			duration.Seconds(),
		),
		RetainedResponses:     len(r.Responses),
		RetainedResponseBytes: r.retainedBytes,
		MaxResponses:          maxInvokeRetainedResponses,
		MaxResponseBytes:      maxInvokeRetainedResponseBytes,
		MaxDurationSeconds:    duration.Seconds(),
	}
}

func (r *rpcResult) applyDurationLimit(duration time.Duration) {
	if r.finalStatusSeen || r.contextCause == nil || !errors.Is(r.contextCause(), errInvokeDurationLimit) {
		return
	}
	r.stopAtDurationLimit(duration)
}

func (r *rpcResult) OnReceiveTrailers(stat *status.Status, md metadata.MD) {
	if r.LocalLimit != nil {
		return
	}
	if r.onEvent != nil && r.contextError != nil {
		if err := r.contextError(); err != nil {
			r.contextErr = err
			return
		}
	}
	if r.contextCause != nil && errors.Is(r.contextCause(), errInvokeDurationLimit) {
		return
	}
	r.finalStatusSeen = true
	elapsedMs := r.elapsedMilliseconds()
	if r.Timings.TrailersMs == nil {
		r.Timings.TrailersMs = &elapsedMs
	}
	r.Trailers = responseMetadata(md)
	r.Error = toRpcError(r.descSource, stat, r.emitDefaults)
}

func (r *rpcResult) finish() {
	r.Timings.TotalMs = r.elapsedMilliseconds()
}

func (r *rpcResult) elapsedMilliseconds() float64 {
	elapsed := r.now().Sub(r.startedAt)
	if elapsed < 0 {
		return 0
	}
	return float64(elapsed.Microseconds()) / 1000
}

func responseMetadata(md metadata.MD) []rpcMetadata {
	keys := make([]string, 0, len(md))
	for k := range md {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	ret := make([]rpcMetadata, 0, len(md))
	for _, k := range keys {
		vals := md[k]
		for _, v := range vals {
			if strings.HasSuffix(k, "-bin") {
				v = base64.StdEncoding.EncodeToString([]byte(v))
			}
			ret = append(ret, rpcMetadata{Name: k, Value: v})
		}
	}
	return ret
}

func toRpcError(descSource grpcurl.DescriptorSource, stat *status.Status, emitDefaults bool) *rpcError {
	if stat.Code() == codes.OK {
		return nil
	}

	details := stat.Proto().Details
	msgs := make([]rpcResponseElement, len(details))
	for i, d := range details {
		msgs[i] = responseToJSON(descSource, d, emitDefaults)
	}
	return &rpcError{
		Code:    uint32(stat.Code()),
		Name:    stat.Code().String(),
		Message: stat.Message(),
		Details: msgs,
	}
}

func responseToJSON(descSource grpcurl.DescriptorSource, msg proto.Message, emitDefaults bool) rpcResponseElement {
	anyResolver := dynamicAnyResolver{grpcurl.AnyResolverFromDescriptorSourceWithFallback(descSource)}
	jsm := jsonpb.Marshaler{EmitDefaults: emitDefaults, OrigName: true, Indent: "  ", AnyResolver: anyResolver}
	var b bytes.Buffer
	if err := jsm.Marshal(&b, msg); err == nil {
		return rpcResponseElement{Data: json.RawMessage(b.Bytes())}
	} else {
		b, err := json.Marshal(err.Error())
		if err != nil {
			// unable to marshal err message to JSON?
			// should never happen... here's a dumb fallback
			b = []byte(strconv.Quote(err.Error()))
		}
		return rpcResponseElement{Data: b, IsError: true}
	}
}
