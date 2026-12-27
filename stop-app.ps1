# stop-app.ps1
# Stops the app's backend and frontend, and nothing else. It finds them by what
# they are running, so an old or wrong .app-pids.txt does not matter. Sends that
# are running carry on by themselves.
# Run it with:
#   powershell -ExecutionPolicy Bypass -File "<repo folder>\stop-app.ps1"
param(
    [int]$BackendPort = 3001,
    [int]$FrontendPort = 3000
)

. (Join-Path $PSScriptRoot 'scripts\app-common.ps1')

Stop-AppPart 'frontend' $BackendPort $FrontendPort
Stop-AppPart 'backend' $BackendPort $FrontendPort
Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
Write-Host 'Done.'
