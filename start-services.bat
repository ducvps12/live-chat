@echo off
title NemarkChat Service Starter
echo ===================================================
echo Starting NemarkChat Services...
echo ===================================================

:: 1. Start XAMPP MySQL Database
echo [1/4] Starting MySQL Database...
tasklist | findstr mysqld.exe >nul
if %errorlevel% neq 0 (
    cd /d c:\xampp
    :: Start mysql_start.bat minimized
    start /min "" mysql_start.bat
    echo MySQL Database start triggered.
    ping 127.0.0.1 -n 4 >nul
) else (
    echo MySQL Database is already running.
)

:: 2. Start Ollama Server
echo [2/4] Starting Ollama AI Service...
tasklist | findstr ollama.exe >nul
if %errorlevel% neq 0 (
    start "" "C:\Users\Admin\AppData\Local\Programs\Ollama\ollama.exe" serve
    echo Ollama AI Service start triggered.
    ping 127.0.0.1 -n 4 >nul
) else (
    echo Ollama AI Service is already running.
)

:: 3. Start Nginx
echo [3/4] Starting Nginx...
cd /d C:\nginx
tasklist | findstr nginx.exe >nul
if %errorlevel% neq 0 (
    start nginx.exe
    echo Nginx started.
) else (
    echo Nginx is already running.
)

:: 4. Start Node.js Production App
echo [4/4] Starting NemarkChat Node App...
cd /d C:\Users\Administrator\Desktop\live-chat\live-chat
:: Check the actual listening port. Window titles can survive after Node exits
:: and previously caused an old process to keep serving a newly replaced build.
netstat -ano | findstr /r /c:":4001 .*LISTENING" >nul
if %errorlevel% neq 0 (
    start /min "NemarkChat App" cmd /c "node node_modules\tsx\dist\cli.mjs src\bootstrap\production.ts"
    echo NemarkChat Node App triggered.
) else (
    echo NemarkChat Node App is already listening on port 4001.
)

echo ===================================================
echo All services triggered successfully!
echo ===================================================
ping 127.0.0.1 -n 6 >nul
