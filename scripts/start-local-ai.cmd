@echo off
setlocal
set "OLLAMA_HOST=127.0.0.1:11435"
set "OLLAMA_MODELS=C:\Users\Admin\.ollama\models"
set "OLLAMA_KEEP_ALIVE=30m"

if "%OLLAMA_TUNNEL_TOKEN%"=="" exit /b 2

if not exist "C:\Users\Admin\Desktop\live-chat\live-chat\logs" mkdir "C:\Users\Admin\Desktop\live-chat\live-chat\logs"

taskkill /F /IM ollama.exe >nul 2>&1
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "Get-CimInstance Win32_Process -Filter 'Name=''node.exe''' | Where-Object { $_.CommandLine -like '*ollama-tunnel-proxy.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1

start "NemarkChat Ollama" /min "C:\Users\Admin\AppData\Local\Programs\Ollama\ollama.exe" serve
ping 127.0.0.1 -n 5 >nul
start "NemarkChat AI Proxy" /min "C:\Program Files\nodejs\node.exe" "C:\Users\Admin\Desktop\live-chat\live-chat\scripts\ollama-tunnel-proxy.mjs"

endlocal
