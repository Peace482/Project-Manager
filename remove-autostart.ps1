# remove-autostart.ps1
# Stops the app starting by itself at sign-in. It does not stop a running app.
# Run it with:
#   powershell -ExecutionPolicy Bypass -File "<repo folder>\remove-autostart.ps1"

$link = Join-Path ([Environment]::GetFolderPath('Startup')) 'Project Manager (start at login).lnk'
if (Test-Path -LiteralPath $link) {
    Remove-Item -LiteralPath $link -Force
    Write-Host 'The app will no longer start when you sign in.'
} else {
    Write-Host 'It was not set to start at sign-in.'
}
