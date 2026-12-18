package siteactivity

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestHARProjectionOnlyReportsOriginAndKnownMeasurements(t *testing.T) {
	report, err := Read(strings.NewReader(`{"log":{"entries":[
	{"request":{"method":"POST","url":"https://secret:secret@ExAmple.org:443/secret?t=secret#secret","bodySize":5,"headers":[{"value":"secret"}]},"time":10.2,"response":{"status":503,"bodySize":0,"content":{"text":"secret"}}},
	{"request":{"method":"GET","url":"https://example.org/","bodySize":-1},"response":{"status":200,"bodySize":-1}},
	{"request":{"method":"GET","url":"data:text/plain,secret"}},
	{"request":{"method":"GET","url":"https://example.org/secret"},"response":{"status":-1}},
	{"request":{"method":"GET","url":"http://[::1]:8080/secret"},"response":{"status":0}}
	]}}`))
	if err != nil || len(report.Entries) != 3 || len(report.Origins) != 2 || report.Skipped != 2 {
		t.Fatal(err, report)
	}
	want := Origin{Origin: "https://example.org", Count: 2, Errors: 1, Sent: 5, SentKnown: 1, ReceivedKnown: 1}
	if report.Origins[0] != want || report.Origins[1].Origin != "http://[::1]:8080" || report.Entries[1].Received != nil || report.Entries[0].Received == nil {
		t.Fatal(report)
	}
	out, _ := json.Marshal(report)
	if strings.Contains(string(out), "secret") {
		t.Fatal("sensitive HAR content retained")
	}
	if roundTrip, err := Read(strings.NewReader(string(out))); err != nil || roundTrip.Origins[0] != want {
		t.Fatal("compact round trip", err)
	}
}

func TestSiteRejectsRawInputAndUnboundedRecords(t *testing.T) {
	for _, origin := range []string{"https://test.invalid/secret", "https://user@test.invalid", "https://test.invalid?secret", "https://test.invalid#secret", "file:///secret", "https://test.invalid:99999"} {
		if _, err := Review(Capture{Entries: []Entry{{Origin: origin, Method: "GET", Status: 200}}}); err != ErrEntries {
			t.Error(origin, err)
		}
	}
	for _, raw := range []string{`{"foo":"secret"}`, `{"entries":[` + strings.Repeat(`{},`, MaxEntries) + `{}]}`, `{"log":{"entries":[]}} {}`} {
		if _, err := Read(strings.NewReader(raw)); err != ErrCapture {
			t.Fatal(err)
		}
	}
}
