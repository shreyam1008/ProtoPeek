#!/usr/bin/env bash
# Build-time only. Run in a fresh directory with the three named upstream
# archives. The resulting ZIPs are inputs to go:embed, never fetched at runtime.
set -euo pipefail
root=$PWD
export LC_ALL=C SOURCE_DATE_EPOCH=1700352000
export PATH="$root/zig-x86_64-linux-0.15.2:$PATH"
export ZIG_GLOBAL_CACHE_DIR="$root/zig-cache"
sha256sum --check <<'EOF'
02aa270f183da276e5b5920b1dac44a63f1a49e55050ebde3aecc9eb82f93239  zig-x86_64-linux-0.15.2.tar.xz
290cdf1b53c086255dc302f118b98602a444e9ae6d11e9bfdd8c9b1b60aa3a22  libressl-4.4.1.tar.gz
60a420ad7085eb616cb6e2bdf0a7206d68ff3d37fb5a956dc44242eb2f79b66b  aria2-1.37.0.tar.xz
EOF
tar xf zig-x86_64-linux-0.15.2.tar.xz
tar xf libressl-4.4.1.tar.gz
tar xf aria2-1.37.0.tar.xz
export AR='zig ar' RANLIB='zig ranlib'
export CFLAGS="-Os -ffunction-sections -fdata-sections -fno-ident -ffile-prefix-map=$root=."
export CXXFLAGS="$CFLAGS -std=c++14 -Wno-date-time -Wno-deprecated-literal-operator"
export LDFLAGS="-static -Wl,--gc-sections -s"
unset PKG_CONFIG_PATH
for target in x86_64 aarch64 x86; do
  host=$target-linux-musl
  if [ "$target" = x86 ]; then host=i686-linux-musl; fi
  export CC="zig cc -target $target-linux-musl" CXX="zig c++ -target $target-linux-musl"
  export PKG_CONFIG_LIBDIR="$root/$target/sys/usr/lib/pkgconfig"
  export PKG_CONFIG_SYSROOT_DIR="$root/$target/sys"
  mkdir -p "$target"
  mkdir "$target/ssl" "$target/aria"
  cd "$root/$target/ssl"
  "$root/libressl-4.4.1/configure" --host="$host" --prefix=/usr --with-openssldir=/etc/ssl \
    --disable-tests --disable-shared --disable-dependency-tracking
  make -j"${JOBS:-8}" -s
  make -s DESTDIR="$PKG_CONFIG_SYSROOT_DIR" install
  # The .la files would redirect libtool to the build host's /usr/lib.
  rm -f "$PKG_CONFIG_SYSROOT_DIR/usr/lib/"*.la
  cd "$root/$target/aria"
  "$root/aria2-1.37.0/configure" --host="$host" --prefix=/usr --disable-shared --enable-static \
    --disable-dependency-tracking --disable-bittorrent --disable-metalink --disable-websocket \
    --disable-nls --without-libxml2 --without-libexpat --without-libz --without-libcares \
    --without-libssh2 --without-sqlite3 --without-libnettle --without-libgmp --without-libgcrypt \
    --without-gnutls --with-openssl --enable-ssl
  make -C src -j"${JOBS:-8}" -s
  file src/aria2c | grep 'statically linked'
  cd "$root"
done

python3 - <<'PY'
from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

zig = Path('zig-x86_64-linux-0.15.2')
notices = bytearray()
for name, source in [
    ('LibreSSL 4.4.1', Path('libressl-4.4.1/COPYING')),
    ('Zig 0.15.2', zig / 'LICENSE'),
    ('musl', zig / 'lib/libc/musl/COPYRIGHT'),
    *((lib, zig / 'lib' / lib / 'LICENSE.TXT') for lib in ('libcxx', 'libcxxabi', 'libunwind')),
]:
    notices.extend(f'\n{name}\n\n'.encode() + source.read_bytes())
Path('LICENSE.linux').write_bytes(notices)
for target, arch in [('x86_64', 'amd64'), ('aarch64', 'arm64'), ('x86', '386')]:
    output = Path(f'aria2-1.37.0-linux-{arch}.zip')
    files = [Path('aria2-1.37.0/COPYING'), Path('aria2-1.37.0/AUTHORS'),
             Path('LICENSE.linux'), Path(target, 'aria/src/aria2c')]
    with ZipFile(output, 'w') as archive:
        for path in files:
            data = path.read_bytes()
            print(path, len(data), sha256(data).hexdigest())
            archive.writestr(ZipInfo(path.name), data, ZIP_DEFLATED, compresslevel=9)
    print(output, output.stat().st_size, sha256(output.read_bytes()).hexdigest())
PY
