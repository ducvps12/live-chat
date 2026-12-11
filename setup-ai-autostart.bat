@echo off
title Auto-Start NemarkChat AI Gateway
echo ===================================================
echo   NemarkChat Local AI Gateway Auto-Start Helper
echo ===================================================

:: 1. Ensure Ollama is running
tasklist | findstr /i "ollama.exe" >nul
if %errorlevel% neq 0 (
    echo [1/2] Starting Ollama AI Service...
    start "" "C:\Users\Admin\AppData\Local\Programs\Ollama\ollama.exe" serve
    ping 127.0.0.1 -n 3 >nul
) else (
    echo [1/2] Ollama AI Service is already running.
)

:: 2. Check if Named Tunnel Token is passed
if "%~1"=="" (
    echo [2/2] Running temporary Cloudflare Tunnel...
    cd /d "%~dp0"
    cloudflared.exe tunnel --url http://127.0.0.1:11434 --http-host-header 127.0.0.1 --protocol http2
) else (
    echo [2/2] Installing Cloudflare Named Tunnel Windows Service...
    cd /d "%~dp0"
    cloudflared.exe service install %~1
    echo Service installed successfully!
)

pause
