@echo off
chcp 65001 >nul
setlocal
pushd "%~dp0" || goto nofolder
if exist "runtime\node.exe" (
  set "CLASSNODE=.\runtime\node.exe"
) else (
  where node.exe >nul 2>&1
  if errorlevel 1 goto neednode
  set "CLASSNODE=node.exe"
)
"%CLASSNODE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)"
if errorlevel 1 goto neednode
"%CLASSNODE%" app\server.mjs --open
goto done
:neednode
echo Please install Node.js 20 or later from https://nodejs.org/ or use the Windows x64 classroom package.
:done
popd
pause
exit /b
:nofolder
echo Please extract the entire game folder before starting the classroom.
pause
