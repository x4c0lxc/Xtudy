#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
mkdir -p output/课前.app/Contents/MacOS output/课前.app/Contents/Resources
swiftc -swift-version 5 -O -target arm64-apple-macosx13.0 Sources/*.swift -o output/课前.app/Contents/MacOS/LectureStudy -framework AppKit -framework WebKit -framework PDFKit -framework Vision -framework Security -framework Network -framework CryptoKit
cp Info.plist output/课前.app/Contents/Info.plist
cp -R Resources/* output/课前.app/Contents/Resources/
codesign --force --deep --sign - output/课前.app
printf 'Built: %s/output/课前.app\n' "$PWD"
