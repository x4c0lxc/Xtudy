#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
scripts/prepare-sparkle.sh
mkdir -p output/Xtudy.app/Contents/MacOS output/Xtudy.app/Contents/Resources
swiftc -swift-version 5 -O -target arm64-apple-macosx13.0 Sources/*.swift -o output/Xtudy.app/Contents/MacOS/LectureStudy -framework AppKit -framework WebKit -framework PDFKit -framework Vision -framework Security -framework Network -framework CryptoKit -F vendor/Sparkle -framework Sparkle -Xlinker -rpath -Xlinker @executable_path/../Frameworks
cp Info.plist output/Xtudy.app/Contents/Info.plist
cp -R Resources/* output/Xtudy.app/Contents/Resources/
mkdir -p output/Xtudy.app/Contents/Frameworks
cp -R vendor/Sparkle/Sparkle.framework output/Xtudy.app/Contents/Frameworks/
codesign --force --deep --sign - output/Xtudy.app
printf 'Built: %s/output/Xtudy.app\n' "$PWD"
