package localshare

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

type offerRequest struct {
	Name   string `json:"name"`
	Size   int64  `json:"size"`
	Sender string `json:"sender"`
}
type offerResponse struct {
	ID    string `json:"id"`
	Token string `json:"token"`
}
type receipt struct {
	SHA256 string `json:"sha256"`
}

func (s *Service) info(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	jsonResponse(w, map[string]any{"protocol": protocol, "name": s.name, "fingerprint": s.fingerprint})
}
func (s *Service) offer(w http.ResponseWriter, r *http.Request) {
	// Admit before reading any untrusted metadata. Header/idle timeouts do not
	// bound an active request body, and the later job limit only covers valid offers.
	select {
	case s.offers <- struct{}{}:
		defer func() { <-s.offers }()
	default:
		w.Header().Set("Connection", "close")
		w.Header().Set("Retry-After", "1")
		http.Error(w, "Four file offers are already being reviewed; retry shortly", http.StatusTooManyRequests)
		return
	}
	controller := http.NewResponseController(w)
	_ = controller.SetReadDeadline(time.Now().Add(offerBodyTimeout))
	var in offerRequest
	if !decode(w, r, &in) {
		return
	}
	_ = controller.SetReadDeadline(time.Time{})
	if !validFile(in.Name, in.Size) || len(in.Sender) > 80 {
		http.Error(w, "Invalid file details", http.StatusBadRequest)
		return
	}
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	s.mu.Lock()
	// Stop cancels the old listener's base context. An offer decoded before
	// a restart must not enter the new receiver's approval list.
	if r.Context().Err() != nil {
		s.mu.Unlock()
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	j, err := s.newJobLocked(ctx, cancel, in.Name, in.Sender+" ("+host+")", "receive", in.Size)
	s.mu.Unlock()
	if err != nil {
		cancel()
		http.Error(w, err.Error(), http.StatusTooManyRequests)
		return
	}
	timer := time.NewTimer(2 * time.Minute)
	defer timer.Stop()
	select {
	case accepted := <-j.decision:
		if !accepted {
			cancel()
			s.finish(j.ID, transferMessage("Declined by receiver"), "", "")
			http.Error(w, "Receiver declined this file", http.StatusForbidden)
			return
		}
	case <-r.Context().Done():
		cancel()
		s.finish(j.ID, transferMessage("Sender disconnected"), "", "")
		return
	case <-ctx.Done():
		s.finish(j.ID, transferMessage("Transfer cancelled"), "", "")
		http.Error(w, "Transfer cancelled", http.StatusConflict)
		return
	case <-timer.C:
		cancel()
		s.finish(j.ID, transferMessage("Offer expired after two minutes"), "", "")
		http.Error(w, "Receiver did not answer within two minutes", http.StatusRequestTimeout)
		return
	}
	token := randomID()
	s.update(j.ID, func(j *Job) { j.token = token })
	jsonResponse(w, offerResponse{ID: j.ID, Token: token})
	go func() {
		select {
		case <-ctx.Done():
			return
		case <-time.After(2 * time.Minute):
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if j.State == "waiting" {
			j.State = "failed"
			j.Error = "Sender did not start uploading"
			j.cancel()
			s.notifyLocked()
		}
	}()
}

func (s *Service) upload(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	j := s.jobs[r.URL.Query().Get("id")]
	if j == nil || j.Direction != "receive" || j.State != "waiting" || j.token == "" || r.Header.Get("Authorization") != "Bearer "+j.token {
		s.mu.Unlock()
		http.Error(w, "Invalid or expired transfer token", http.StatusForbidden)
		return
	}
	if r.ContentLength != j.Size {
		s.mu.Unlock()
		http.Error(w, "File size differs from the accepted offer", http.StatusBadRequest)
		return
	}
	j.State = "receiving"
	j.sampleAt = time.Now()
	s.notifyLocked()
	j.token = ""
	directory := s.directory
	s.uploads.Add(1)
	defer s.uploads.Done()
	s.mu.Unlock()
	defer j.cancel()
	var readDeadlineMu sync.Mutex
	setReadDeadline := func() {
		readDeadlineMu.Lock()
		defer readDeadlineMu.Unlock()
		deadline := time.Now()
		if j.ctx.Err() == nil {
			deadline = deadline.Add(30 * time.Second)
		}
		_ = http.NewResponseController(w).SetReadDeadline(deadline)
	}
	stopInterrupt := interruptOnCancel(j.ctx, func() { setReadDeadline(); _ = r.Body.Close() })
	defer stopInterrupt()
	root, err := os.OpenRoot(directory)
	if err != nil {
		s.finish(j.ID, err, "", "")
		http.Error(w, "Receive directory unavailable", http.StatusInternalServerError)
		return
	}
	defer root.Close()
	temp := ".protopeek-" + randomID() + ".part"
	f, err := root.OpenFile(temp, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		s.finish(j.ID, err, "", "")
		http.Error(w, "Cannot create receive file", http.StatusInternalServerError)
		return
	}
	defer root.Remove(temp)
	h := sha256.New()
	reader := &progressReader{reader: io.LimitReader(r.Body, j.Size+1), advance: s.progress(j.ID), deadline: setReadDeadline}
	n, err := io.CopyBuffer(io.MultiWriter(f, h), reader, make([]byte, 256<<10))
	if err == nil && n != j.Size {
		err = transferMessage("Incomplete file; partial data removed")
	}
	if err == nil {
		err = j.ctx.Err()
	}
	if err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err == nil {
		err = closeErr
	}
	name := j.Name
	// Serialize publication with cancellation: a successful cancellation never
	// publishes a file afterwards, and an already published file is completed.
	s.mu.Lock()
	if err == nil && j.State == "cancelled" {
		err = context.Canceled
	}
	if err == nil {
		// A hard link publishes the complete file atomically without replacing an existing path.
		err = root.Link(temp, name)
		if os.IsExist(err) {
			ext := filepath.Ext(name)
			name = strings.TrimSuffix(name, ext) + "-" + randomID()[:8] + ext
			err = root.Link(temp, name)
		}
		if err != nil && !os.IsExist(err) {
			// FAT/exFAT and some network volumes do not support hard links.
			// Reserve a fresh directory and atomically rename within that volume.
			folder := "ProtoPeek-" + randomID()[:12]
			if mkdirErr := root.Mkdir(folder, 0700); mkdirErr == nil {
				name = filepath.Join(folder, j.Name)
				err = root.Rename(temp, name)
				if err != nil {
					_ = root.Remove(folder)
				}
			}
		}
	}
	digest := hex.EncodeToString(h.Sum(nil))
	if err == nil {
		j.State = "completed"
		j.SHA256 = digest
		j.RawCID = RawCID(j.Size, digest)
		j.Path = filepath.Join(directory, name)
		s.notifyLocked()
	}
	s.mu.Unlock()
	if err != nil {
		s.finish(j.ID, err, "", "")
		http.Error(w, "Transfer failed; partial file removed", http.StatusInternalServerError)
		return
	}
	jsonResponse(w, receipt{SHA256: digest})
}

type progressReader struct {
	reader   io.Reader
	advance  func(int64)
	deadline func()
}

func (s *Service) progress(id string) func(int64) {
	return func(n int64) {
		s.update(id, func(j *Job) {
			if n == 0 && j.State == "waiting" {
				j.State, j.sampleAt = "sending", time.Now()
			} else {
				j.advance(n, time.Now())
			}
		})
	}
}

func (p *progressReader) Read(b []byte) (int, error) {
	if p.deadline != nil {
		p.deadline()
	}
	n, err := p.reader.Read(b)
	if n > 0 {
		p.advance(int64(n))
	}
	return n, err
}

// IP literals keep discovery bounded and avoid DNS rebinding and proxy routing.
func verifyPeer(ctx context.Context, address, fingerprint string) (Peer, error) {
	host, port, err := net.SplitHostPort(address)
	portNumber, portErr := strconv.ParseUint(port, 10, 16)
	if err != nil || net.ParseIP(host) == nil || portErr != nil || portNumber == 0 {
		return Peer{}, transferMessage("Use an IP address and port, for example 192.168.1.20:53318 or [fd00::20]:53318")
	}
	if len(fingerprint) != 64 {
		return Peer{}, transferMessage("Paste the receiver's full SHA-256 fingerprint")
	}
	if _, err := hex.DecodeString(fingerprint); err != nil {
		return Peer{}, transferMessage("Invalid fingerprint")
	}
	ctx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, "GET", "https://"+address+"/protopeek-share/v1/info", nil)
	if err != nil {
		return Peer{}, transferMessage("Invalid receiver address")
	}
	resp, err := client(strings.ToLower(fingerprint)).Do(req)
	if err != nil {
		return Peer{}, err
	}
	defer resp.Body.Close()
	var in struct {
		Protocol    string `json:"protocol"`
		Name        string `json:"name"`
		Fingerprint string `json:"fingerprint"`
	}
	if resp.StatusCode != 200 || json.NewDecoder(io.LimitReader(resp.Body, 8192)).Decode(&in) != nil || in.Protocol != protocol || len(in.Name) > 80 {
		return Peer{}, transferMessage("This address is not a ProtoPeek transfer receiver")
	}
	return Peer{ID: strings.ToLower(fingerprint), Name: in.Name, Address: address, Seen: time.Now(), Manual: true}, nil
}

// Connect pins the certificate fingerprint supplied by the receiver's invitation.
func (s *Service) Connect(ctx context.Context, address, fingerprint string) (Peer, error) {
	s.mu.Lock()
	session := s.server
	s.mu.Unlock()
	if session == nil {
		return Peer{}, errSharingOff
	}
	p, err := verifyPeer(ctx, address, fingerprint)
	if err != nil {
		return Peer{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.server != session {
		return Peer{}, errSharingOff
	}
	s.prunePeers(p.Seen)
	if _, known := s.peers[p.ID]; !known && len(s.peers) >= maxPeers {
		var oldest Peer
		for _, discovered := range s.peers {
			if !discovered.Manual && (oldest.ID == "" || discovered.Seen.Before(oldest.Seen)) {
				oldest = discovered
			}
		}
		if oldest.ID == "" {
			return Peer{}, transferMessage("Connected device limit reached; restart sharing to clear this session")
		}
		delete(s.peers, oldest.ID)
	}
	s.peers[p.ID] = p
	s.notifyLocked()
	return p, nil
}

// Both upload paths can use a response controller to interrupt a blocked
// body read. A callback that has started must finish before ServeHTTP returns.
func interruptOnCancel(ctx context.Context, interrupt func()) func() {
	done := make(chan struct{})
	stop := context.AfterFunc(ctx, func() {
		defer close(done)
		interrupt()
	})
	return func() {
		if !stop() {
			<-done
		}
	}
}

// Send streams the request body to the peer without staging or loading the file in RAM.
func (s *Service) Send(ctx context.Context, peerID, name string, size int64, body io.Reader) error {
	if !validFile(name, size) {
		return transferMessage("Invalid file name or size")
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	s.mu.Lock()
	s.prunePeers(time.Now())
	p, ok := s.peers[peerID]
	if !ok {
		s.mu.Unlock()
		return transferMessage("Connect to the receiver first")
	}
	sender := s.name
	j, err := s.newJobLocked(ctx, cancel, name, p.Name+" ("+p.Address+")", "send", size)
	s.mu.Unlock()
	if err != nil {
		return err
	}
	if closer, ok := body.(io.ReadCloser); ok {
		stopInterrupt := interruptOnCancel(ctx, func() { _ = closer.Close() })
		defer stopInterrupt()
	}
	digest, err := transmit(ctx, p, offerRequest{Name: name, Size: size, Sender: sender}, body, s.progress(j.ID))
	if err != nil && ctx.Err() != nil {
		_ = s.Cancel(j.ID)
		return ctx.Err()
	}
	s.finish(j.ID, err, digest, "")
	return err
}

// Sender is a one-way client. A command with an invitation needs neither a
// listening socket nor a receive folder or an announcement on the LAN.
type Sender struct {
	peer Peer
	name string
}

func DialSender(ctx context.Context, name, invitation string) (*Sender, error) {
	name = strings.TrimSpace(name)
	address, fingerprint, ok := strings.Cut(strings.TrimSpace(invitation), "#")
	if !ok || name == "" || len(name) > 80 {
		return nil, transferMessage("Provide a device name and the receiver's IP:port#fingerprint")
	}
	p, err := verifyPeer(ctx, address, fingerprint)
	if err != nil {
		return nil, err
	}
	return &Sender{peer: p, name: name}, nil
}

func (s *Sender) Send(ctx context.Context, name string, size int64, body io.Reader, report func(Job)) (string, error) {
	if !validFile(name, size) {
		return "", transferMessage("Invalid file name or size")
	}
	j := Job{Name: name, Size: size, State: "sending", Direction: "send"}
	return transmit(ctx, s.peer, offerRequest{Name: name, Size: size, Sender: s.name}, body, func(n int64) {
		now := time.Now()
		if n == 0 {
			j.sampleAt = now
		}
		j.advance(n, now)
		if report != nil && j.sampleAt == now {
			report(j.observed(now))
		}
	})
}

// transmit only begins reading the local file after the receiver accepts.
// advance(0) marks that transition for both CLI and browser rate measurements.
func transmit(ctx context.Context, p Peer, offerFile offerRequest, body io.Reader, advance func(int64)) (string, error) {
	c := client(p.ID)
	data, _ := json.Marshal(offerFile)
	req, _ := http.NewRequestWithContext(ctx, "POST", "https://"+p.Address+"/protopeek-share/v1/offer", bytes.NewReader(data))
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.Do(req)
	if err != nil {
		return "", err
	}
	var offer offerResponse
	if resp.StatusCode != 200 {
		resp.Body.Close()
		switch resp.StatusCode {
		case http.StatusForbidden:
			return "", transferMessage("Receiver declined this file")
		case http.StatusRequestTimeout:
			return "", transferMessage("Receiver did not answer within two minutes")
		case http.StatusTooManyRequests:
			return "", transferMessage("Receiver is busy; retry shortly")
		}
		return "", transferMessage(fmt.Sprintf("Receiver rejected the offer (HTTP %d)", resp.StatusCode))
	}
	err = json.NewDecoder(io.LimitReader(resp.Body, 8192)).Decode(&offer)
	resp.Body.Close()
	if err != nil {
		return "", err
	}
	if len(offer.ID) != 48 || len(offer.Token) != 48 {
		return "", transferMessage("Invalid transfer session from peer")
	}
	advance(0)
	size := offerFile.Size
	h := sha256.New()
	// A peer may send a response before net/http finishes reading the body.
	// Only compare the digest after the complete stream has passed the hash.
	remaining := size
	complete := make(chan struct{})
	reader := &progressReader{reader: io.TeeReader(io.LimitReader(body, size), h), advance: func(n int64) {
		advance(n)
		remaining -= n
		if remaining == 0 {
			close(complete)
		}
	}}
	req, err = http.NewRequestWithContext(ctx, "POST", "https://"+p.Address+"/protopeek-share/v1/upload?id="+url.QueryEscape(offer.ID), reader)
	if err != nil {
		return "", err
	}
	req.ContentLength = size
	// Go treats a zero content length and non-nil body as unknown/chunked.
	if size == 0 {
		req.Body = http.NoBody
		close(complete)
	}
	req.Header.Set("Authorization", "Bearer "+offer.Token)
	resp, err = c.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return "", transferMessage(fmt.Sprintf("Receiver could not save the file (HTTP %d)", resp.StatusCode))
	}
	var result receipt
	err = json.NewDecoder(io.LimitReader(resp.Body, 8192)).Decode(&result)
	if err != nil {
		return "", err
	}
	select {
	case <-complete:
	default:
		return "", transferMessage("Receiver answered before upload completed")
	}
	digest := hex.EncodeToString(h.Sum(nil))
	if digest != result.SHA256 {
		return "", transferMessage("Receiver checksum did not match the sent file")
	}
	return digest, nil
}
