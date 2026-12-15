# aria2 companion provenance

Standard current-source builds of `protopeek` and `pp` include one compressed
aria2 1.37.0 companion for Windows amd64 or Linux amd64, arm64 or 386. Other
targets and `protopeek_lite` builds can use an installed engine. A new queue
without aria2 can use the single-connection HTTP(S) fallback. Published v0.9.0
used a separate Windows amd64 archive and did not bundle aria2 on Linux.

The configured executable takes priority, then PATH, then this companion. Extraction happens only
on demand, into the OS user cache. The archive, executable and accompanying notices
have individual SHA-256 pins. ProtoPeek communicates with the separate process through a
secret-authenticated loopback JSON-RPC connection. The standard build uses its embedded fallback without a network request.

## Linux

Static builds from upstream aria2 source use Zig 0.15.2, musl, libc++ and
LibreSSL 4.4.1. They use the host's trust store for HTTPS. The build keeps
JSON-RPC and message digests and disables BitTorrent, Metalink, WebSockets,
localization and unused libraries. ProtoPeek accepts HTTP(S) URLs only.

| Target | Embedded ZIP SHA-256 |
| --- | --- |
| amd64 | `8517d359c7275f83be5ee8c60ff279636cea2e8cc45afd5221624110e3502932` |
| arm64 | `6a343cae505e3264d96bb291cdb382cf7e8feb5a6c7111e8ee45fac943821eab` |
| 386 | `f378aea529dfccf9fbdde0548ed48bb583c672de25bcecd5346d5c8637183952` |

To reproduce on x86_64 Linux, unpack the source companion below in a fresh
directory. From `aria2-sources/`, download the Zig **compiler** archive
`https://ziglang.org/download/0.15.2/zig-x86_64-linux-0.15.2.tar.xz` beside
the included Zig **source** archive. Run `bash build-aria2-linux.sh` with
GNU make, pkg-config, file, tar, xz and Python 3 available. The script verifies
all three build inputs, cross-compiles the binaries and emits the ZIPs,
`LICENSE.linux` and hashes. Compare with `assets/` and the member pins in
`bundle_linux*.go`. Two clean builds produced byte-identical archives.

## Windows

Windows amd64 uses the unmodified official
[aria2 1.37.0 win-64bit-build1 archive](https://github.com/aria2/aria2/releases/tag/release-1.37.0).
Its 2,475,379 compressed bytes add about 2.36 MiB to each executable.

- Archive SHA-256: `67d015301eef0b612191212d564c5bb0a14b5b9c4796b76454276a4d28d9b288`
- Executable SHA-256: `be2099c214f63a3cb4954b09a0becd6e2e34660b886d4c898d260febfe9d70c2`
- Upstream tag: `release-1.37.0`; build recipe: included `Dockerfile.mingw`, with
  `HOST=x86_64-w64-mingw32`, `ARIA2_VERSION=release-1.37.0`, `ARIA2_REF=tags/release-1.37.0`.

Upstream `README.mingw` records the statically linked versions: GMP 6.3.0, Expat 2.5.0,
SQLite 3.43.1, zlib 1.3, c-ares 1.19.1, libssh2 1.11.0. It also records that TLS 1.3 and
daemon mode do not work in this Windows build. A separately configured newer engine can replace it.
The upstream recipe is preserved for reference; byte-for-byte reproducibility has not been established.

## Source distribution

aria2 is GPL-2.0-or-later; the full COPYING and upstream notices are in `notices/` and in the
embedded archive. Do not describe the companion as MIT. Linked components carry their own notices
in their corresponding source archives.

Run `bun scripts/package-aria2-sources.ts .local/aria2-sources` before packaging. It obtains the
exact source versions listed above from their publishers and verifies the committed SHA-256
manifest. It includes the source build scripts, licenses, and pinned provenance. The release workflow
packages that directory as `aria2-1.37.0-companion-sources.tar.gz` and attaches it to the same draft
release as the executables. Keep source download access alongside binary access when publishing or
mirroring those artifacts. This is a build/release step, never an installer download.

The Windows archive itself can be refreshed from
`https://github.com/aria2/aria2/releases/download/release-1.37.0/aria2-1.37.0-win-64bit-build1.zip`.
Verify both committed digests before changing the payload. For a version update, update sources,
notices, digests, platform tests, and upstream limitations together.

## Optional Windows x64 lightweight local preview

To build a lightweight Windows package with a verified ZIP beside the executables:

```powershell
./scripts/build-lite-windows.ps1 -OutputDirectory .local/protopeek-lite-preview
```

Add `-CoreOnly` to omit the offline ZIP and install the verified engine from Extensions later.

Choose a new output directory. The script stages both commands and notices. With
`-CoreOnly`, use Extensions to fetch the pinned archive into the user cache. A
verified v0.7.0 cache also works offline. Standard stable and preview recipes
now embed the engine and do not publish a separate Windows ZIP for aria2.
Redistributions that include aria2 must carry the corresponding source and notices.
