# start-app.ps1
# Starts the Project Manager backend (port 3001) and frontend (port 3000) in
# two minimized windows, waits for both, then opens /pm in the browser.
# Run it with:
#   powershell -ExecutionPolicy Bypass -File "<repo folder>\start-app.ps1"

$ErrorActionPreference = 'Stop'

$root          = $PSScriptRoot
$pidFile       = Join-Path $root '.app-pids.txt'
$frontendUrl   = 'http://localhost:3000/'
$backendHealth = 'http://127.0.0.1:3001/api/health'
$pageUrl       = 'http://localhost:3000/pm'
$waitLimit     = New-TimeSpan -Minutes 10

function Test-Url([string]$url) {
    try {
        Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3 | Out-Null
        return $true
    } catch {
        return $false
    }
}

# Commands run in a hidden-ish PowerShell window. The command is passed encoded,
# so the spaces in the repo path and the quotes inside the commands are safe.
$quotedRoot = $root -replace "'", "''"
$envSetup = "Set-Location -LiteralPath '$quotedRoot'; " +
    "`$env:LIBCLANG_PATH = 'C:\Program Files\LLVM\bin'; " +
    "`$env:BACKEND_PORT = '3001'; " +
    "`$env:PREVIEW_PROXY_PORT = '3002'; " +
    "`$env:VK_ALLOWED_ORIGINS = 'http://localhost:3000'; " +
    "`$env:DISABLE_WORKTREE_CLEANUP = '1'; "
$backendCommand  = $envSetup + 'cargo watch -w crates -x "run --bin server"'
$frontendCommand = $envSetup + 'pnpm --filter @vibe/local-web exec vite --port 3000'

function Start-Hidden([string]$command) {
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($command))
    return Start-Process -FilePath 'powershell.exe' -WindowStyle Minimized -PassThru `
        -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $encoded)
}

if (Test-Url $frontendUrl) {
    Write-Host 'The app is already running on port 3000. Not starting another copy.'
    Start-Process $pageUrl
    exit 0
}

$started = @()

if (Test-Url $backendHealth) {
    Write-Host 'The backend is already running on port 3001. Not starting another copy.'
} else {
    $backend = Start-Hidden $backendCommand
    $started += $backend.Id
    Write-Host "Started backend window (process $($backend.Id))."
}

$frontend = Start-Hidden $frontendCommand
$started += $frontend.Id
Write-Host "Started frontend window (process $($frontend.Id))."

# Record only the windows this run started, so stop-app.ps1 can stop them later.
Set-Content -LiteralPath $pidFile -Value ($started -join "`r`n") -Encoding ASCII

Write-Host 'Waiting for the page and the server (gives up after 10 minutes)...'
$deadline = (Get-Date).Add($waitLimit)
while (-not ((Test-Url $frontendUrl) -and (Test-Url $backendHealth))) {
    if ((Get-Date) -gt $deadline) {
        Write-Host 'Gave up after 10 minutes: the page or the server did not answer.' -ForegroundColor Red
        Write-Host 'Check the minimized windows for errors. Run stop-app.ps1 to stop what was started.' -ForegroundColor Red
        exit 1
    }
    Start-Sleep -Seconds 2
}

Write-Host "The app is up. Opening $pageUrl"
Start-Process $pageUrl
