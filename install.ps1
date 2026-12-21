<#
.SYNOPSIS
  Install Antigravity Read Aloud Studio plugin on Windows.
#>
$ErrorActionPreference = "Stop"

$srcRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$destRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins\read-aloud"

Write-Host "Installing Antigravity Read Aloud Studio to: $destRoot" -ForegroundColor Cyan

New-Item -ItemType Directory -Force -Path $destRoot | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "assets") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "scripts") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "skills\read-aloud") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $destRoot "mcp\src") | Out-Null

# Copy plugin files (preserve existing tts_config.json if user already configured keys/voices)
$filesToCopy = @(
  "plugin.json",
  "hooks.json",
  "mcp_config.json",
  "README.md",
  "LICENSE",
  "assets\logo.svg",
  "scripts\tts_engine.py",
  "scripts\speak.py",
  "scripts\hook_stop.py",
  "scripts\hook_pre_invocation.py",
  "scripts\gui.py",
  "skills\read-aloud\SKILL.md",
  "mcp\package.json",
  "mcp\server.mjs",
  "mcp\build.mjs",
  "mcp\src\studio.js",
  "mcp\app.html"
)

foreach ($rel in $filesToCopy) {
  $src = Join-Path $srcRoot $rel
  $dst = Join-Path $destRoot $rel
  if (Test-Path $src) {
    Copy-Item -LiteralPath $src -Destination $dst -Force
  }
}

$destCfg = Join-Path $destRoot "tts_config.json"
if (-not (Test-Path $destCfg)) {
  Copy-Item -LiteralPath (Join-Path $srcRoot "tts_config.json") -Destination $destCfg -Force
} else {
  Write-Host "Kept existing tts_config.json" -ForegroundColor Yellow
}

# Optional: Install Microsoft Edge Neural TTS package
if (Get-Command python -ErrorAction SilentlyContinue) {
  Write-Host "Installing edge-tts Python package (optional, for Microsoft Edge Neural voices)..." -ForegroundColor Cyan
  python -m pip install --upgrade edge-tts --quiet
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Warning: edge-tts install skipped; Google TTS and Windows SAPI still work out-of-the-box." -ForegroundColor Yellow
  }
}

# Install MCP server runtime dependency (@modelcontextprotocol/sdk)
if (Get-Command npm -ErrorAction SilentlyContinue) {
  Write-Host "Installing MCP App dependencies..." -ForegroundColor Cyan
  Push-Location (Join-Path $destRoot "mcp")
  try {
    npm install --omit=dev --no-audit --no-fund
  } finally {
    Pop-Location
  }
} else {
  Write-Host "Warning: npm not found. Install Node.js 18+ to enable the native Antigravity Side Pane GUI." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Done! Open Antigravity -> Side Pane '+' -> Read Aloud, or run:" -ForegroundColor Green
Write-Host "  python `"$destRoot\scripts\speak.py`" gui" -ForegroundColor Green
