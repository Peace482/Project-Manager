# stop-app.ps1
# Stops only the backend and frontend windows that start-app.ps1 started.
# It reads their process ids from .app-pids.txt in the repo folder.
# Run it with:
#   powershell -ExecutionPolicy Bypass -File "<repo folder>\stop-app.ps1"

$pidFile = Join-Path $PSScriptRoot '.app-pids.txt'

if (-not (Test-Path -LiteralPath $pidFile)) {
    Write-Host 'Nothing to stop: start-app.ps1 has not recorded any windows.'
    exit 0
}

$ids = Get-Content -LiteralPath $pidFile |
    Where-Object { $_ -match '^\d+$' } |
    ForEach-Object { [int]$_ }

foreach ($id in $ids) {
    if (Get-Process -Id $id -ErrorAction SilentlyContinue) {
        # /T also stops the servers that the window started (cargo, vite, server.exe)
        & taskkill.exe /PID $id /T /F | Out-Null
        Write-Host "Stopped process $id and what it started."
    } else {
        Write-Host "Process $id is already gone."
    }
}

Remove-Item -LiteralPath $pidFile -Force
Write-Host 'Done.'
