# Install ProtoPeek

> Install, upgrade or remove ProtoPeek on Windows, macOS or Linux. Compare the direct installer, signed APT, Homebrew, Scoop and Microsoft Store versions.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/install/)

**Stable · v0.13.0.** Verified installers select the latest published stable release. Package manifests independently identify their packaged version.

The default resolver installs the [latest published stable release](https://github.com/shreyam1008/ProtoPeek/releases/latest)
from immutable, checksum-verified GitHub assets. It never falls back to a draft or prerelease.
A source tag or candidate build does not make an archive available.

**v0.13.0:** Fresh installs and upgrades from v0.12.1 passed on Linux x64 and Windows x64.
Homebrew installation passed on Linux and macOS. Both macOS release archives were checked
against the tagged source. The direct installer and upgrade on macOS still need a native run.

## Install through an owned package channel

Homebrew on macOS or Linux installs both `protopeek` and `pp`, plus both manpages:

```sh
brew install shreyam1008/tap/protopeek
```

Scoop on Windows installs both executable shims from the owned bucket:

```powershell
scoop bucket add shreyam https://github.com/shreyam1008/scoop-bucket
scoop install shreyam/protopeek
```

The formula and manifest pin release archives by SHA-256 and declare aria2 as a package
dependency. Check the manifest for its packaged version; the direct resolver selects latest stable.
GitHub releases, Homebrew, Scoop and APT promote versions independently. A new source version
does not update an installed package or prove that its channel has promoted the same version.
Update with `brew upgrade protopeek` or `scoop update protopeek`; uninstall with
`brew uninstall protopeek` or `scoop uninstall protopeek`.

For Debian or Ubuntu, follow the [signed APT setup](https://github.com/shreyam1008/ProtoPeek/blob/master/guides/apt.md),
then install or upgrade through your package manager. Its indexes and package checksums
are verified independently from the direct installer.

On Windows, [compare the package versions](https://protopeek.shreyam1008.com.np/#package-versions)
before choosing between a direct download, Scoop and the [Microsoft Store](https://apps.microsoft.com/detail/9MXQ75XW900Q).
Use `pp -version` to check which build your terminal opens. If the version differs from
the one you installed, run `Get-Command protopeek -All` in PowerShell to see the paths.
Update a Store installation in the Store.
The Store listing is separate from the WinGet community repository. Use the
direct installer or Scoop for the two command aliases on Windows.

## Install through the release resolver

```sh
curl -fsSL https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.sh | sh
```

The installer verifies the selected archive against the matching
`checksums.txt` before extraction. It provides `protopeek` and the short `pp`
command unless an unrelated `pp` already occupies the install directory; that
file is never overwritten. Older verified archives that contain only
`protopeek` are supported by deriving the alias from that verified binary.

Standard v0.13.0 Windows x64 and Linux x64, arm64 and x86 builds include
aria2 1.37.0. No additional ZIP or install step is needed. ProtoPeek checks the
configured executable and PATH first. The included engine is verified and extracted
into the user cache on first use. Existing unfinished built-in jobs keep their engine.
Ordinary HTTP(S) downloads also work without aria2. The built-in engine uses one
connection per download and needs a strong ETag for safe resume. See
[engine selection and upgrades](https://protopeek.shreyam1008.com.np/aria2-downloads/) for earlier versions.

Windows PowerShell installs per user and updates the user PATH without requiring
administrator access:

```powershell
irm https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.ps1 | iex
```

To inspect the script first:

```powershell
irm https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.ps1 -OutFile install.ps1
Get-Content .\install.ps1
.\install.ps1
```

## Install a pinned release

The Windows PowerShell 5.1 and PowerShell 7 compatible per-user installer
adds a **ProtoPeek** Start-menu shortcut. It opens the browser and minimizes the console. Starting
with v0.8.0, the default shortcut follows the plain `protopeek` or `pp` launcher and prefers
`http://127.0.0.1:8844/` so drafts and appearance survive a restart. Repeat launches reopen the
authenticated running workspace. If another program occupies that port, the launcher reports the
temporary address; it has separate browser data. Older installers and explicit `-UIPort` use a fixed
address. Explicit `-port 0` requests an available port. To recover data saved at an older port,
reopen that same address with `pp -port PORT` in the same browser profile and export from the tool.

Use `-NoShortcuts` for a CLI-only installation or `-ShortcutDir` for a custom Start-menu destination.
A shortcut pointing at a different installation is preserved. The console process remains the server:
closing the browser leaves downloads running; stopping the server requires queue recovery on next start.

The Windows x64 companion’s upstream TLS implementation does not support TLS 1.3-only servers;
configure a compatible aria2 build if needed. Source and notices are
documented in `internal/bundledaria2/README.md` and accompany the release.

The installers accept a pinned immutable tag that has published release assets. These examples
deliberately select the historical v0.6.1 release, for reproducing that version or rolling back;
omit `PROTOPEEK_VERSION` to select latest stable instead:

```sh
PROTOPEEK_VERSION=v0.6.1 sh -c "$(curl -fsSL https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.sh)"
```

```powershell
$env:PROTOPEEK_VERSION = 'v0.6.1'
irm https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.ps1 | iex
```

## Nightly builds

Maintainers refresh the single [Nightly prerelease](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.0.0-nightly)
manually from `main` or `master`. The release page identifies the source included in the preview.
Nightly is opt-in and may contain regressions. GitHub Latest, numbered stable releases,
Homebrew and Scoop are promoted separately.

Windows PowerShell (also works from System32):

```powershell
$env:PROTOPEEK_CHANNEL = 'nightly'
Remove-Item Env:PROTOPEEK_VERSION -ErrorAction SilentlyContinue
try {
    irm https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.ps1 | iex
} finally {
    Remove-Item Env:PROTOPEEK_CHANNEL -ErrorAction SilentlyContinue
}
```

macOS / Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.sh | PROTOPEEK_CHANNEL=nightly PROTOPEEK_VERSION= sh
```

A pinned `PROTOPEEK_VERSION` overrides the channel, which is why these examples clear it.
Subsequent `pp update` or `protopeek update` commands follow the installed Nightly channel.
Use `--channel stable` to return to the latest published stable release. The historical
v0.6.1 binary does not include the updater; switching to it removes that command.
Legacy `PROTOPEEK_CHANNEL=edge` remains supported, but Edge is now published manually.
Stable resolution never falls back to either preview channel.

## Upgrade from the CLI or UI

These commands are included in stable v0.7.0 and later and in compatible Nightly builds. The v0.6.1
binary lacks them and needs one installer upgrade to a published build containing the updater.
Then either name works:

```sh
pp update
protopeek update --check
pp update --channel nightly
protopeek update --channel stable
```

Without a channel flag, the updater follows the running release's stable, nightly or legacy edge channel.
Stable checks never fall back to edge and never silently downgrade a newer stable version.
An explicit preview-to-stable switch can remove preview features. Nightly and Edge compare the source
revision, since its version tag is reused.

Open **Settings → Updates** for installed version/platform, release notes, an update-available
notice and a checked release preview. Checking contacts GitHub only when requested.
Choose **Install ProtoPeek version** to confirm the displayed release. Cancel stops checking or
downloading; once file replacement starts, it completes or rolls back safely.

**In v0.11.0:** Click the version in the status bar to see the changelog.
On direct installs, **Update now** checks GitHub and installs a newer release on your
current channel in one click, just like `pp update`. If you prefer to read the notes first,
choose **Check for updates**. Changing channels requires a check and the named install
button. A preview expires after ten minutes or when another check replaces it.

```sh
pp update --current     # installed version, channel and bundled changes, offline
pp update --changelog   # latest notes for this channel, without installing
```

Installation continues if you visit another workbench in the same tab. Return to Updates
to see progress or cancel before replacement. Keep that tab open until installation finishes.

Direct installs download a size-bounded official archive, verify SHA-256, validate both
Go executables, and stage replacements beside the install directory. An installation lock
prevents concurrent updaters; stale previews and changed archives require a fresh check.
Both `protopeek` and the owned `pp` are replaced; an unrelated `pp` is preserved. No shell
installer runs, no privilege escalation is attempted, and browser/host preferences and
transfer files are not changed. Existing manpages are maintained by the original installer.

Homebrew, Scoop, detected system packages, Go-install paths, Nix, Snap and container images
keep their own ownership. The CLI/UI shows the applicable manager command instead of
replacing managed files. A read-only direct install must be updated by its installation owner.

**Restart required:** existing servers keep their current code and active transfers.
Finish or pause work, stop the old process, then run `pp` or `protopeek` again; reloading
the browser alone does not restart the server. Windows may retain previous executable
backups in the reported `.protopeek-update-*` directory while old processes are running.
Remove that exact backup directory after those processes exit. A failed replacement rolls
back; if rollback is blocked, the error identifies retained recovery files. After a crash
mid-replacement, stop old processes and rerun the verified installer to repair the pair.

## Upgrade and rollback

Upgrade a package-manager installation with `brew upgrade protopeek` or
`scoop update protopeek`. To switch to a pinned rollback, first uninstall that
package through the same manager so command paths do not conflict.

For a release-resolver installation, repeat the verified install for the target
version. To roll back, set `PROTOPEEK_VERSION` to the previous tag and rerun the
matching installer after stopping ProtoPeek. Launch on loopback and reconnect a
non-production target before normal use.

Saved launcher targets live in the local browser profile. Back up browser site
data before a major launcher migration.

## Uninstall

For package-manager installs, use `brew uninstall protopeek` or
`scoop uninstall protopeek`. For a Unix release-resolver install, remove
`protopeek`, the ProtoPeek-owned `pp`, `.protopeek-install`, and the
`protopeek.1` and `pp.1` files from the configured install/man directories. For
a PowerShell release-resolver install, remove
`%LOCALAPPDATA%\Programs\ProtoPeek` and remove that directory from the user
PATH. Never remove an unrelated `pp` command. Browser-saved targets remain
until cleared through browser site-data controls.

For the Windows installer, also remove the owned
`%APPDATA%\Microsoft\Windows\Start Menu\Programs\ProtoPeek\ProtoPeek.lnk` shortcut (or the
custom shortcut location). The PATH entry is the `bin` directory inside the installation.

## Docker

No public container image is claimed. Build the local development image, then
keep its published host port on loopback:

```sh
make docker
docker run --rm -p 127.0.0.1:8080:8080 protopeek:dev
```

The image's `-allow-non-loopback-bind` flag permits its container-interface
listener but keeps browser requests limited to loopback Hosts and matching
Origins. It is distinct from `-unsafe-allow-remote`, which disables that guard
and requires an authenticated, TLS-terminated, rate-limited boundary.
