# Runs one part of the app, writing its output to logs\<part>.log. It is started
# hidden by the start and restart scripts; there is no need to run it yourself.
param(
    [Parameter(Mandatory)][ValidateSet('backend', 'frontend')][string]$Part,
    [int]$BackendPort = 3001,
    [int]$FrontendPort = 3000
)

$root = (Split-Path -Parent $PSScriptRoot).TrimEnd('\')
Set-Location -LiteralPath $root
$logs = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null
$log = Join-Path $logs "$Part.log"
# The last run's log is kept, so a problem can still be read after a restart.
if (Test-Path -LiteralPath $log) {
    Move-Item -LiteralPath $log -Destination (Join-Path $logs "$Part.previous.log") -Force -ErrorAction SilentlyContinue
}

$env:LIBCLANG_PATH = 'C:\Program Files\LLVM\bin'
$env:BACKEND_PORT = "$BackendPort"
$env:FRONTEND_PORT = "$FrontendPort"
$env:PREVIEW_PROXY_PORT = "$($BackendPort + 1)"
$env:VK_ALLOWED_ORIGINS = "http://localhost:$FrontendPort"
$env:DISABLE_WORKTREE_CLEANUP = '1'
# Plain text in the log files, without colour codes.
$env:NO_COLOR = '1'
$env:CARGO_TERM_COLOR = 'never'

# cmd does the writing: Windows PowerShell mangles what programs send to stderr.
$command = if ($Part -eq 'backend') {
    'cargo watch -w crates -x "run --bin server"'
} else {
    "pnpm --filter @vibe/local-web exec vite --port $FrontendPort --strictPort"
}
& cmd.exe /d /s /c "$command > `"$log`" 2>&1"
