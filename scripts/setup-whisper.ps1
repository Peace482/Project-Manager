# setup-whisper.ps1
# Downloads whisper.cpp (NVIDIA build) and one speech model, once, for the mic
# button. Everything goes into dev_assets\whisper, which Git ignores.
# Each download is checked against its published SHA-256 before it is used.
# Run it with:
#   powershell -ExecutionPolicy Bypass -File "<repo folder>\scripts\setup-whisper.ps1"

$ErrorActionPreference = 'Stop'

$whisper  = Join-Path (Split-Path $PSScriptRoot -Parent) 'dev_assets\whisper'
$binDir   = Join-Path $whisper 'bin'
$modelDir = Join-Path $whisper 'models'
$tempDir  = Join-Path $whisper 'download'

$zipUrl    = 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-win-cuda-12.4.0-x64.zip'
$zipHash   = '34f872ce724ca1ff0a4afca481853e5ee74250f8cb22153e499f953562846039'
$modelName = 'ggml-large-v3-turbo-q5_0.bin'
$modelUrl  = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/$modelName"
$modelHash = '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2'

function Get-Verified([string]$url, [string]$path, [string]$hash) {
    Write-Host "Downloading $url"
    & curl.exe --fail --location --retry 3 --silent --show-error --output $path $url
    if ($LASTEXITCODE -ne 0) { throw "Download failed: $url" }
    $actual = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
    if ($actual -ne $hash) {
        Remove-Item -LiteralPath $path -Force
        throw "Wrong fingerprint for $url (got $actual). The file was deleted."
    }
}

New-Item -ItemType Directory -Force $modelDir, $tempDir | Out-Null

if (Test-Path -LiteralPath $binDir) {
    Write-Host 'whisper.cpp is already there.'
} else {
    $zip = Join-Path $tempDir 'whisper.zip'
    Get-Verified $zipUrl $zip $zipHash
    $unpacked = Join-Path $tempDir 'unpacked'
    if (Test-Path -LiteralPath $unpacked) { Remove-Item -LiteralPath $unpacked -Recurse -Force }
    Expand-Archive -LiteralPath $zip -DestinationPath $unpacked
    $cli = Get-ChildItem -LiteralPath $unpacked -Recurse -Filter 'whisper-cli.exe' | Select-Object -First 1
    if (-not $cli) { throw 'whisper-cli.exe is not in the download.' }
    Move-Item -LiteralPath $cli.DirectoryName -Destination $binDir
}

$model = Join-Path $modelDir $modelName
if (Test-Path -LiteralPath $model) {
    Write-Host 'The speech model is already there.'
} else {
    $part = Join-Path $tempDir $modelName
    Get-Verified $modelUrl $part $modelHash
    Move-Item -LiteralPath $part -Destination $model
}

Remove-Item -LiteralPath $tempDir -Recurse -Force
Write-Host "Ready: $whisper"
