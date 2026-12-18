package thispc

import (
	"bytes"
	"context"
	"encoding/binary"
	"net/netip"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"unsafe"

	"golang.org/x/sys/unix"
)

func readApp(pid int) (App, bool) {
	dir := "/proc/" + strconv.Itoa(pid)
	status, err := readBoundedFile(dir+"/status", maxProcStatusBytes)
	if err != nil {
		return App{}, false
	}
	uid, err := parseEffectiveUID(status)
	if err != nil || uid != os.Geteuid() {
		return App{}, false
	}
	data, err := readBoundedFile(dir+"/stat", 8192)
	if err != nil {
		return App{}, false
	}
	app, ok := procApp(pid, string(data))
	// The main thread can be called "MainThread" or a truncated helper
	// name. Prefer the executable basename; never return the path or argv.
	if ok {
		if target, err := os.Readlink(dir + "/exe"); err == nil {
			if name := appName(filepath.Base(strings.TrimSuffix(target, " (deleted)"))); name != "" {
				app.Name = name
			}
		}
	}
	return app, ok
}

func procApp(pid int, stat string) (App, bool) {
	// Linux proc_pid_stat(5): comm may itself contain spaces and ')'.
	left, right := strings.IndexByte(stat, '('), strings.LastIndexByte(stat, ')')
	if left < 0 || right <= left || strings.TrimSpace(stat[:left]) != strconv.Itoa(pid) {
		return App{}, false
	}
	fields := strings.Fields(stat[right+1:])
	if len(fields) < 20 || fields[0] == "Z" || fields[0] == "X" {
		return App{}, false
	}
	parent, err := strconv.Atoi(fields[1])
	_, stampErr := strconv.ParseUint(fields[19], 10, 64) // field 22: starttime
	name := appName(stat[left+1 : right])
	return App{PID: pid, Parent: parent, Name: name, Instance: fields[19]}, err == nil && stampErr == nil && name != ""
}

func listApps(ctx context.Context) ([]App, bool, error) {
	pids, partial, err := listProcessIDs(maxProcProcessDirNames)
	if err != nil {
		return nil, false, ErrActivityUnavailable
	}
	var apps []App
	for _, pid := range pids {
		if ctx.Err() != nil || len(apps) == maxAppList {
			return apps, true, nil
		}
		if app, ok := readApp(pid); ok {
			apps = append(apps, app)
		}
	}
	return apps, partial, nil
}

func appSockets(ctx context.Context, selected []App) ([]appSocket, bool, error) {
	owners := make(map[uint64]appSocket)
	remaining := maxFileDescriptors
	partial := false
	for _, app := range selected {
		if remaining == 0 {
			partial = true
			break
		}
		fds, truncated, err := listFileDescriptors(app.PID, remaining)
		if err != nil && app.PID == selected[0].PID {
			return nil, false, ErrAppChanged
		}
		partial = partial || truncated || err != nil
		remaining -= len(fds)
		prefix := "/proc/" + strconv.Itoa(app.PID) + "/fd/"
		for _, fd := range fds {
			if ctx.Err() != nil {
				return nil, false, ctx.Err()
			}
			link, err := os.Readlink(prefix + fd)
			if err != nil {
				// Listing our own descriptors includes the now-closed directory
				// handle. Its disappearance is expected, not a permission error.
				if app.PID != os.Getpid() || !os.IsNotExist(err) {
					partial = true
				}
				continue
			}
			inode, ok := socketLinkInode(link)
			if !ok {
				continue
			}
			row, exists := owners[inode]
			if !exists {
				row.owner = app
			} else if row.owner.PID != app.PID {
				row.shared = true
			}
			owners[inode] = row
		}
	}
	if len(owners) == 0 {
		return nil, partial, nil
	}
	var result []appSocket
	available := false
	buffer := make([]byte, 64<<10)
	for _, family := range []byte{unix.AF_INET, unix.AF_INET6} {
		for _, proto := range []byte{unix.IPPROTO_TCP, unix.IPPROTO_UDP} {
			if ctx.Err() != nil {
				return nil, false, ctx.Err()
			}
			rows, err := socketDiag(ctx, family, proto, owners, buffer)
			if err != nil {
				// Sandboxes may block SOCK_DIAG. Procfs still provides endpoints,
				// but its queue sizes must never be presented as traffic totals.
				partial = true
				rows, err = procAppSockets(family, proto, owners)
			}
			if err == nil {
				available = true
				result = append(result, rows...)
				// Each live inode belongs to one socket. Skip other family
				// dumps once all selected descriptors have been accounted for.
				for _, row := range rows {
					delete(owners, row.socket.inode)
				}
				if len(owners) == 0 {
					return result, partial, nil
				}
			}
		}
	}
	if !available {
		return nil, false, ErrActivityUnavailable
	}
	return result, partial, nil
}

func appProtocol(family, proto byte) string {
	label := "tcp"
	if proto == unix.IPPROTO_UDP {
		label = "udp"
	}
	if family == unix.AF_INET6 {
		return label + "6"
	}
	return label + "4"
}

func procAppSockets(family, proto byte, owners map[uint64]appSocket) ([]appSocket, error) {
	label := appProtocol(family, proto)
	data, err := readBoundedFile("/proc/net/"+strings.TrimSuffix(label, "4"), maxProcSocketTableBytes)
	if err != nil {
		return nil, err
	}
	sockets, _, err := parseProcSocketTable(bytes.NewReader(data), label, maxSockets)
	var rows []appSocket
	for _, s := range sockets {
		if row, ok := owners[s.inode]; ok {
			row.socket = s
			rows = append(rows, row)
		}
	}
	return rows, err
}

// Linux sock_diag(7), inet_diag_req_v2. Only kernel replies to this fresh
// socket are accepted. Limit time, datagrams and rows even on busy hosts.
func socketDiag(ctx context.Context, family, proto byte, owners map[uint64]appSocket, buffer []byte) ([]appSocket, error) {
	fd, err := unix.Socket(unix.AF_NETLINK, unix.SOCK_DGRAM|unix.SOCK_CLOEXEC|unix.SOCK_NONBLOCK, unix.NETLINK_SOCK_DIAG)
	if err != nil {
		return nil, err
	}
	defer unix.Close(fd)
	native := binary.NativeEndian
	var req [unix.NLMSG_HDRLEN + 56]byte
	native.PutUint32(req[:], uint32(len(req)))
	native.PutUint16(req[4:], unix.SOCK_DIAG_BY_FAMILY)
	native.PutUint16(req[6:], unix.NLM_F_REQUEST|unix.NLM_F_DUMP)
	native.PutUint32(req[8:], 1)
	req[16], req[17] = family, proto
	if proto == unix.IPPROTO_TCP {
		req[18] = 1 << (2 - 1) // INET_DIAG_INFO
	}
	native.PutUint32(req[20:], ^uint32(0))
	if err = unix.Sendto(fd, req[:], 0, &unix.SockaddrNetlink{Family: unix.AF_NETLINK}); err != nil {
		return nil, err
	}
	var rows []appSocket
	poll := []unix.PollFd{{Fd: int32(fd), Events: unix.POLLIN}}
	seen := 0
	for packet := 0; packet < 256; packet++ {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		n, err := unix.Poll(poll, 50)
		if err == unix.EINTR || n == 0 {
			continue
		}
		if err != nil {
			return nil, err
		}
		n, _, flags, from, err := unix.Recvmsg(fd, buffer, nil, 0)
		addr, ok := from.(*unix.SockaddrNetlink)
		if err != nil || !ok || addr.Pid != 0 || flags&unix.MSG_TRUNC != 0 {
			return nil, ErrActivityUnavailable
		}
		messages, err := syscall.ParseNetlinkMessage(buffer[:n])
		if err != nil {
			return nil, err
		}
		for _, message := range messages {
			header := message.Header
			if header.Seq != 1 || header.Flags&unix.NLM_F_DUMP_INTR != 0 {
				return nil, ErrActivityUnavailable
			}
			switch header.Type {
			case unix.NLMSG_DONE:
				if len(message.Data) >= 4 && native.Uint32(message.Data) != 0 {
					return nil, ErrActivityUnavailable
				}
				return rows, nil
			case unix.SOCK_DIAG_BY_FAMILY:
				seen++
				if seen > maxSockets || len(message.Data) < 72 || message.Data[0] != family {
					return nil, ErrActivityUnavailable
				}
				inode := uint64(native.Uint32(message.Data[68:]))
				if row, match := owners[inode]; match {
					row, err = diagRow(message.Data, proto, inode, row)
					if err != nil {
						return nil, err
					}
					rows = append(rows, row)
				}
			default:
				return nil, ErrActivityUnavailable
			}
		}
	}
	return nil, ErrActivityUnavailable
}

func diagRow(data []byte, proto byte, inode uint64, row appSocket) (appSocket, error) {
	// inet_diag_msg uses network order for addresses and ports, native
	// order for inode, socket cookie and TCP_INFO fields.
	native := binary.NativeEndian
	size := 4
	if data[0] == unix.AF_INET6 {
		size = 16
	}
	endpoint := func(offset, port int) Endpoint {
		ip, _ := netip.AddrFromSlice(data[offset : offset+size])
		if index := native.Uint32(data[40:]); index != 0 && ip.Is6() && ip.IsLinkLocalUnicast() {
			ip = ip.WithZone(strconv.FormatUint(uint64(index), 10))
		}
		return Endpoint{Address: ip.String(), Port: binary.BigEndian.Uint16(data[port:]), Wildcard: ip.IsUnspecified()}
	}
	label := appProtocol(data[0], proto)
	state := procTCPStates[hexState(data[1])]
	if state == "" {
		state = "UNKNOWN"
	}
	if proto == unix.IPPROTO_UDP && data[1] == 7 {
		state = "UNCONNECTED"
	}
	row.socket = Socket{Protocol: label, State: state, Local: endpoint(8, 4), Remote: endpoint(24, 6), inode: inode}
	row.cookie = native.Uint64(data[44:])
	if proto != unix.IPPROTO_TCP || state == "LISTEN" {
		return row, nil
	}
	const sent = unsafe.Offsetof(unix.TCPInfo{}.Bytes_sent)
	const received = unsafe.Offsetof(unix.TCPInfo{}.Bytes_received)
	for attrs := data[72:]; len(attrs) >= 4; {
		length := int(native.Uint16(attrs))
		padded := (length + 3) &^ 3
		if length < 4 || padded > len(attrs) {
			return row, ErrActivityUnavailable
		}
		if native.Uint16(attrs[2:]) == 2 && length >= 4+int(sent)+8 {
			info := attrs[4:length]
			row.counts = &appCounts{sent: native.Uint64(info[sent:]), received: native.Uint64(info[received:])}
			break
		}
		attrs = attrs[padded:]
	}
	return row, nil
}

func hexState(n byte) string {
	const digits = "0123456789ABCDEF"
	return string([]byte{digits[n>>4], digits[n&15]})
}
