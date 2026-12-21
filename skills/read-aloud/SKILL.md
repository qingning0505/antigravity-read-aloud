---
name: read-aloud
description: >-
  Control the Read Aloud Studio plugin (Edge Neural, persistent Windows OneCore,
  Kokoro local neural TTS, official Gemini Studio TTS, zero-key Google voice,
  and Windows SAPI): open the native Antigravity Side Pane GUI or floating
  desktop window, toggle auto-read, switch engines/voices/language, adjust speed
  and pitch, or speak text/files/clipboard aloud. Use when the user says "朗读",
  "读一下", "念出来", "停止朗读", "静音", "关闭自动朗读", "打开朗读面板",
  "打开悬浮窗", "切换 Edge", "切换 OneCore", "切换 Kokoro", "换音色",
  "调语速", "调音高", or asks to configure TTS.
---

# Read Aloud Studio Skill

Plugin root: `%USERPROFILE%\.gemini\config\plugins\read-aloud` (`~/.gemini/config/plugins/read-aloud`).

## Native UI Entrypoints

1. **In-App Reply Button & Unified Composer Pill (Sidecar UI Bridge)**:
   - Circular inline Material Symbol `volume_up` button beside every reply's Copy button.
   - Unified `[volume_up ▾]` pill next to the composer model selector (opens quick settings when idle; adds one-click Stop when playing).
2. **Antigravity Side Pane / Sidebar MCP App**:
   Call MCP tool `open_read_aloud_studio` (server `read-aloud_read-aloud-studio`) or open **Read Aloud** from the side pane `+` menu / left sidebar.
3. **Standalone Floating Desktop Window**:
   ```powershell
   python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" gui
   ```

## Quick CLI Commands

```powershell
$cli = "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py"

python $cli status
python $cli stop
python $cli speak "Text to read aloud"
python $cli file "C:\path\to\file.md"
python $cli clipboard
python $cli reply

# Engine / voice / speed / pitch / max-chars (0 = unlimited) / UI language (auto | zh-CN | en)
python $cli config --engine edge --edge-voice zh-CN-XiaoxiaoNeural --speed 1.1 --pitch 0
python $cli config --engine onecore --onecore-voice "Microsoft Yaoyao" --speed 1.1
python $cli config --max-chars 0 --language auto
python $cli config --auto-read off
```

## Guidelines

- Never echo raw API keys back in chat replies.
- `gemini` TTS consumes the user's own Google AI Studio API key quota (cloud-generated); `auto` never auto-selects `gemini`.
- Direct plugin management links to `[Read Aloud Studio](customization://read-aloud)`.
