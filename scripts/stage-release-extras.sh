#!/usr/bin/env bash
# GoReleaser hashes extra files at their source paths without copying them to dist.
set -euo pipefail

dist=${1:-dist}
for extra in install.sh install.ps1 .local/aria2-1.37.0-companion-sources.tar.gz; do
  cp "$extra" "$dist/$(basename "$extra")"
done
cp internal/bundledaria2/assets/aria2-1.37.0-win-64bit-build1.zip "$dist/protopeek-aria2-1.37.0-win-64bit-build1.zip"
