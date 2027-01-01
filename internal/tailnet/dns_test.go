package tailnet

import (
	"strings"
	"testing"
)

func TestMagicDNSRequiresEnabledMatchingNetworkAndPeerIP(t *testing.T) {
	const status = `{"CurrentTailnet":{"MagicDNSSuffix":"LAB.ts.net","MagicDNSEnabled":true},
	"Peer":{"one":{"DNSName":"Web.lab.ts.net.","TailscaleIPs":["100.64.1.1"],"LastProtocol":"wg-v1-ts-pqh-v1"}}}`
	got, err := parseStatus([]byte(status))
	if err != nil || len(got.Peers) != 1 || got.Peers[0].ServiceDNS != "web.lab.ts.net" ||
		got.Peers[0].LastProtocol != "wg-v1-ts-pqh-v1" || got.Peers[0].Connection != "idle" {
		t.Fatalf("wrong DNS or historical evidence: %+v %v", got, err)
	}
	for _, input := range []string{
		strings.Replace(status, "true", "false", 1),
		strings.Replace(status, `"100.64.1.1"`, "", 1),
		strings.Replace(status, "LAB.ts.net", "wrong.ts.net", 1),
	} {
		if got, err := parseStatus([]byte(input)); err != nil || got.Peers[0].ServiceDNS != "" {
			t.Fatalf("unexpected DNS draft for %s", input)
		}
	}
	for _, name := range []string{"web.host", "-a", "x-", "a:80", "x@host", "a/", "foo?", "a\n", "tést", strings.Repeat("a", 64)} {
		if serviceDNS(name+".lab.ts.net", "lab.ts.net") != "" {
			t.Errorf("allowed device %q", name)
		}
	}
	if serviceDNS("1.2.3.0x7f", "2.3.0x7f") != "" || serviceDNS("1.2.3.4", "2.3.4") != "" {
		t.Error("numeric target allowed")
	}
}
