@echo off
echo ================================================================
echo  Windows Live Studio Camera - Build Real Android APK (.apk)
echo ================================================================
echo.

where gradle >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Gradle / Android SDK is required.
  echo Install Android Studio OR run GitHub Actions workflow (.github/workflows/build-installers.yml).
  pause
  exit /b 1
)

cd /d "%~dp0android-app"
echo [1/2] Compiling Android Debug APK...
call gradle assembleDebug
if errorlevel 1 (
  echo [ERROR] Android APK build failed.
  pause
  exit /b 1
)

echo [2/2] Copying Windows-Live-Studio-Camera.apk to project Root Directory...
copy /Y "app\build\outputs\apk\debug\app-debug.apk" "%~dp0Windows-Live-Studio-Camera.apk"
if errorlevel 1 (
  echo [ERROR] Failed to copy APK to Root Directory.
  pause
  exit /b 1
)

echo.
echo [SUCCESS] Windows-Live-Studio-Camera.apk has been created in the Root Directory!
pause
