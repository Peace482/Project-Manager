# restart-server.ps1
# Stops only the backend and starts it again, hidden. The page stays up.
# Run it with:
#   powershell -ExecutionPolicy Bypass -File "<repo folder>\restart-server.ps1"
param(
    [int]$BackendPort = 3001,
    [int]$FrontendPort = 3000,
    [int]$TimeoutMinutes = 20
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'scripts\app-common.ps1')

Stop-AppPart 'backend' $BackendPort $FrontendPort
Start-AppPart 'backend' $BackendPort $FrontendPort
Write-Host "Started the backend. Output: $LogDir\backend.log"
Start-Sleep -Seconds 3
Save-PidFile $BackendPort $FrontendPort

$deadline = (Get-Date).AddMinutes($TimeoutMinutes)
while (-not (Test-Backend $BackendPort)) {
    if (-not (Get-Launcher 'backend' $BackendPort $FrontendPort)) {
        Write-Host "The backend stopped while starting. Look at $LogDir\backend.log." -ForegroundColor Red
        exit 1
    }
    if ((Get-Date) -gt $deadline) {
        Write-Host "Gave up after $TimeoutMinutes minutes. Look at $LogDir\backend.log." -ForegroundColor Red
        exit 1
    }
    Start-Sleep -Seconds 2
}
Write-Host 'The server is back.'
