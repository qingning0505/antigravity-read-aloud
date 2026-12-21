---
name: read-aloud
description: >-
  Control the Read Aloud Studio plugin (Microsoft Edge Neural TTS, official
  Gemini Studio TTS, zero-key Google voice, and offline Windows SAPI): open the
  native Antigravity Side Pane GUI or floating desktop window, speak replies or
  files or clipboard aloud, stop playback immediately, toggle auto-read, switch
  engines/voices, and adjust speed and pitch. Use when the user says "朗读",
  "读一下", "念出来", "停止朗读", "静音", "关闭自动朗读", "打开朗读面板",
  "打开悬浮窗", "切换 Edge 语音", "切换 Gemini 语音", "换音色", "调语速",
  "调音高", or asks to configure TTS.
---

# Read Aloud Studio Skill

Plugin root: `%USERPROFILE%\.gemini\config\plugins\read-aloud` (`~/.gemini/config/plugins/read-aloud`).

## Native GUI Options

1. **Antigravity Side Pane / Sidebar MCP App**:
   Call the MCP tool `open_read_aloud_studio` (from server `read-aloud_read-aloud-studio`) to open the native **Read Aloud** panel in Antigravity's side pane. Users can also open it anytime from the side pane `+` menu or left sidebar.
2. **Standalone Floating Desktop Window**:
   ```powershell
   python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" gui
   ```

## Quick CLI Commands

- **Status / Active engine**:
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
- **Configure engine, voice, speed (`0.5`–`2.0`), pitch (`-50`–`+50` Hz), or toggles**:
  ```powershell
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" config --engine edge --edge-voice zh-CN-XiaoxiaoNeural --speed 1.15 --pitch 5
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" config --engine sapi --speed 1.1 --pitch -5
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" config --engine gemini --gemini-api-key "<KEY>" --gemini-voice Kore
  python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" config --auto-read off
  ```

## Guidelines

- Never echo raw API keys back in chat replies.
- When the user asks to stop reading, run `speak.py stop` immediately and reply briefly (auto-read pauses for 8 seconds after manual actions).
- Direct plugin enable/disable links to `[Read Aloud Studio](customization://read-aloud)`.
