# start-app.ps1
# Starts the Project Manager backend and frontend with no windows, waits until
# both really answer, then opens the app once. If it is already running it is
# only opened. Output goes to the logs folder.
# Run it with:
#   powershell -ExecutionPolicy Bypass -File "<repo folder>\start-app.ps1"
param(
    [int]$BackendPort = 3001,
    [int]$FrontendPort = 3000,
    [int]$TimeoutMinutes = 20,
    # Start without opening the browser (used at login).
    [switch]$NoBrowser,
    # Show messages in a box, for when there is no window (the shortcut).
    [switch]$Notify,
    # Open in this installed Brave app's window instead of a browser tab.
    [string]$BraveAppId
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'scripts\app-common.ps1')
$page = "http://localhost:$FrontendPort/pm"

function Stop-WithMessage([string]$text) {
    Write-Host $text -ForegroundColor Red
    New-Item -ItemType Directory -Force $LogDir | Out-Null
    Add-Content -LiteralPath (Join-Path $LogDir 'start.log') -Value "$(Get-Date -Format s)  $text"
    if ($Notify) { Show-Note $text }
    exit 1
}

function Open-App {
    if ($NoBrowser) { return }
    $brave = Join-Path $env:ProgramFiles 'BraveSoftware\Brave-Browser\Application\chrome_proxy.exe'
    if ($BraveAppId -and (Test-Path -LiteralPath $brave)) {
        Start-Process -FilePath $brave -ArgumentList '--profile-directory=Default', "--app-id=$BraveAppId"
    } else {
        Start-Process $page
    }
}

# Only one start at a time, so two clicks never start or open it twice.
$name = 'Local\ProjectManagerStart-' + ("$AppRoot|$BackendPort|$FrontendPort".ToLower() -replace '[\\:|]', '_')
$mutex = New-Object Threading.Mutex($false, $name)
try { $mine = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $mine = $true }
if (-not $mine) {
    Write-Host 'The app is already starting. It will open by itself.'
    if ($Notify) { Show-Note 'The app is already starting. It will open by itself.' 5 }
    exit 0
}

try {
    $need = @()
    foreach ($part in 'backend', 'frontend') {
        $port = if ($part -eq 'backend') { $BackendPort } else { $FrontendPort }
        $answers = if ($part -eq 'backend') { Test-Backend $port } else { Test-Frontend $port }
        $window = Get-Launcher $part $BackendPort $FrontendPort
        $owner = Get-PortOwner $port
        # Something answering is only the app if it is ours.
        if ($owner -and -not $window -and -not (Get-Leftover $part $port)) {
            Stop-WithMessage "Port $port is used by another program ($($owner.Name)), so the app was not started."
        }
        if ($answers) { continue }
        # Its window is there but it is not ready yet (still building): wait.
        if ($window) { continue }
        # Ours, but not answering and with no window: clear it away first.
        if ($owner) { Stop-AppPart $part $BackendPort $FrontendPort }
        $need += $part
    }

    if (-not $need -and (Test-Backend $BackendPort) -and (Test-Frontend $FrontendPort)) {
        Write-Host "The app is already running. Opening $page"
        Open-App
        exit 0
    }

    foreach ($part in $need) {
        Start-AppPart $part $BackendPort $FrontendPort
        Write-Host "Started the $part. Output: $LogDir\$part.log"
    }
    Start-Sleep -Seconds 3
    Save-PidFile $BackendPort $FrontendPort
    # At sign-in (-NoBrowser) only a failure is worth a box.
    if ($Notify -and $need -and -not $NoBrowser) {
        Show-Note 'Starting. The app opens by itself when it is ready, which can take a few minutes.' 5
    }

    Write-Host "Waiting for the server and the page (gives up after $TimeoutMinutes minutes)..."
    $deadline = (Get-Date).AddMinutes($TimeoutMinutes)
    while ($true) {
        $backend = Test-Backend $BackendPort
        $frontend = Test-Frontend $FrontendPort
        if ($backend -and $frontend) { break }
        $gone = @(
            if (-not $backend -and -not (Get-Launcher 'backend' $BackendPort $FrontendPort)) { 'backend' }
            if (-not $frontend -and -not (Get-Launcher 'frontend' $BackendPort $FrontendPort)) { 'frontend' }
        )
        if ($gone) {
            Stop-WithMessage "The $($gone -join ' and ') stopped while starting. Look at the log files in $LogDir ($($gone[0]).log)."
        }
        if ((Get-Date) -gt $deadline) {
            $late = if (-not $backend) { 'server' } else { 'page' }
            Stop-WithMessage "Gave up after $TimeoutMinutes minutes: the $late did not answer. Look at backend.log and frontend.log in $LogDir. It may still be building; run start-app.ps1 again to keep waiting."
        }
        Start-Sleep -Seconds 2
    }

    Write-Host "The app is up: $page"
    Open-App
} finally {
    $mutex.ReleaseMutex()
}
