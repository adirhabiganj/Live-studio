@echo off
setlocal
echo Building Windows Live Studio frontend assets...
call npm install --legacy-peer-deps
if errorlevel 1 exit /b 1
call npm run build
if errorlevel 1 exit /b 1

if exist "desktop\dist" rmdir /s /q "desktop\dist"
xcopy /e /i /y "dist" "desktop\dist" >nul

echo Building Windows-Live-Studio-Setup.exe...
pushd desktop
call npm install
if errorlevel 1 popd & exit /b 1
call npm run dist:win
if errorlevel 1 popd & exit /b 1
popd

echo Done! Windows-Live-Studio-Setup.exe is ready in the root directory.
endlocal
