package standalone

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHomeBootstrapOnlyReturnsExplicitLauncherTarget(t *testing.T) {
	for _, target := range []string{"", "localhost:50051"} {
		handler := Handler(nil, "direct.example:50051", nil, nil,
			WithInitialScanTarget(target), WithDefaultMetadata([]string{"authorization: private"}))
		home := httptest.NewRecorder()
		handler.ServeHTTP(home, httptest.NewRequest(http.MethodGet, "/api/bootstrap?view=home", nil))
		var fields map[string]string
		if home.Code != http.StatusOK || json.Unmarshal(home.Body.Bytes(), &fields) != nil ||
			fields["initialScanTarget"] != target {
			t.Fatalf("unexpected Home fields: %v, status %d", fields, home.Code)
		}
		delete(fields, "initialScanTarget")
		if len(fields) != 0 {
			t.Fatalf("Home received %d extra fields", len(fields))
		}
		full := httptest.NewRecorder()
		handler.ServeHTTP(full, httptest.NewRequest(http.MethodGet, "/api/bootstrap", nil))
		var bootstrap bootstrapResponse
		if json.Unmarshal(full.Body.Bytes(), &bootstrap) != nil || bootstrap.InitialScanTarget != target ||
			len(bootstrap.DefaultMetadata) != 1 || bootstrap.DefaultMetadata[0].Value != "private" {
			t.Fatal("protocol workbench bootstrap lost the configured metadata or launch target")
		}
	}
}
