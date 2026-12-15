package localshare

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net"
	"time"

	"golang.org/x/net/ipv4"
)

const multicast = "224.0.0.168:53318"

type announcement struct {
	Protocol    string `json:"protocol"`
	Name        string `json:"name"`
	Fingerprint string `json:"fingerprint"`
	Port        int    `json:"port"`
	Ask         bool   `json:"ask"`
}

func listenNearby() (*net.UDPConn, error) {
	group, _ := net.ResolveUDPAddr("udp4", multicast)
	conn, err := net.ListenMulticastUDP("udp4", nil, group)
	if err != nil {
		return nil, err
	}
	// Join every usable LAN interface, including when a VPN owns the default route.
	packet := ipv4.NewPacketConn(conn)
	interfaces, _ := net.Interfaces()
	for _, iface := range interfaces {
		if iface.Flags&net.FlagUp != 0 && iface.Flags&net.FlagMulticast != 0 && iface.Flags&net.FlagLoopback == 0 {
			_ = packet.JoinGroup(&iface, group)
		}
	}
	return conn, nil
}

// The datagram source is the only address recorded. Identity is verified by
// TLS when sending. Query-only clients never appear as candidate receivers.
func readAnnouncement(data []byte) (announcement, bool) {
	var a announcement
	if json.Unmarshal(data, &a) != nil || a.Protocol != protocol {
		return a, false
	}
	if a.Port == 0 && a.Ask && a.Name == "" && a.Fingerprint == "" {
		return a, true
	}
	if a.Port < 1 || a.Port > 65535 || len(a.Fingerprint) != 64 || len(a.Name) > 80 {
		return a, false
	}
	_, err := hex.DecodeString(a.Fingerprint)
	return a, err == nil
}

func (a announcement) peer(source *net.UDPAddr) Peer {
	return Peer{ID: a.Fingerprint, Name: a.Name, Address: net.JoinHostPort(source.IP.String(), fmt.Sprint(a.Port)), Seen: time.Now()}
}

// Nearby asks once without opening a file listener or advertising a device.
func Nearby(ctx context.Context) ([]Peer, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	conn, err := listenNearby()
	if err != nil {
		return nil, err
	}
	defer conn.Close()
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()
	if err := conn.SetReadDeadline(time.Now().Add(3 * time.Second)); err != nil {
		return nil, err
	}
	if err := broadcast(announcement{Protocol: protocol, Ask: true}); err != nil {
		return nil, err
	}
	var peers []Peer
	seen := make(map[string]bool)
	buf := make([]byte, 2048)
	for len(peers) < maxPeers {
		n, source, err := conn.ReadFromUDP(buf)
		if timeout, ok := err.(net.Error); ok && timeout.Timeout() {
			break
		}
		if err != nil {
			return nil, err
		}
		if a, ok := readAnnouncement(buf[:n]); ok && a.Port != 0 && !seen[a.Fingerprint] {
			seen[a.Fingerprint] = true
			peers = append(peers, a.peer(source))
		}
	}
	return peers, ctx.Err()
}

func (s *Service) startDiscovery(ctx context.Context) {
	conn, err := listenNearby()
	if err != nil {
		s.warning = "Nearby discovery unavailable. Connect using the receiver's address and fingerprint."
		return
	}
	s.udp = conn
	go func() {
		buf := make([]byte, 2048)
		lastReply := time.Time{}
		for {
			n, source, err := conn.ReadFromUDP(buf)
			if err != nil {
				return
			}
			a, ok := readAnnouncement(buf[:n])
			if !ok {
				continue
			}
			s.mu.Lock()
			// A looped-back announcement must not consume the one-second
			// reply window just as another device enables sharing.
			if s.udp != conn || a.Fingerprint == s.fingerprint {
				s.mu.Unlock()
				continue
			}
			previous, known := s.peers[a.Fingerprint]
			if a.Port != 0 && (known || len(s.peers) < maxPeers) && !previous.Manual {
				p := a.peer(source)
				s.peers[a.Fingerprint] = p
				if !known || previous.Name != p.Name || previous.Address != p.Address {
					s.notifyLocked()
				}
			}
			s.mu.Unlock()
			if a.Ask && time.Since(lastReply) > time.Second {
				lastReply = time.Now()
				_ = s.announce(false)
			}
		}
	}()
	go func() {
		_ = s.announce(true)
		ticker := time.NewTicker(time.Minute)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				_ = s.announce(true)
			}
		}
	}()
}
func (s *Service) announce(ask bool) error {
	s.mu.Lock()
	if s.server == nil {
		s.mu.Unlock()
		return nil
	}
	a := announcement{Protocol: protocol, Name: s.name, Fingerprint: s.fingerprint, Port: s.port, Ask: ask}
	s.mu.Unlock()
	return broadcast(a)
}

func broadcast(a announcement) error {
	group, _ := net.ResolveUDPAddr("udp4", multicast)
	conn, err := net.DialUDP("udp4", nil, group)
	if err != nil {
		return err
	}
	defer conn.Close()
	_ = conn.SetWriteDeadline(time.Now().Add(time.Second))
	data, _ := json.Marshal(a)
	packet := ipv4.NewPacketConn(conn)
	_ = packet.SetMulticastTTL(1)
	interfaces, _ := net.Interfaces()
	sent := false
	for _, iface := range interfaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagMulticast == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}
		if packet.SetMulticastInterface(&iface) != nil {
			continue
		}
		if _, err = conn.Write(data); err == nil {
			sent = true
		}
	}
	if sent {
		return nil
	}
	_, err = conn.Write(data)
	return err
}
func (s *Service) Discover() error { return s.announce(true) }
