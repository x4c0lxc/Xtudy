#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
scripts/prepare-sparkle.sh
stage=$(mktemp -d /tmp/xtudy-mac-XXXXXX)
trap 'rm -rf "$stage"' EXIT
app="$stage/Xtudy-Preview.app"
mkdir -p "$app/Contents/"{MacOS,Resources,Frameworks}
swiftc -swift-version 5 -O -target arm64-apple-macosx13.0 Sources/*.swift -o "$app/Contents/MacOS/LectureStudy" -framework AppKit -framework WebKit -framework PDFKit -framework Vision -framework Security -framework Network -framework CryptoKit -F vendor/Sparkle -framework Sparkle -Xlinker -rpath -Xlinker @executable_path/../Frameworks
ditto --noextattr --noqtn Info.plist "$app/Contents/Info.plist"
ditto --noextattr --noqtn Resources "$app/Contents/Resources"
ditto --noextattr --noqtn vendor/Sparkle/Sparkle.framework "$app/Contents/Frameworks/Sparkle.framework"
xattr -cr "$app"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
out=${1:-"$PWD/output/preview-36/Xtudy-Preview.app"}
if [[ -e "$out" ]]; then
 printf 'Build destination already exists: %s\n' "$out" >&2
 exit 1
fi
mkdir -p "${out:h}"
ditto --noextattr --noqtn "$app" "$out"
printf 'Built: %s\n' "$out"
