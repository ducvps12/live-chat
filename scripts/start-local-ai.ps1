$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$ollama = 'C:\Users\Admin\AppData\Local\Programs\Ollama\ollama.exe'
$node = 'C:\Program Files\nodejs\node.exe'
$logDir = Join-Path $repo 'logs'

New-Item -ItemType Directory -Path $logDir -Force | Out-Null

if (-not $env:OLLAMA_TUNNEL_TOKEN) {
    throw 'OLLAMA_TUNNEL_TOKEN machine environment variable is missing'
}

$env:OLLAMA_HOST = '127.0.0.1:11435'
$env:OLLAMA_MODELS = 'C:\Users\Admin\.ollama\models'
$env:OLLAMA_KEEP_ALIVE = '30m'

Get-Process ollama -ErrorAction SilentlyContinue | Stop-Process -Force
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like '*ollama-tunnel-proxy.mjs*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

Start-Process -FilePath $ollama -ArgumentList 'serve' -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir 'ollama.out.log') `
    -RedirectStandardError (Join-Path $logDir 'ollama.err.log')

Start-Sleep -Seconds 4

Start-Process -FilePath $node -ArgumentList (Join-Path $PSScriptRoot 'ollama-tunnel-proxy.mjs') -WindowStyle Hidden `
    -WorkingDirectory $repo `
    -RedirectStandardOutput (Join-Path $logDir 'ollama-proxy.out.log') `
    -RedirectStandardError (Join-Path $logDir 'ollama-proxy.err.log')

