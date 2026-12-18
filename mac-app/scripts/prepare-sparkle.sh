#!/bin/zsh
set -euo pipefail
cd "${0:A:h}/.."
if [[ -f vendor/Sparkle/Sparkle.framework/Sparkle ]]; then exit 0; fi
mkdir -p vendor/Sparkle
archive=$(mktemp -t lecture-sparkle)
trap 'rm -f "$archive"' EXIT
curl -fL --retry 3 -o "$archive" https://github.com/sparkle-project/Sparkle/releases/download/2.10.0/Sparkle-2.10.0.tar.xz
actual=$(shasum -a 256 "$archive" | cut -d ' ' -f 1)
[[ "$actual" == c2bf58aa8387266ac179357b1415d6f2635f044da8be41042af32425dae6da0c ]] || { print 'Sparkle checksum mismatch'; exit 1; }
tar -xf "$archive" -C vendor/Sparkle
