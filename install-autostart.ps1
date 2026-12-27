# install-autostart.ps1
# Starts the app, with no windows and without opening the browser, every time you
# sign in to Windows. Off until you run this. Undo it with remove-autostart.ps1.
# Run it with:
#   powershell -ExecutionPolicy Bypass -File "<repo folder>\install-autostart.ps1"

$ErrorActionPreference = 'Stop'
$link = Join-Path ([Environment]::GetFolderPath('Startup')) 'Project Manager (start at login).lnk'

$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
$shortcut.TargetPath = "$env:SystemRoot\System32\conhost.exe"
$shortcut.Arguments = "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass " +
    "-File `"$(Join-Path $PSScriptRoot 'start-app.ps1')`" -NoBrowser -Notify"
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.WindowStyle = 7
$shortcut.Save()

Write-Host "The app will now start when you sign in. Shortcut: $link"
