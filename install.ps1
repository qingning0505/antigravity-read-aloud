<#
.SYNOPSIS
  Install Antigravity Read Aloud Studio v2.0 plugin on Windows.
.PARAMETER DownloadKokoro
  Also download the free offline Kokoro-82M INT8 bilingual (zh/en) neural TTS model (~140 MB) to .\models\.
#>
param(
  [switch]$DownloadKokoro
)
$ErrorActionPreference = "Stop"

$srcRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$destRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins\read-aloud"

Write-Host "Installing Antigravity Read Aloud Studio v2.0 to: $destRoot" -ForegroundColor Cyan

New-Item -ItemType Directory -Force -Path $destRoot | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "assets") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "scripts") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "skills\read-aloud") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "mcp\src") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "sidecars\ui-bridge") | Out-Null

$filesToCopy = @(
  "plugin.json",
  "hooks.json",
  "mcp_config.json",
  "README.md",
  "LICENSE",
  "assets\logo.svg",
  "scripts\tts_engine.py",
  "scripts\tts_daemon.py",
  "scripts\speak.py",
  "scripts\hook_stop.py",
  "scripts\hook_pre_invocation.py",
  "scripts\gui.py",
  "skills\read-aloud\SKILL.md",
  "mcp\package.json",
  "mcp\server.mjs",
  "mcp\build.mjs",
  "mcp\src\studio.js",
  "mcp\app.html",
  "sidecars\ui-bridge\sidecar.json",
  "sidecars\ui-bridge\main.mjs",
  "sidecars\ui-bridge\ui-inject.js"
)

foreach ($rel in $filesToCopy) {
  $src = Join-Path $srcRoot $rel
  $dst = Join-Path $destRoot $rel
  if (Test-Path $src) {
    Copy-Item -LiteralPath $src -Destination $dst -Force
  }
}

$modelsDir = Join-Path $srcRoot "models"
$kokoroDir = Join-Path $modelsDir "kokoro-int8-multi-lang-v1_1"

if ($DownloadKokoro -and (-not (Test-Path (Join-Path $kokoroDir "model.int8.onnx")))) {
  Write-Host "Downloading Kokoro INT8 bilingual neural TTS model (~140 MB) to $modelsDir ..." -ForegroundColor Cyan
  New-Item -ItemType Directory -Force -Path $modelsDir | Out-Null
  $arc = Join-Path $modelsDir "kokoro-int8-multi-lang-v1_1.tar.bz2"
  curl.exe -L --fail -o $arc "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-multi-lang-v1_1.tar.bz2"
  tar -xjf $arc -C $modelsDir
  Remove-Item -LiteralPath $arc -Force
}

$destCfg = Join-Path $destRoot "tts_config.json"
if (-not (Test-Path $destCfg)) {
  $cfgObj = Get-Content -LiteralPath (Join-Path $srcRoot "tts_config.json") -Raw -Encoding UTF8 | ConvertFrom-Json
  if (Test-Path (Join-Path $kokoroDir "model.int8.onnx")) {
    $cfgObj.kokoroModelDir = $kokoroDir
  }
  ($cfgObj | ConvertTo-Json -Depth 4) | Set-Content -LiteralPath $destCfg -Encoding UTF8
} else {
  Write-Host "Kept existing tts_config.json" -ForegroundColor Yellow
}

if (Get-Command python -ErrorAction SilentlyContinue) {
  Write-Host "Installing optional Python packages (edge-tts, sherpa-onnx)..." -ForegroundColor Cyan
  python -m pip install --upgrade edge-tts sherpa-onnx --quiet
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Warning: optional package install skipped; Windows OneCore, Google TTS, and SAPI work out-of-the-box." -ForegroundColor Yellow
  }
}

if (Get-Command npm -ErrorAction SilentlyContinue) {
  Write-Host "Installing MCP App runtime dependencies..." -ForegroundColor Cyan
  Push-Location (Join-Path $destRoot "mcp")
  try {
    npm install --omit=dev --no-audit --no-fund
  } finally {
    Pop-Location
  }
}

Write-Host ""
Write-Host "Done! Restart or refresh Antigravity to activate native reply & composer buttons." -ForegroundColor Green
Write-Host "Optional floating desktop GUI: python `"$destRoot\scripts\speak.py`" gui" -ForegroundColor Green
