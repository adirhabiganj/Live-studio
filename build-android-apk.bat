@echo off
setlocal
echo Building Mobile Camera UI assets...
call npm install --legacy-peer-deps
if errorlevel 1 exit /b 1
call npm run build
if errorlevel 1 exit /b 1

if exist "android-app\app\src\main\assets\studio" rmdir /s /q "android-app\app\src\main\assets\studio"
mkdir "android-app\app\src\main\assets\studio"
xcopy /e /i /y "dist" "android-app\app\src\main\assets\studio" >nul

echo Building Windows-Live-Studio-Camera.apk...
pushd android-app
call gradle assembleDebug --no-daemon --stacktrace
if errorlevel 1 popd & exit /b 1
copy /y "app\build\outputs\apk\debug\app-debug.apk" "..\Windows-Live-Studio-Camera.apk" >nul
popd

echo Done! Windows-Live-Studio-Camera.apk is ready in the root directory.
endlocal
