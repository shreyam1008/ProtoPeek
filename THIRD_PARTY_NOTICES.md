# Third-party notices

ProtoPeek includes third-party components under their respective licenses.

## QUIC and HTTP/3 (current source)

`github.com/quic-go/quic-go` v0.64.1 is Copyright (c) 2016 the quic-go authors & Google, Inc.,
under the MIT license. `github.com/quic-go/qpack` v0.6.0 is also MIT licensed. Full license
texts are included in `third_party/licenses/quic-go-MIT.txt` and `qpack-MIT.txt` and accompany
release archives. The pinned transport is used only by explicitly started HTTP/3 diagnostics;
it starts no listener or background service when the application opens.

## Cap’n Proto Go runtime (current source)

`capnproto.org/go/capnp/v3` v3.1.0-alpha.2 is Copyright (C) 2014 the go-capnproto
authors and contributors, under the MIT license. Its `github.com/colega/zeropool`
dependency is under Apache-2.0. Full license texts accompany this source and release
archives in `third_party/licenses/`. The official `capnp` C++ compiler is an optional
separately installed tool; its executable is not bundled with ProtoPeek.

## aria2 1.37.0 companion (Windows amd64 and Linux amd64, arm64, 386)

Copyright Tatsuhiro Tsujikawa and aria2 contributors. GPL-2.0-or-later.
The engine runs as a separate local process. Release archives include `aria2-notices/`.
COPYING, AUTHORS and platform notices are extracted beside the executable. Windows uses
the upstream executable with README.mingw and LICENSE.OpenSSL. Linux uses a static
build from source; LICENSE.linux contains notices for LibreSSL, Zig, musl, libc++,
libc++abi and libunwind. The corresponding sources and build recipes are distributed
with the same release as `aria2-1.37.0-companion-sources.tar.gz`.
See `internal/bundledaria2/README.md` in source for hashes, source versions, and build provenance.
Stable ProtoPeek v0.5.0 does not include this companion.

## `@cloudflare/speedtest` 1.17.0

Copyright (c) 2023 Cloudflare

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge, publish, distribute,
sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT
OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
