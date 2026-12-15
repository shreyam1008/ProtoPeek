# Settings

> Check your ProtoPeek version and updates, configure local preferences, review the GoBarryGo bridge and manage Downloader host settings.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/settings/)

**Stable · v0.10.0.** Workspace data links to browser exports and the host queue. Updates are manual; managed installs use their package manager.

ProtoPeek separates browser-only preferences from private host configuration. Stable v0.5.0 includes appearance, local interface preferences, and the reversible GoBarryGo bridge; Downloader host controls are included in v0.6.1 and v0.7.0.

## Shape this browser

v0.7.0 uses compact vertical sections: Appearance, Preferences, Downloads, and Migration.
Switching sections preserves an unsaved host-settings draft. The selected section scrolls
independently; download Save/Reload actions stay visible. Arrow Up/Down, Home and End navigate
the section list.

Theme, density, and keyboard-hint preferences stay in this browser profile. Changing them does not write a server account, external database, or ProtoPeek cloud workspace.

HTTP saved requests also belong to this browser origin. Manage them in
**Inspect → HTTP → Saved requests**: 50 recipes / 512 KiB total, with body storage explicitly
enabled per saved request. Auth values are excluded. Delete and Reset affect the library;
Export creates a portable JSON record. Global Ctrl+K can load a recipe without sending it.

Missing or malformed interface preferences fall back to defaults. If a preference write fails,
the live choice still applies and Settings shows that it is session-only. Retrying the affected
choice can save it after storage becomes available; saving a different preference does not hide
the earlier failure.

**Settings → Workspace data** shows the browser address used by this workspace
and links to HTTP libraries, gRPC workspace export, Network history, and the host download queue.
Use an export before changing browser profiles or console addresses. An empty workspace at a
different address does not mean the browser deleted the older data.

## Preview the GoBarryGo bridge

The stable bridge is read-first:

1. preview the one known local GoBarryGo profile;
2. review bounded preferences and session state;
3. import only after an explicit action; and
4. keep a private receipt for guarded rollback.

Import copies allowlisted state into ProtoPeek, leaves GoBarryGo files unchanged, and pauses imported jobs. Rollback is allowed only while current ProtoPeek transfer state still matches the receipt. GoBarryGo releases, repository history, and public origin remain independent.

## Configure Downloader on the host

These host controls are available in published v0.7.0 and the earlier v0.6.1 packages.

Supported controls cover the aria2 executable, download directory, active jobs, per-host connections, bandwidth cap, disk reserve, resume behavior, file allocation, overwrite policy, and TLS verification.

Host settings live in the private transfer configuration, not browser localStorage. A strict revisioned patch preserves hidden fields and refuses writes unless the engine is stopped and the cooperative process lock is held.

Choose **Use built-in HTTP only** to skip aria2 lookup and extraction.
The shared folder picker opens the system chooser on the computer running ProtoPeek
and falls back to listing local directories on request. Queued and paused downloads
reserve their output names before creating files. The
auto-rename policy chooses a free name; overwrite cannot assign another active job's destination.
Explicit retry retains the chosen output name and partial-download behavior.

## Know where each value lives

| Setting | Storage boundary | Release state |
|---|---|---|
| Theme, density, keyboard hints | This browser profile | Stable v0.5.0 |
| GoBarryGo preview, import, rollback receipt | Local process and private state | Stable v0.5.0 |
| Downloader engine and resource controls | Private host configuration | Stable v0.6.1 onward |

## Go deeper

Published v0.7.0 also includes **AI agents**, a secondary workspace for pairing a
local MCP/CLI agent and watching its actual calls. Access starts off; write actions are a separate
choice. The private pairing file belongs to the host and activity results stay in memory.
See the [local AI agent guide](https://protopeek.shreyam1008.com.np/ai-agents/). Older v0.6.1 binaries do not include this workspace.

- [Download files and media with built-in HTTP(S), aria2 or optional tools](https://protopeek.shreyam1008.com.np/downloader/).
- [Read the GoBarryGo consolidation record](https://github.com/shreyam1008/ProtoPeek/blob/master/guides/gobarrygo-consolidation.md).
- [Install stable ProtoPeek](https://protopeek.shreyam1008.com.np/install/).


## Updates

Choose **Settings → Updates** to inspect the installed version, platform and installation
method. **Check for updates** contacts GitHub on demand and shows the selected stable/nightly/legacy-edge
release, download size and release notes. Nothing checks or installs automatically.
Direct installations show the checked release with progress,
cancellation and an explicit server-restart notice. Managed installations show the correct
manager command. `pp update` and `protopeek update` use the same backend on Windows, macOS
and Linux. See the [installation guide](https://protopeek.shreyam1008.com.np/install/) for first-time bootstrap and recovery.
**Install ProtoPeek version** confirms the displayed release in one step.

**Current source, after v0.10.0:** Select the version in the status bar to read bundled
changes offline. On a direct installation, choose **Update now** to check and install a
newer release on the same channel. To review first or change channels, use **Check for
updates**. Finish active work before restarting the server. Reloading the tab alone keeps
the old server running. In a terminal, use `pp update --current` for offline changes or
`pp update --changelog` for the latest release notes.
