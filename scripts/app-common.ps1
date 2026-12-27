# Shared by start-app.ps1, stop-app.ps1, restart-server.ps1 and the autostart
# scripts. A process counts as part of the app only when its own command line or
# program path shows it belongs to this folder. A saved process id is never
# trusted on its own: after a reboot it can belong to something else.

$AppRoot  = (Split-Path -Parent $PSScriptRoot).TrimEnd('\')
$LogDir   = Join-Path $AppRoot 'logs'
$PidFile  = Join-Path $AppRoot '.app-pids.txt'
$Launcher = Join-Path $AppRoot 'scripts\run-app-part.ps1'

function Test-Contains([string]$text, [string]$part) {
    return $text -and $text.IndexOf($part, [StringComparison]::OrdinalIgnoreCase) -ge 0
}

# The command line, with an -EncodedCommand (how the old start script ran) read.
function Get-CommandText($process) {
    $line = [string]$process.CommandLine
    if ($line -match '-EncodedCommand\s+([A-Za-z0-9+/=]+)') {
        try {
            return [Text.Encoding]::Unicode.GetString([Convert]::FromBase64String($Matches[1]))
        } catch { }
    }
    return $line
}

# The hidden (or old, minimized) window that runs one part: backend or frontend.
function Get-Launcher([string]$part, [int]$backendPort, [int]$frontendPort) {
    $oldRoot = "Set-Location -LiteralPath '$($AppRoot -replace "'", "''")';"
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object {
        $text = Get-CommandText $_
        # Windows drops the quotes round a path without spaces.
        $new = $text -match ([regex]::Escape($Launcher) +
            "`"?\s+-Part $part -BackendPort $backendPort -FrontendPort $frontendPort\b")
        $old = (Test-Contains $text $oldRoot) -and
            (Test-Contains $text "`$env:BACKEND_PORT = '$backendPort'") -and
            $(if ($part -eq 'backend') { Test-Contains $text 'cargo watch' }
              else { Test-Contains $text "vite --port $frontendPort" })
        $new -or $old
    }
}

function Get-PortOwner([int]$port) {
    $connection = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if ($connection) {
        Get-CimInstance Win32_Process -Filter "ProcessId=$($connection.OwningProcess)"
    }
}

# A server or page server left listening after its window has gone.
function Get-Leftover([string]$part, [int]$port) {
    $owner = Get-PortOwner $port
    if (-not $owner) { return }
    if ($part -eq 'backend') {
        if ($owner.ExecutablePath -and
            $owner.ExecutablePath.StartsWith("$AppRoot\target\", [StringComparison]::OrdinalIgnoreCase)) {
            $owner
        }
    } elseif (Test-Contains $owner.CommandLine "$AppRoot\packages\local-web\") {
        $owner
    }
}

# The cargo processes above a left-over server, so the watcher does not start it
# again. Only cargo is climbed, and only to processes older than their child.
function Get-CargoParents($process) {
    $child = $process
    while ($child) {
        $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($child.ParentProcessId)"
        if (-not $parent -or $parent.CreationDate -gt $child.CreationDate -or
            $parent.Name -notin 'cargo.exe', 'cargo-watch.exe') { break }
        $parent
        $child = $parent
    }
}

function Stop-AppPart([string]$part, [int]$backendPort, [int]$frontendPort) {
    $port = if ($part -eq 'backend') { $backendPort } else { $frontendPort }
    $found = @(Get-Launcher $part $backendPort $frontendPort)
    foreach ($process in $found) {
        & taskkill.exe /PID $process.ProcessId /T /F 2>$null | Out-Null
        Write-Host "Stopped the $part (process $($process.ProcessId) and what it started)."
    }
    Start-Sleep -Milliseconds 500
    $left = Get-Leftover $part $port
    if ($left) {
        $tree = @($left)
        if ($part -eq 'backend') { $tree += @(Get-CargoParents $left) }
        [array]::Reverse($tree)
        foreach ($process in $tree) {
            & taskkill.exe /PID $process.ProcessId /T /F 2>$null | Out-Null
        }
        Write-Host "Stopped a left-over $part on port $port."
    }
    if (-not $found -and -not $left) { Write-Host "The $part was not running." }
}

# Starts one part with no window at all, its output going to logs\<part>.log.
function Start-AppPart([string]$part, [int]$backendPort, [int]$frontendPort) {
    New-Item -ItemType Directory -Force $LogDir | Out-Null
    $arguments = "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass " +
        "-File `"$Launcher`" -Part $part -BackendPort $backendPort -FrontendPort $frontendPort"
    # conhost --headless gives the program a console that is never shown.
    Start-Process -FilePath "$env:SystemRoot\System32\conhost.exe" -ArgumentList $arguments `
        -WorkingDirectory $AppRoot -WindowStyle Hidden
}

# A note of what is running, for people. Nothing relies on it.
function Save-PidFile([int]$backendPort, [int]$frontendPort) {
    $lines = foreach ($part in 'backend', 'frontend') {
        foreach ($process in @(Get-Launcher $part $backendPort $frontendPort)) {
            "$($process.ProcessId)"
        }
    }
    if ($lines) { Set-Content -LiteralPath $PidFile -Value $lines -Encoding ASCII }
    else { Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue }
}

function Test-Backend([int]$port) {
    try {
        $reply = Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/health" -UseBasicParsing -TimeoutSec 3
        return $reply.Content -match '"success"\s*:\s*true'
    } catch { return $false }
}

function Test-Frontend([int]$port) {
    try {
        Invoke-WebRequest -Uri "http://localhost:$port/" -UseBasicParsing -TimeoutSec 5 | Out-Null
        return $true
    } catch { return $false }
}

# A message box, for when there is no window to print in.
function Show-Note([string]$text, [int]$seconds = 0) {
    (New-Object -ComObject WScript.Shell).Popup($text, $seconds, 'Project Manager', 64) | Out-Null
}
