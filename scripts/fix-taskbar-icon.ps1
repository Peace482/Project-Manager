# Makes the "Project Manager" taskbar icon start the app (with no window) and
# then open it in its Brave app window. Pin the app first; run this once, and
# again if Brave ever puts its own shortcut back.
#   powershell -ExecutionPolicy Bypass -File "<repo folder>\scripts\fix-taskbar-icon.ps1"

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$link = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\Project Manager.lnk'
if (-not (Test-Path -LiteralPath $link)) {
    Write-Host 'No "Project Manager" icon is pinned to the taskbar.'
    exit 1
}

# Opening the file and saving it again keeps what Windows uses to group the
# app's window under this icon.
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
if ("$($shortcut.Arguments)" -notmatch '(?:--app-id=|-BraveAppId )([a-p]{32})') {
    Write-Host 'That icon is not the Brave app (or this script has not seen it before). Nothing changed.'
    exit 1
}
$app = $Matches[1]
$icon = $shortcut.IconLocation
$shortcut.TargetPath = "$env:SystemRoot\System32\conhost.exe"
$shortcut.Arguments = "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass " +
    "-File `"$(Join-Path $root 'start-app.ps1')`" -Notify -BraveAppId $app"
$shortcut.WorkingDirectory = $root
$shortcut.IconLocation = $icon
$shortcut.WindowStyle = 7
$shortcut.Save()
Write-Host 'Done. The taskbar icon now starts the app and opens it.'
