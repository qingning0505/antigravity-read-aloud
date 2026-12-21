<#
.SYNOPSIS
  Install Antigravity Read Aloud Studio v2.3 plugin on Windows.
.PARAMETER DownloadKokoro
  Also download the free offline Kokoro-82M FP32 bilingual (zh/en) neural TTS model (~330 MB, clean audio without INT8 static) into the plugin directory.
#>
param(
  [switch]$DownloadKokoro
)
$ErrorActionPreference = "Stop"

$srcRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$destRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins\read-aloud"

Write-Host "Installing Antigravity Read Aloud Studio v2.3 to: $destRoot" -ForegroundColor Cyan

New-Item -ItemType Directory -Force -Path $destRoot | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "assets") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "scripts") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "skills\read-aloud") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "mcp") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "sidecars\ui-bridge") | Out-Null

$filesToCopy = @(
  "plugin.json",
  "hooks.json",
  "mcp_config.json",
  "README.md",
  "README.zh-CN.md",
  "THIRD_PARTY_NOTICES.md",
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

# Remove dev-only build files from previous installs if present
$staleBuild = Join-Path $destRoot "mcp\build.mjs"
$staleSrc = Join-Path $destRoot "mcp\src"
if (Test-Path $staleBuild) { Remove-Item -LiteralPath $staleBuild -Force }
if (Test-Path $staleSrc) { Remove-Item -LiteralPath $staleSrc -Recurse -Force }

$modelsDir = Join-Path $destRoot "models"
$kokoroDir = Join-Path $modelsDir "kokoro-multi-lang-v1_1"

if ($DownloadKokoro -and (-not (Test-Path (Join-Path $kokoroDir "model.onnx")))) {
  Write-Host "Downloading Kokoro FP32 bilingual neural TTS model (~330 MB) to $modelsDir ..." -ForegroundColor Cyan
  New-Item -ItemType Directory -Force -Path $modelsDir | Out-Null
  $arc = Join-Path $modelsDir "kokoro-multi-lang-v1_1.tar.bz2"
  curl.exe -L --fail -o $arc "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_1.tar.bz2"
  tar -xjf $arc -C $modelsDir
  Remove-Item -LiteralPath $arc -Force
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$destCfg = Join-Path $destRoot "tts_config.json"
if (-not (Test-Path $destCfg)) {
  $cfgObj = Get-Content -LiteralPath (Join-Path $srcRoot "tts_config.json") -Raw -Encoding UTF8 | ConvertFrom-Json
  if (Test-Path (Join-Path $kokoroDir "model.onnx")) {
    $cfgObj.kokoroModelDir = $kokoroDir
  }
  [System.IO.File]::WriteAllText($destCfg, (($cfgObj | ConvertTo-Json -Depth 4) + "`n"), $utf8NoBom)
} else {
  $cfgObj = Get-Content -LiteralPath $destCfg -Raw -Encoding UTF8 | ConvertFrom-Json
  $curKokoro = [string]($cfgObj.kokoroModelDir)
  $fp32Ready = Test-Path (Join-Path $kokoroDir "model.onnx")
  $curHasFp32 = $curKokoro -and (Test-Path (Join-Path $curKokoro "model.onnx"))
  if ($fp32Ready -and (-not $curHasFp32) -and ($DownloadKokoro -or (-not $curKokoro) -or ($curKokoro -match "int8"))) {
    $cfgObj | Add-Member -NotePropertyName kokoroModelDir -NotePropertyValue $kokoroDir -Force
    [System.IO.File]::WriteAllText($destCfg, (($cfgObj | ConvertTo-Json -Depth 4) + "`n"), $utf8NoBom)
    Write-Host "Updated tts_config.json to use FP32 Kokoro model: $kokoroDir" -ForegroundColor Green
  } else {
    Write-Host "Kept existing tts_config.json (set maxChars to 0 for unlimited read length)" -ForegroundColor Yellow
  }
}

if (Get-Command python -ErrorAction SilentlyContinue) {
  $pyPkgs = @("edge-tts")
  if ($DownloadKokoro -or (Test-Path (Join-Path $kokoroDir "model.onnx"))) {
    $pyPkgs += "sherpa-onnx"
  }
  Write-Host "Installing Python TTS packages ($($pyPkgs -join ', '))..." -ForegroundColor Cyan
  python -m pip install --upgrade @pyPkgs --quiet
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

if (Get-Command python -ErrorAction SilentlyContinue) {
  try {
    $scriptsDir = Join-Path $destRoot "scripts"
    python -c "import sys; sys.path.insert(0, sys.argv[1]); import tts_engine; tts_engine.call_daemon('/shutdown', {})" $scriptsDir 2>$null | Out-Null
  } catch {}
}

Write-Host ""
Write-Host "Done! Restart or refresh Antigravity to activate native reply & composer buttons." -ForegroundColor Green
Write-Host "Optional floating desktop GUI: python `"$destRoot\scripts\speak.py`" gui" -ForegroundColor Green
