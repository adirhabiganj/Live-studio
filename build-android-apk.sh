#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "================================================================"
echo " Windows Live Studio Camera - Build Real Android APK (.apk)"
echo "================================================================"

if ! command -v gradle >/dev/null 2>&1; then
  echo "[ERROR] Gradle / Android SDK not found."
  echo "Install JDK 17 + Android SDK + Gradle, OR run the GitHub Actions workflow:"
  echo "  .github/workflows/build-installers.yml"
  exit 1
fi

cd "$ROOT_DIR/android-app"
gradle assembleDebug

cp -f "app/build/outputs/apk/debug/app-debug.apk" "$ROOT_DIR/Windows-Live-Studio-Camera.apk"
echo "[SUCCESS] Created $ROOT_DIR/Windows-Live-Studio-Camera.apk"
