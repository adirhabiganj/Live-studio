#!/usr/bin/env bash
set -euo pipefail

echo "Building Mobile Camera UI assets..."
npm install --legacy-peer-deps
npm run build

rm -rf android-app/app/src/main/assets/studio
mkdir -p android-app/app/src/main/assets/studio
cp -r dist/. android-app/app/src/main/assets/studio/

echo "Building Windows-Live-Studio-Camera.apk..."
cd android-app
gradle assembleDebug --no-daemon --stacktrace
cp app/build/outputs/apk/debug/app-debug.apk ../Windows-Live-Studio-Camera.apk
echo "Done! Windows-Live-Studio-Camera.apk is ready in the root directory."
