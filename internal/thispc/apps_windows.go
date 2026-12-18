package thispc

import (
	"context"
	"errors"
	"strconv"
	"unsafe"

	"golang.org/x/sys/windows"
)

func readApp(pid int) (App, bool) {
	h, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, uint32(pid))
	if err != nil {
		return App{}, false
	}
	defer windows.CloseHandle(h)
	var token windows.Token
	if windows.OpenProcessToken(h, windows.TOKEN_QUERY, &token) != nil {
		return App{}, false
	}
	defer token.Close()
	user, err := token.GetTokenUser()
	if err != nil {
		return App{}, false
	}
	self, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil || !self.User.Sid.Equals(user.User.Sid) {
		return App{}, false
	}
	var times [4]windows.Filetime
	var info windows.PROCESS_BASIC_INFORMATION
	if windows.NtQueryInformationProcess(h, windows.ProcessBasicInformation, unsafe.Pointer(&info), uint32(unsafe.Sizeof(info)), nil) != nil ||
		windows.GetProcessTimes(h, &times[0], &times[1], &times[2], &times[3]) != nil || times[1] != (windows.Filetime{}) {
		return App{}, false
	}
	stamp := uint64(times[0].HighDateTime)<<32 | uint64(times[0].LowDateTime)
	name, err := windowsImageName(uint32(pid), h, windows.QueryFullProcessImageName)
	return App{PID: pid, Parent: int(info.InheritedFromUniqueProcessId), Instance: strconv.FormatUint(stamp, 10), Name: appName(name)}, err == nil
}

func listApps(ctx context.Context) ([]App, bool, error) {
	snapshot, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return nil, false, ErrActivityUnavailable
	}
	defer windows.CloseHandle(snapshot)
	var entry windows.ProcessEntry32
	entry.Size = uint32(unsafe.Sizeof(entry))
	var apps []App
	err = windows.Process32First(snapshot, &entry)
	for i := 0; err == nil; i++ {
		if ctx.Err() != nil || i >= 4096 || len(apps) >= maxAppList {
			return apps, true, nil
		}
		if app, ok := readApp(int(entry.ProcessID)); ok {
			apps = append(apps, app)
		}
		err = windows.Process32Next(snapshot, &entry)
	}
	if !errors.Is(err, windows.ERROR_NO_MORE_FILES) {
		return nil, false, ErrActivityUnavailable
	}
	return apps, false, nil
}

func appSockets(ctx context.Context, selected []App) ([]appSocket, bool, error) {
	owners := make(map[uint32]App, len(selected))
	for _, app := range selected {
		owners[uint32(app.PID)] = app
	}
	var result []appSocket
	partial, available := false, false
	for _, source := range windowsSources(callWindowsExtendedTCPTable, callWindowsExtendedUDPTable) {
		data, err := fetchWindowsTable(ctx, source.call, source.family, source.tableClass)
		if err != nil {
			partial = true
			continue
		}
		table, err := source.parse(data, maxSockets)
		if err != nil {
			partial = true
			continue
		}
		available = true
		partial = partial || table.truncated || table.malformedRows > 0 || table.unknownStates > 0
		for _, record := range table.records {
			if owner, ok := owners[record.ownerPID]; ok {
				result = append(result, appSocket{owner: owner, socket: Socket{
					Protocol: record.protocol, State: record.state, Local: record.local, Remote: record.remote,
				}})
			}
		}
	}
	if !available {
		return nil, false, ErrActivityUnavailable
	}
	return result, partial, ctx.Err()
}
