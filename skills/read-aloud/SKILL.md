---
name: read-aloud
description: >-
  Control the Read Aloud Studio plugin (Edge Neural, persistent Windows OneCore,
  Kokoro local neural TTS, official Gemini Studio TTS, zero-key Google voice,
  and Windows SAPI): open the native Antigravity Side Pane GUI or floating
  desktop window, toggle auto-read, switch engines/voices, adjust speed and
  pitch, or speak text/files/clipboard aloud. Use when the user says "朗读",
  "读一下", "念出来", "停止朗读", "静音", "关闭自动朗读", "打开朗读面板",
  "打开悬浮窗", "切换 Edge", "切换 OneCore", "切换 Kokoro", "换音色",
  "调语速", "调音高", or asks to configure TTS.
---

# Read Aloud Studio Skill

Plugin root: `%USERPROFILE%\.gemini\config\plugins\read-aloud` (`~/.gemini/config/plugins/read-aloud`).

## Native UI Entrypoints

1. **In-App Reply & Composer Buttons (Sidecar UI Bridge)**:
   Automatically adds an inline Material Symbol `volume_up` button right beside every reply's Copy button, plus `volume_up` / `tune` quick studio controls in the composer toolbar row underneath the input box.
2. **Antigravity Side Pane / Sidebar MCP App**:
   Call MCP tool `open_read_aloud_studio` (server `read-aloud_read-aloud-studio`) or open **Read Aloud** from the side pane `+` menu / left sidebar.
3. **Standalone Floating Desktop Window**:
   ```powershell
   python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" gui
   ```

## Quick CLI Commands

- **Status / Active engine / Warm daemon**:
  ```powershell
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" status
  ```
- **Stop playback immediately**:
  ```powershell
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" stop
  ```
- **Speak text / file / clipboard / latest reply**:
  ```powershell
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" speak "要朗读的内容"
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" file "C:\path\to\file.md"
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" clipboard
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" reply
  ```
- **Switch engine (`auto` / `edge` / `onecore` / `kokoro` / `gemini` / `google` / `sapi`), voice, speed (`0.5`–`2.0`), pitch (`-50`–`+50` Hz), max-chars (`0` = unlimited)**:
  ```powershell
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" config --engine edge --edge-voice zh-CN-XiaoxiaoNeural --speed 1.1 --pitch 0
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" config --engine onecore --onecore-voice "Microsoft Yaoyao" --speed 1.1 --pitch 5
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" config --engine kokoro --kokoro-voice 45 --speed 1.05
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" config --max-chars 0
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" config --auto-read off
  ```

## Guidelines

- Never echo raw API keys back in chat replies.
- Note that `gemini` TTS consumes the user's own Google AI Studio API Key quota (cloud-generated, pay-as-you-go on paid tier); `auto` never auto-selects `gemini`.
- Direct plugin management links to `[Read Aloud Studio](customization://read-aloud)`.
