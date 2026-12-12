package grpcui

import (
	"context"

	"github.com/golang/protobuf/jsonpb"
	"github.com/golang/protobuf/proto"
	"github.com/jhump/protoreflect/dynamic"
	"google.golang.org/grpc"
	"google.golang.org/grpc/encoding"
	"google.golang.org/grpc/mem"
)

// grpcurl uses v1 dynamic messages. The default gRPC codec adapts them to v2
// by calling Descriptor on a nil *dynamic.Message and recovering the fault.
// That can terminate the process on Windows/amd64 (golang/go#81238). Use the
// same wire methods directly, delegating generated messages to gRPC.
type dynamicCodec struct{ encoding.CodecV2 }

// ForceCodecV2 uses Name as the wire subtype. Keep the default application/grpc.
func (dynamicCodec) Name() string { return "" }

func (c dynamicCodec) Marshal(v any) (mem.BufferSlice, error) {
	msg, ok := v.(*dynamic.Message)
	if !ok {
		return c.CodecV2.Marshal(v)
	}
	data, err := msg.Marshal()
	if err != nil {
		return nil, err
	}
	return mem.BufferSlice{mem.SliceBuffer(data)}, nil
}

func (c dynamicCodec) Unmarshal(data mem.BufferSlice, v any) error {
	msg, ok := v.(*dynamic.Message)
	if !ok {
		return c.CodecV2.Unmarshal(data, v)
	}
	// Byte fields can outlive the pooled gRPC receive buffers.
	return msg.Unmarshal(data.Materialize())
}

// Scope the codec to the dynamic invocation, including all streaming modes.
// Never replace the process-wide codec or change reflection and health calls.
type dynamicChannel struct{ grpc.ClientConnInterface }

var dynamicCallCodec = grpc.ForceCodecV2(dynamicCodec{encoding.GetCodecV2("proto")})

func (c dynamicChannel) Invoke(ctx context.Context, method string, req, reply any, opts ...grpc.CallOption) error {
	return c.ClientConnInterface.Invoke(ctx, method, req, reply, append(opts, dynamicCallCodec)...)
}

func (c dynamicChannel) NewStream(ctx context.Context, desc *grpc.StreamDesc, method string, opts ...grpc.CallOption) (grpc.ClientStream, error) {
	return c.ClientConnInterface.NewStream(ctx, desc, method, append(opts, dynamicCallCodec)...)
}

// jsonpb also adapts the contents of Any to v2. Expose only the wire and
// JSON methods it needs, not the instance-specific Descriptor/XXX_MessageName.
// This retains the original dynamic message's extensions and nesting limits.
type dynamicPayload interface {
	proto.Message
	jsonpb.JSONPBMarshaler
	jsonpb.JSONPBUnmarshaler
	Marshal() ([]byte, error)
	Unmarshal([]byte) error
}

type anyPayload struct{ dynamicPayload }
type dynamicAnyResolver struct{ jsonpb.AnyResolver }

func (r dynamicAnyResolver) Resolve(url string) (proto.Message, error) {
	msg, err := r.AnyResolver.Resolve(url)
	if err != nil {
		// An Any can refer to a registered type absent from the service schema.
		// Unknown request types must still fail rather than using a placeholder.
		return dynamic.AnyResolver(nil).Resolve(url)
	}
	if dm, ok := msg.(*dynamic.Message); ok {
		return &anyPayload{dm}, nil
	}
	return msg, nil
}
