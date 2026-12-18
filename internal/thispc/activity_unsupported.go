//go:build !linux && !windows

package thispc

import "context"

func readApp(int) (App, bool)                       { return App{}, false }
func listApps(context.Context) ([]App, bool, error) { return nil, false, ErrActivityUnsupported }
func appSockets(context.Context, []App) ([]appSocket, bool, error) {
	return nil, false, ErrActivityUnsupported
}

func platformActivityCapability() (bool, string) {
	return false, "local socket activity is currently supported only through native Linux or Windows inspection"
}

func newActivityReader() activityReader {
	return func(context.Context) (Activity, error) {
		return Activity{}, ErrActivityUnsupported
	}
}
