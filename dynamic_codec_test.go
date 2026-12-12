package grpcui

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"

	"github.com/fullstorydev/grpcurl"
	"github.com/golang/protobuf/jsonpb"
	"github.com/jhump/protoreflect/desc"
	"github.com/jhump/protoreflect/dynamic"
	"google.golang.org/grpc/encoding"
	"google.golang.org/grpc/mem"
	"google.golang.org/protobuf/types/known/anypb"
	"google.golang.org/protobuf/types/known/wrapperspb"
)

func TestDynamicCodecInteroperatesWithGeneratedMessages(t *testing.T) {
	t.Parallel()
	codec := dynamicCodec{encoding.GetCodecV2("proto")}
	generated := wrapperspb.Bytes([]byte("original"))
	md, err := desc.LoadMessageDescriptorForMessage(generated)
	if err != nil {
		t.Fatal(err)
	}
	wire, err := codec.Marshal(generated)
	if err != nil {
		t.Fatal(err)
	}
	raw := wire.Materialize()
	wire.Free()
	dm := dynamic.NewMessage(md)
	if err := codec.Unmarshal(mem.BufferSlice{mem.SliceBuffer(raw[:1]), mem.SliceBuffer(raw[1:])}, dm); err != nil {
		t.Fatal(err)
	}
	clear(raw)
	reply, err := codec.Marshal(dm)
	if err != nil {
		t.Fatal(err)
	}
	defer reply.Free()
	var received wrapperspb.BytesValue
	if err := codec.Unmarshal(reply, &received); err != nil || !bytes.Equal(received.Value, generated.Value) {
		t.Fatalf("round trip: %q, %v", received.Value, err)
	}
	if err := codec.Unmarshal(mem.BufferSlice{mem.SliceBuffer{0x0a, 0xff}}, dm); err == nil {
		t.Fatal("accepted a truncated payload")
	}
}

func TestDynamicAnyUsesSuppliedSchemaInBothDirections(t *testing.T) {
	t.Parallel()
	source, err := grpcurl.DescriptorSourceFromFileDescriptors(invokeRetentionMethod(t).GetFile())
	if err != nil {
		t.Fatal(err)
	}
	const typeURL = "type.googleapis.com/test.Payload"
	decoder := jsonpb.Unmarshaler{AnyResolver: dynamicAnyResolver{grpcurl.AnyResolverFromDescriptorSource(source)}}
	var msg anypb.Any
	if err := decoder.Unmarshal(strings.NewReader(`{"@type":"`+typeURL+`","payload":"hi"}`), &msg); err != nil {
		t.Fatal(err)
	}
	if msg.TypeUrl != typeURL || string(msg.Value) != "\x0a\x02hi" {
		t.Fatalf("unexpected wire payload: %v", &msg)
	}
	result := responseToJSON(source, &msg, false)
	var decoded map[string]string
	if result.IsError || json.Unmarshal(result.Data, &decoded) != nil || decoded["@type"] != typeURL || decoded["payload"] != "hi" {
		t.Fatalf("unexpected JSON: %s", result.Data)
	}
	var known anypb.Any
	if err := decoder.Unmarshal(strings.NewReader(`{"@type":"type.googleapis.com/google.protobuf.StringValue","value":"ok"}`), &known); err != nil || string(known.Value) != "\x0a\x02ok" {
		t.Fatalf("registered type missing from schema: %v, %v", &known, err)
	}
	if err := decoder.Unmarshal(strings.NewReader(`{"@type":"type.googleapis.com/test.Unknown"}`), &anypb.Any{}); err == nil {
		t.Fatal("accepted an unknown request type")
	}
}
