# ProtoPeek distribution log

## v0.13.0 release checkpoint — 1 January 2027

[v0.13.0](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.13.0) was published from `c0ba9a5bc18bc14eecbf913de953afe5ecc5c681` (release `506411197`).
All 25 public files matched the verified draft. Verified 23 attestations
against the tag and source, plus eight SPDX inventories.

| Channel | Verification |
| --- | --- |
| Source and packaging | [Workflows](https://github.com/shreyam1008/ProtoPeek/pull/53), [master](https://github.com/shreyam1008/ProtoPeek/actions/runs/53131236326) and [release](https://github.com/shreyam1008/ProtoPeek/actions/runs/53132032177) passed, including the Snap lifecycle. |
| Direct installers | [Draft](https://github.com/shreyam1008/ProtoPeek/actions/runs/53133141455) and [public](https://github.com/shreyam1008/ProtoPeek/actions/runs/53133742562) checks passed fresh installation and v0.12.1 upgrades on Linux x64 and Windows x64. Both macOS archives passed static checks. Native macOS direct installation and upgrade remain pending. |
| Homebrew | [Formula](https://github.com/shreyam1008/homebrew-tap/pull/14) and [main CI](https://github.com/shreyam1008/homebrew-tap/actions/runs/53134567289) passed on Linux and macOS. |
| Scoop | [Manifest](https://github.com/shreyam1008/scoop-bucket/pull/26) and [Windows CI](https://github.com/shreyam1008/scoop-bucket/actions/runs/53134421907) passed. |
| APT | [Publication](https://github.com/shreyam1008/ProtoPeek/actions/runs/53133696511) and [Ubuntu install, upgrade and removal](https://github.com/shreyam1008/ProtoPeek/actions/runs/53134079351) passed. Verified both signatures, all six indexes and three package hashes. |
| Microsoft Store | Verified the [x64 candidate](https://github.com/shreyam1008/ProtoPeek/actions/runs/53133696428) against the release archive. Submission and certification remain pending. |
| WinGet community repository | The [Windows Server 2025 x64 check](https://github.com/shreyam1008/ProtoPeek/actions/runs/53134687742) validated the two local manifests with WinGet 1.30.320. No public listing yet. |

For the WinGet candidate, `winget install --manifest` replaced v0.12.1 in place
and retained one registration. Fresh installation and removal also passed.
Both `pp.exe` and `protopeek.exe` matched the release hashes after each install.
The separate [`winget upgrade --manifest` check](https://github.com/shreyam1008/ProtoPeek/actions/runs/53134184741)
could not identify the installed local package. Community-source upgrades and
native x86 and arm64 installation remain unverified.

On Linux, `pp update` installed both commands byte for byte from the verified
public archive. A v0.12.1 profile retained a saved HTTP request and a completed
download. The direct CLI, paired CLI and MCP returned identical extension data.
All 15 standalone managed commands ran with the published Linux client,
including a gRPC health probe, a WebSocket exchange and local file comparisons.
The Linux package ran against loopback HTTP, gRPC, WebSocket, SSE and Cap’n Proto
services. Chromium, Firefox, paired CLI and MCP exercised Prometheus 3.17.0,
Grafana 13.4.1 and OpenTelemetry Collector Contrib 0.167.0 locally. Device
names and multipath locations used fixtures. The Linux networking job checked
Tailscale 1.106.6, Headscale peers, NetBird and direct transfers with a raw CID.
Kubo 0.43.2 agreed offline at 0, 3, 262,144 and 2,097,152 bytes.
See the [screenshot record](screenshots.json).

## v0.12.1 release checkpoint — 1 January 2027

[v0.12.1](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.12.1) was published from `90d86245f61210e4a47390f999332cb67328cc6c` (release `506296418`).
All 25 public files matched the verified draft, including checksums and the Snap.
Verified 23 attestations against the tag and source, and eight SPDX inventories.
The v0.12.0 draft stayed unpublished after a 320 px check exposed an off-screen
search button. v0.12.1 includes that fix. Upgrade tests started from v0.11.0.

| Channel | Verification |
| --- | --- |
| Source and packaging | [JSON graph](https://github.com/shreyam1008/ProtoPeek/pull/48), [mobile fix](https://github.com/shreyam1008/ProtoPeek/pull/49), [master](https://github.com/shreyam1008/ProtoPeek/actions/runs/53115318714) and [release](https://github.com/shreyam1008/ProtoPeek/actions/runs/53115766751) passed, including the Snap lifecycle. |
| Direct installers | [Draft](https://github.com/shreyam1008/ProtoPeek/actions/runs/53116864302) and [public](https://github.com/shreyam1008/ProtoPeek/actions/runs/53117190374) checks passed fresh installation and v0.11.0 upgrades on Linux x64 and Windows x64. Both macOS archives passed static checks. Native macOS direct installation and upgrade remain pending. |
| Homebrew | [Formula](https://github.com/shreyam1008/homebrew-tap/pull/13) and [main CI](https://github.com/shreyam1008/homebrew-tap/actions/runs/53118027495) passed on Linux and macOS. |
| Scoop | [Manifest](https://github.com/shreyam1008/scoop-bucket/pull/25) and [Windows CI](https://github.com/shreyam1008/scoop-bucket/actions/runs/53117884973) passed. |
| APT | [Publication](https://github.com/shreyam1008/ProtoPeek/actions/runs/53117164768) and [Ubuntu install, upgrade and removal](https://github.com/shreyam1008/ProtoPeek/actions/runs/53117470990) passed. Verified both signatures, all six indexes and three package hashes. |
| Microsoft Store | Verified the [x64 candidate](https://github.com/shreyam1008/ProtoPeek/actions/runs/53117164705) against the release archive. Submission and certification remain pending. |

The Linux `pp update` check upgraded both v0.11.0 commands to the exact public
archive bytes. On the public Linux build Chromium and Firefox found a nested
value in a 48,002-value response. The same JSON input produced identical nodes
via direct CLI, paired CLI and MCP. The previous profile kept a saved HTTP
request and a completed download. See the [screenshot record](screenshots.json).

## v0.11.0 release checkpoint — 18 December 2026

Stable [v0.11.0](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.11.0) was published from
`2bf5ed25d751b11d255e172d06485e20b702da6d` (release `488062473`). All 25 public files matched the verified
draft: 22 entries in `checksums.txt`, the separate Snap and its checksum, and the
manifest itself. Verified 23 GitHub attestations against this commit, tag and
release workflow on hosted runners. Each of the eight archives has an SPDX inventory.

| Channel | Verification |
| --- | --- |
| Source | [PR #46](https://github.com/shreyam1008/ProtoPeek/pull/46) and [master CI](https://github.com/shreyam1008/ProtoPeek/actions/runs/50319983832) passed nine jobs each. Native macOS CI was deferred. |
| Packaging | The [release workflow](https://github.com/shreyam1008/ProtoPeek/actions/runs/50320737726) checked the exact source, embedded aria2, archives, checksums, Snap lifecycle and Store package contract. |
| Direct installers | [Draft](https://github.com/shreyam1008/ProtoPeek/actions/runs/50322562592) and [public](https://github.com/shreyam1008/ProtoPeek/actions/runs/50323220971) installs and v0.10.0 upgrades passed on Linux x64 and Windows x64. Both commands started with embedded assets. The public check also tested default stable resolution and the Windows shortcut. |
| macOS | Both commands in the Intel and Apple Silicon archives matched the source, architecture and manual version. Native direct installer and upgrade checks are pending. |
| Homebrew | [Formula](https://github.com/shreyam1008/homebrew-tap/pull/9) pins four archives. [Main CI](https://github.com/shreyam1008/homebrew-tap/actions/runs/50324275516) verified installation, commands, manuals and linkage on Linux and macOS. |
| Scoop | [Manifest](https://github.com/shreyam1008/scoop-bucket/pull/18) pins three Windows archives. [Main CI](https://github.com/shreyam1008/scoop-bucket/actions/runs/50323912407) verified installation, both commands, update, removal and autoupdate. |
| Signed APT | [Publication](https://github.com/shreyam1008/ProtoPeek/actions/runs/50323157376) and [Ubuntu amd64 acceptance](https://github.com/shreyam1008/ProtoPeek/actions/runs/50324053630) passed install, v0.10.0 upgrade and removal. Verified both signatures, all six indexes and all three package hashes. Each Debian package uses the matching archive executable with a `pp` symlink. |
| Microsoft Store | The [x64 MSIX candidate](https://github.com/shreyam1008/ProtoPeek/actions/runs/50323158214) matches the Windows archive, including embedded aria2. [Store delivery](microsoft-store.md) remains at v0.7.0.0 pending submission and certification. |
| Snap | The attached amd64 classic Snap passed installation, both commands and removal on Ubuntu. Snap Store publication requires desktop acceptance, credentials and approval. |

Chromium opened all 30 workbenches from the public Linux x64 package at 1440,
393 and 320 pixels. An upgrade from v0.10.0 kept a saved HTTP request and a completed
download without replaying either. A page check and a live queue at desktop and
phone widths used real CSV, PNG, MP4 and WAV files. All four matched the originals.
Inspect for Desktop linked three HTTP streams to a Chromium child process. The
[seven screenshots](screenshots.json) record the binary and image hashes.

The first public Windows run exhausted the hosted runner’s anonymous GitHub
API quota before installation. The [Windows retry](https://github.com/shreyam1008/ProtoPeek/actions/runs/50323220971/job/155234181793)
passed against the same release and file digests.

`pp update` upgraded the public v0.10.0 Linux x64 command pair. Both binaries
matched the v0.11.0 archive, and a second check reported the installed version.
The public build also passed read-only CLI and MCP app inspection, browser request
review and pairing revocation. The Chrome DevTools panel recorded a POST and a 404
from a local test page and stopped at the 512-request limit in a separate run.

## v0.10.0 release checkpoint — 15 December 2026

Stable [v0.10.0](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.10.0) was published from
`5520cec941e00399fb1909a25f8ff09ef7053b5b` (release `483628499`). All 25 public files matched the verified
draft: 22 entries in `checksums.txt`, the separate Snap and its checksum, and the
manifest itself. Verified 23 GitHub attestations against this commit, tag and
release workflow on hosted runners. Each of the eight archives has an SPDX inventory.

| Channel | Verification |
| --- | --- |
| Source | [PR #43](https://github.com/shreyam1008/ProtoPeek/pull/43) and [master CI](https://github.com/shreyam1008/ProtoPeek/actions/runs/49601145851) passed nine jobs each. Native macOS CI was deferred. |
| Packaging | The [release workflow](https://github.com/shreyam1008/ProtoPeek/actions/runs/49602039505) checked the exact source, embedded aria2, archives, checksums, Snap lifecycle and Store package contract. |
| Direct installers | [Draft](https://github.com/shreyam1008/ProtoPeek/actions/runs/49604729005) and [public](https://github.com/shreyam1008/ProtoPeek/actions/runs/49605594024) installs and v0.9.0 upgrades passed on Linux x64 and Windows x64. Both commands started with embedded assets. The public check also tested default stable resolution and the Windows shortcut. |
| macOS | Both commands in the Intel and Apple Silicon archives matched the source, architecture and manual version. Native direct installer and upgrade checks are pending. |
| Homebrew | [Formula](https://github.com/shreyam1008/homebrew-tap/pull/8) pins four archives. [Main CI](https://github.com/shreyam1008/homebrew-tap/actions/runs/49607792668) verified installation, commands, manuals and linkage on Linux and macOS. |
| Scoop | [Manifest](https://github.com/shreyam1008/scoop-bucket/pull/16) pins three Windows archives. [Main CI](https://github.com/shreyam1008/scoop-bucket/actions/runs/49606481722) verified installation, both commands, update, removal and autoupdate. |
| Signed APT | [Publication](https://github.com/shreyam1008/ProtoPeek/actions/runs/49605538076) and [Ubuntu amd64 acceptance](https://github.com/shreyam1008/ProtoPeek/actions/runs/49606538075) passed install, v0.9.0 upgrade and removal. Verified both signatures, all six indexes and all three package hashes. Each Debian package uses the matching archive executable with a `pp` symlink. |
| Microsoft Store | The [x64 MSIX candidate](https://github.com/shreyam1008/ProtoPeek/actions/runs/49605538370) matches the Windows archive, including embedded aria2. [Store delivery](microsoft-store.md) remains at v0.7.0.0 pending submission and certification. |
| Snap | The attached amd64 classic Snap passed installation, both commands and removal on Ubuntu. Snap Store publication requires desktop acceptance, credentials and approval. |

Chromium opened all 29 workbenches from the public Linux x64 package at 1440,
393 and 320 pixels. An upgrade from v0.9.0 kept a saved HTTP request and a completed
download without replaying either. A page check and a live queue at desktop and
phone widths used real CSV, PNG, MP4 and WAV files. All four matched the originals.
The [six screenshots](screenshots.json) record the binary and image hashes.

## v0.9.0 release checkpoint — 13 December 2026

Stable [v0.9.0](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.9.0) was published
from `e46798a6936f9d3db2c71ec0b45a7749473b8f53` (release `480075946`). The 26 public downloads
matched the accepted draft. Verification covered all 23 entries in `checksums.txt`, the separate
Snap checksum and 24 GitHub attestations tied to the tag, commit and stable release workflow.
All eight archives passed command, platform, revision, manual and notice checks. Each has an
SPDX inventory.

| Channel/check | Observed result |
| --- | --- |
| Source | [PR #36](https://github.com/shreyam1008/ProtoPeek/pull/36) and [exact master CI](https://github.com/shreyam1008/ProtoPeek/actions/runs/49063800509) passed nine jobs. Native macOS source CI was deferred after [three attempts](https://github.com/shreyam1008/ProtoPeek/actions/runs/49006615219/job/150761804412) failed to acquire a runner. |
| Packaging | [Release build](https://github.com/shreyam1008/ProtoPeek/actions/runs/49064146966) passed the source gate, archive and provenance checks, native Snap lifecycle and Windows Store packaging contract. |
| Direct installers | [Draft](https://github.com/shreyam1008/ProtoPeek/actions/runs/49065040605) and [anonymous public](https://github.com/shreyam1008/ProtoPeek/actions/runs/49065393486) acceptance passed on Linux amd64 and Windows amd64. Both commands, fresh installs, real v0.8.0 upgrades, embedded assets, startup and default installs passed. The public run also exercised the latest-stable resolver and Windows shortcut. |
| macOS archives | Both `pp` and `protopeek` in the Apple Silicon and Intel archives matched the tagged revision, Go command path, CPU and macOS 12 deployment target. Homebrew passed separately. Direct installer and upgrade acceptance remain pending. |
| Homebrew | [PR #6](https://github.com/shreyam1008/homebrew-tap/pull/6) updated four pinned archives. [Main CI](https://github.com/shreyam1008/homebrew-tap/actions/runs/49065801580) passed installation, versions, manuals and linkage on macOS and Linux. |
| Scoop | [PR #14](https://github.com/shreyam1008/scoop-bucket/pull/14) updated three pinned Windows archives. [Main CI](https://github.com/shreyam1008/scoop-bucket/actions/runs/49065800568) passed validation, install, update, removal and autoupdate. |
| Signed APT | [Publication](https://github.com/shreyam1008/ProtoPeek/actions/runs/49065365488) and [Ubuntu amd64 lifecycle](https://github.com/shreyam1008/ProtoPeek/actions/runs/49065626997) passed. Verified both GPG signatures, six indexes and the three redirected package hashes. The v0.8.0 upgrade replaced the second executable with `pp -> protopeek`; both commands worked and removal cleaned up both paths. |
| Microsoft Store | The [x64 MSIX candidate](https://github.com/shreyam1008/ProtoPeek/actions/runs/49065365580) contains the exact public executable, alias, manuals, notices and aria2 companion. The [Store-signed delivery record](microsoft-store.md) remains at v0.7.0.0 pending submission and certification. |
| Snap | The attached amd64 classic Snap passed installation, both commands and removal on Ubuntu. Desktop testing, credentials and Snap Store approval remain outstanding. |

Chromium 159 exercised the public Linux amd64 `pp` at 1440, 393 and 320 pixels across 29 tools.
After an upgrade on the same origin, a saved HTTP request preserved a safe query parameter and
omitted the token. It ran only on Send. A completed download remained available to select for
transfer without downloading it again. [Screenshot hashes and provenance](screenshots.json)
identify the four post-publication captures.

### Completing the deferred macOS checks

Run **CI** manually on `v0.9.0` to exercise the original source on Apple Silicon. Manual runs
always include macOS. To check the public install and upgrade, run **Verify release downloads
and installation** on `master` with mode `public`, tag `v0.9.0`, the full source SHA above,
previous tag `v0.8.0` and `defer_macos` unchecked. Record the native results separately.
Automatic CI uses all platforms when `PROTOPEEK_DEFER_MACOS_CI` is unset.

## v0.8.0 release checkpoint — 6 December 2026

Stable [v0.8.0](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.8.0) is public at
`471e5bb5a2f84ef28769c9bd68f341f8e295c4be`. Verified all 26 anonymous downloads, 23 manifest
hashes, the separate Snap checksum and 24 attestations pinned to the exact source, stable
release workflow and hosted runner. All eight archives contain both executable aliases,
matching manuals and SBOMs.

| Channel/check | Observed result |
| --- | --- |
| Source CI | [47681084372](https://github.com/shreyam1008/ProtoPeek/actions/runs/47681084372): all ten jobs passed in 2m52s, down from [9m16s on the previous master](https://github.com/shreyam1008/ProtoPeek/actions/runs/47678611374). Parallel execution kept aggregate runner time close: 930s versus 915s. |
| Draft packaging | [47681463074](https://github.com/shreyam1008/ProtoPeek/actions/runs/47681463074): source gate, archives and attestations, native Snap and Windows Store contract passed in 6m37s, versus [14m53s for v0.7.0](https://github.com/shreyam1008/ProtoPeek/actions/runs/39940905720). Timing is workflow creation to final job completion; native installer verification is separate. |
| Direct installers | [Draft](https://github.com/shreyam1008/ProtoPeek/actions/runs/47682164121) and [public](https://github.com/shreyam1008/ProtoPeek/actions/runs/47682356975) checks passed on Linux amd64, macOS arm64 and Windows amd64: fresh install, v0.7.0 upgrade, embedded app startup and default-path install. Public mode also verified unpinned Latest and the preferred-port Windows shortcut. |
| Homebrew | [PR #5](https://github.com/shreyam1008/homebrew-tap/pull/5) pinned all four archives. [Native macOS and Linux checks](https://github.com/shreyam1008/homebrew-tap/actions/runs/47683168919) verified installation, aliases, manuals and linkage. |
| Scoop | [PR #9](https://github.com/shreyam1008/scoop-bucket/pull/9) pinned all three archives. [Windows checks](https://github.com/shreyam1008/scoop-bucket/actions/runs/47682984207) passed installation, update, removal and three-architecture autoupdate. |
| Signed APT | [Publication](https://github.com/shreyam1008/ProtoPeek/actions/runs/47682356677) and [native lifecycle](https://github.com/shreyam1008/ProtoPeek/actions/runs/47682572738) passed. Both public GPG signatures, all six plain/compressed indexes and all three redirected packages matched the signed hashes. Native install, v0.7.0 upgrade and removal passed on Ubuntu amd64. |
| Microsoft Store | [The v0.8.0.0 candidate MSIX](https://github.com/shreyam1008/ProtoPeek/actions/runs/47682356641) wraps the verified public Windows x64 archive and companion. Store submission and Store-signed acceptance are still pending; the latest verified Store delivery remains v0.7.0.0. |
| Snap | The attached v0.8.0 Snap passed actual classic installation, both commands and removal on hosted Ubuntu. Snap Store release requires desktop acceptance, credentials and store approval. |

## v0.7.0 release checkpoint — 23 October 2026

All requested PRs are merged. Stable [v0.7.0](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.7.0)
is public at source `16044643efb349f8586f4278a83988b35a0932d9`.
All 25 anonymous downloads match their verified artifact bytes, with 22 indexed
payload hashes, a separate Snap receipt and 23 strict provenance attestations.

| Channel/check | Observed result |
| --- | --- |
| Release build | [39940905720](https://github.com/shreyam1008/ProtoPeek/actions/runs/39940905720): archives and Snap passed; stable assets and tag remain unchanged. |
| Public installers | [39946942897](https://github.com/shreyam1008/ProtoPeek/actions/runs/39946942897): Windows, Linux and macOS fresh install, real v0.6.1 upgrade and unpinned Latest install passed, including exact binaries, HTTP assets and cleanup. |
| Homebrew | [39944413066](https://github.com/shreyam1008/homebrew-tap/actions/runs/39944413066) passed macOS/Linux native installation, tests, manuals and linkage at `cf84af9ce257888c10e6472ffe1b3307d12923bf`. |
| Scoop | [39944425334](https://github.com/shreyam1008/scoop-bucket/actions/runs/39944425334) passed Windows validation, install/update/removal and three-architecture autoupdate at `a6ad6b9c5235758252268c8bb086d30b33862ae8`. |
| Signed APT | Anonymous HTTPS indexes, both GPG signatures and all three redirected package hashes verified. Full [39949019856](https://github.com/shreyam1008/ProtoPeek/actions/runs/39949019856) passed Ubuntu amd64 install/runtime, real upgrade, removal and receipt upload. Earlier [39947844401](https://github.com/shreyam1008/ProtoPeek/actions/runs/39947844401) passed lifecycle checks but upload hit APT's private cache; the corrected upload selects JSON receipts and logs. |
| Microsoft Store | [Package build 39944225831](https://github.com/shreyam1008/ProtoPeek/actions/runs/39944225831) passed; Submission 2 submitted and approved on 23 October. Official WinGet Store installation delivered signed 0.7.0.0; current-host install/runtime/removal passed, including exact public binaries, both aliases, HTTP/assets, 20-entry catalog, guards, managed-update guidance and a hashed 512 KiB bundled-aria2 loopback transfer. Prior Store-version upgrade and Start-menu/browser opening remain unverified. See the [native checkpoint](microsoft-store.md). |
| Snap Store | Public checksummed v0.7.0 candidate and hosted Linux runtime proof exist. Desktop acceptance, maintainer credentials and Store approval remain separate; no Store publication is claimed. |

Actual packaged Windows browser/API checks covered HTTP, gRPC and streaming,
WebSocket/SSE, Cap'n Proto, all 20 extension entries, paired agent tools, bounded
TCP/packet evidence, resumable downloads, media/page jobs and approved local file
transfer with output hashes. These owned loopback checks do not establish every
provider account, live capture environment or physical LAN/VPN route.

The website promotion uses actual v0.7.0 package screenshots, retains historical
captures and distinguishes six native extension workbenches from fourteen guides
or links. Final source CI and deployment acceptance are separate from the immutable
tagged release and recorded against the actual deployed source.

## Personal Ubuntu publication checkpoint — 12 September 2026

PR #22 merged after all CI checks passed (including Windows/macOS/Linux, installers and release contract). The metadata-only corrected `protopeek_0.6.1_amd64-store1.snap` and SHA-256/provenance receipts are attached to v0.6.1. Registration returned `reserved_name` for exact name `protopeek`; no alternative was registered. Name resolution, classic review and runtime acceptance remain. Microsoft submission 1 was rechecked: In certification, automatic publication after approval.

The owner approved the Canonical requests, but separate forum authentication has not completed; do not claim a submitted topic. [Windows continuation](https://github.com/shreyam1008/buggy/blob/master/docs/projects/flagship-windows-handoff-2026-09-12.md). The Snap workflow selects the corrected asset for this exact release and verifies its receipt.


## Agent discovery and Snap automation — 12 September 2026

The website now publishes the API catalog, OpenAPI document, ARD capability
manifest, MCP Server Card, Auth metadata, Agent Skill index, and read-only WebMCP
tools. These resources describe the local-only boundary accurately; no hosted
MCP or OAuth endpoint is invented.

The stable tag workflow now builds a classic-confinement Snap for both `protopeek`
and `pp`, attaches `protopeek_<version>_amd64.snap` and its checksum to the draft
GitHub release, and leaves Store promotion to the credential-gated candidate
workflow. A Linux desktop smoke test and Store review remain open gates.

## Microsoft Store preparation — 11 September 2026

Reserved `ProtoPeek` as MSIX product `9MXQ75XW900Q`, created Submission 1, and saved
Properties (Developer tools / Networking, support and privacy). Stable v0.6.1 was
checksummed, packaged as 0.6.1.0, registered for development, and tested through its
console alias and a real browser HTTP request. Original logo and genuine screenshots
were uploaded after the owner enabled Chrome extension file-URL access. Microsoft
validated the CI package; all required sections are Complete. Submission 1 is now
In certification (preprocessing), with publishing after approval. It is not yet live.
See [full record and remaining gates](microsoft-store.md).

## Verified edge overhaul — 7 September 2026

Implementation `197033801f7b2a229018d26937627e9dd53f0249` published through
[Edge Release 34121480924](https://github.com/shreyam1008/ProtoPeek/actions/runs/34121480924).
[CI 34121480901](https://github.com/shreyam1008/ProtoPeek/actions/runs/34121480901) and
[Pages 34121479824](https://github.com/shreyam1008/ProtoPeek/actions/runs/34121479824) passed.
The downloaded Windows ZIP matched SHA-256
`58cdcd752ebf7751d34701dfa52ff6af273742e34d8dcf32b68a1515ef01fc37`;
its Go 1.26.8 executable reports that exact VCS revision and `vcs.modified=false`.
This is a dated artifact checkpoint; the rolling edge checksum changes after later source commits.

Edge includes persistent grouped navigation, last-tool resume, shared workspace layouts, mobile
command search, new download-folder creation and local MCP/CLI agent access. Stable installers,
Homebrew and Scoop remain v0.6.1. See [UI acceptance](ui-overhaul-2026-09.md),
[agent acceptance](agent-acceptance-2026-09.md) and [feature roadmap](feature-roadmap.md).
Native Nmap execution and privileged live capture remain unverified. File upload acceptance now
covers a 75-packet PCAP and a compiled Cap’n Proto schema; old picker-blocker notes below are historical.

## Current stable release — 7 September 2026

**v0.6.1 is the latest stable release.** It supersedes the v0.6.0 candidate without rewriting
that tag. The candidate was returned to draft after publication checks caught an edge-tag collision.
Stable and edge publishers now select their exact tags; release binaries use patched Go 1.26.8.

| Channel | Version | Verified evidence |
| --- | --- | --- |
| GitHub Releases | v0.6.1 | [Release run 34100713350, attempt 2](https://github.com/shreyam1008/ProtoPeek/actions/runs/34100713350/attempts/2) passed at `89acab77d2d6fbff1533b4315f3920c4cb7d17a9`; public release has 23 assets. |
| Source CI | v0.6.1 | All ten [CI jobs 34100702952](https://github.com/shreyam1008/ProtoPeek/actions/runs/34100702952) passed: Windows/Linux/macOS Go checks, web, installers, container and package contracts. Follow-up [CI 34101191909](https://github.com/shreyam1008/ProtoPeek/actions/runs/34101191909) passed after fixing the HTTP persistence test wait. |
| Product website | v0.6.1 | [Pages 34100701482](https://github.com/shreyam1008/ProtoPeek/actions/runs/34100701482) passed; current install copy, manuals and feature roadmap identify v0.6.1. |
| Windows resolver | v0.6.1 | The public `irm .../master/install.ps1 | iex` command passed from System32 in Windows PowerShell 5.1.26100.9168 and PowerShell 7.6.5, with paths containing spaces. Installed executables match the accepted archive. |
| Homebrew | v0.6.1 | Commit `9fe2d4e9a8023bc0a6d9ac57bd5a9cace7c43865`; [CI 34102349839](https://github.com/shreyam1008/homebrew-tap/actions/runs/34102349839) passed audit/style/readall, installation, runtime, linkage and manuals on macOS and Ubuntu. |
| Scoop | v0.6.1 | Commit `70c3fdb1dc6e6a7a147f2634e744712dcf9f0150`; [CI 34102346356](https://github.com/shreyam1008/scoop-bucket/actions/runs/34102346356) passed manifest validation, installation/update/removal and all three architecture autoupdate checks. |
| Edge | v0.0.0-edge | [Edge 34100702842](https://github.com/shreyam1008/ProtoPeek/actions/runs/34100702842) passed and publishes only edge-named archives. It is never the stable installer fallback. |

The release contains eight platform archives, eight SPDX SBOMs, three Debian packages, checksums,
two installers and the aria2 source companion. All 19 checksum entries match verified GitHub
stable-workflow provenance. Windows x64 ZIP SHA-256:
`b048abd632e62a453c257c053a401d5a2fc0cdebf399850589e710745894e887`.
The 29,054,809-byte ZIP contains a 39,041,536-byte canonical executable, manuals and notices.
The source companion's seven archives match the repository's pinned manifest and checksums.

Windows x64 embeds aria2; other targets use an installed engine. Package managers still supply
aria2 as a dependency. Native capture, browser file-picker automation on the review host, native
macOS/Linux interactive acceptance, signed APT, WinGet and community launch moderation remain
separate gates. See the [acceptance record](workbench-overhaul-2026-09.md) and
[portfolio tracker](https://shreyam1008.com.np/projects/#distribution-protopeek).

## Historical checkpoint — 24 August 2026

Canonical product URL: <https://protopeek.shreyam1008.com.np/>  
Repository: <https://github.com/shreyam1008/ProtoPeek>  
Last externally checked: 24 August 2026

| Channel | Version | Status | Evidence / next check |
| --- | --- | --- | --- |
| v0.5.0 promotion | v0.5.0 | **Published** | Release workflow `32664226091` passed at merge `be0b1e0876fb7075e72b4485e9ebe774d6274222`; the stable release is public with 19 assets. |
| Product website | v0.5.0 docs | **Live** | Pages deployment `32664204617` passed at the same merge; the custom origin serves the v0.5.0 site and crawlable `/downloader/` page. Search Console evidence remains separate. |
| GitHub Releases | v0.5.0 | **Live** | Published release contains eight platform archives, eight matching SBOMs, checksums, both installers, and provenance attestations. |
| Edge release | v0.0.0-edge | **Rolling prerelease** | Edge remains an explicit opt-in channel and is never a stable-resolution fallback. |
| Docker registry | — | **Not published** | The repository builds `protopeek:dev` locally; no public image is claimed. |
| Homebrew tap | v0.5.0 | **Live owned package** | PR `shreyam1008/homebrew-tap#4` merged as `291f2240732190d874e67f8fd2b967f5fd95fb9e`; post-merge CI `32665001084` passed on macOS and Ubuntu with the external aria2 dependency. |
| Scoop bucket | v0.5.0 | **Live owned package** | PR `shreyam1008/scoop-bucket#6` merged as `4b4d5fb0feff342c431e1bcfe26c7d53a3750996`; post-merge CI `32664865170` passed with the external aria2 dependency. |
| GoBarryGo compatibility | v0.0.9 → v0.5.0 | **Compatibility page live; redirect disabled** | GoBarryGo PR `#3` merged as `144c725c`; Pages deployment `32665465437` passed while the legacy release, checksums, source, and migration links remain available. |
| WinGet | — | **Planned after feedback** | Prepare and owner-submit community manifests only after the owned Scoop path and installer have accumulated initial user feedback. |
| AUR / Chocolatey | — | **Not published** | Later candidates; no package is claimed. |

The verified public baseline is v0.5.0: the six-area shell, Downloader, Security evidence, and the
GoBarryGo bridge are public through the stable website, release installers, immutable archives,
checksums, SBOMs, attestations, Homebrew, and Scoop. The package definitions declare aria2 as an
external dependency; ProtoPeek does not bundle aria2. Search Console indexing, the GoBarryGo
permanent redirect, WinGet, and community launch submissions remain separate gates rather than
being presented as shipped.
