# Antigravity Read Aloud Studio

[English](README.md) · [简体中文](README.zh-CN.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Third-Party Notices](THIRD_PARTY_NOTICES.md)

**Antigravity-native multi-engine read-aloud plugin for Google Antigravity on Windows.**

Adds circular **Read Aloud** buttons beside every assistant reply, a unified composer toolbar menu pill (`volume_up ▾` with one-click stop while playing), a theme-aware **MCP App Side Pane**, and an optional floating desktop window. Defaults to natural free **Microsoft Edge Neural TTS** with persistent **Windows OneCore** offline fallback (~12 ms warm synthesis), unlimited reading length (`maxChars: 0`), and built-in **English / Simplified Chinese i18n**.

---

## Features

- **Antigravity-Native UI**:
  - **Per-reply action button**: Circular Material Symbol button beside each reply's `Copy` button, matching host theme tokens and circular hover states, with instant floating tooltips.
  - **Unified composer pill**: Single compact `[volume_up ▾]` pill next to the model selector; opens the quick settings popover when idle and exposes a direct one-click **Stop** button when playing.
  - **Theme-aware MCP Side Pane**: Follows Antigravity's official MCP App host theme variables across light, dark, and custom themes, backed directly by the local warm daemon.
  - **Standalone floating window**: Optional always-on-top Tkinter window with compact toolbar mode.
- **Six TTS Engines**:
  - Bounded sliding-window prefetch pipeline (at most 2 chunks ahead) so long replies stream smoothly without truncation and stop immediately without wasting CPU or API quota.
- **Built-in i18n (`en` / `zh-CN`)**:
  - Auto-detects host/system language or switches live from the popover, side pane, or CLI (`--language`).
- **Auto-Read & Interrupt Hooks**:
  - `Stop` hook tail-reads the latest assistant reply and cleans Markdown, URLs, file paths, and code blocks; `PreInvocation` hook interrupts playback when you send a new message.

---

## TTS Engines

| Engine | Voices & Notes | Cost / Key | Speed | Pitch | Mode |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **`edge`** *(default)* | Microsoft Neural (Xiaoxiao, HsiaoChen, Yunxi, Aria, Guy, Nanami, 15+ voices) | Free, no key | Native SSML | Native SSML | Online · auto-retry on disconnect |
| **`onecore`** | Windows built-in WinRT voices (Yaoyao, Kangkang, Huihui, etc.) | Free, no key | Native | Native | Offline · persistent worker (~12 ms warm) |
| **`kokoro`** | Optional `sherpa-onnx` Kokoro-82M (prefers FP32 `model.onnx`, 103 zh/en voices) | Free, no key | Native | — | Offline · optional download |
| **`gemini`** | Google `v1beta` `gemini-3.8-flash-tts` / `flash-lite-tts` (30 Studio voices) | Requires `GEMINI_API_KEY` | Playback | Style prompt | Online · explicit selection only (never auto-billed) |
| **`google`** | Zero-dependency Google TTS (auto zh/en/ja/ko) | Free, no key | Playback | — | Online |
| **`sapi`** | Classic Windows SAPI5 fallback | Free, no key | SSML | SSML | Offline |

> **Gemini billing note**: `gemini` uses your own Google AI Studio API key (`GEMINI_API_KEY`) and generates audio in the cloud — it does **not** consume Antigravity credits. `auto` mode never invokes `gemini`, even if `GEMINI_API_KEY` is present in your shell environment.

---

## Installation (Windows)

**Prerequisites**: Windows 10/11, **Python 3.10+**, and **Node.js 22+**.

```powershell
git clone https://github.com/qingning0505/antigravity-read-aloud.git
cd antigravity-read-aloud

# Standard install (Edge Neural + persistent OneCore offline + Google + SAPI + Gemini)
.\install.ps1

# Optional: also download Kokoro-82M FP32 local model (~330 MB) into the plugin directory
.\install.ps1 -DownloadKokoro
```

Restart or refresh Antigravity (or toggle the plugin off/on in **Plugins**) to activate the in-page UI bridge and MCP side pane.

> **Note**: In-page reply and composer controls use Antigravity's local `DevToolsActivePort`. Even without a debugging port enabled, the MCP Side Pane, lifecycle hooks, CLI, and floating desktop window all work out of the box.

---

## Configuration & CLI

Configuration is stored locally at `%USERPROFILE%\.gemini\config\plugins\read-aloud\tts_config.json`.

| Key | Default | Description |
| :--- | :--- | :--- |
| `language` | `"auto"` | UI language: `"auto"`, `"zh-CN"`, or `"en"` |
| `engine` | `"auto"` | `"auto"`, `"edge"`, `"onecore"`, `"kokoro"`, `"gemini"`, `"google"`, or `"sapi"` |
| `speed` | `1.05` | Playback rate (`0.5`–`2.0`) |
| `pitch` | `0` | Pitch offset in Hz (`-50`–`+50`, supported by Edge, OneCore, SAPI) |
| `maxChars` | `0` | Maximum characters per read (`0` = unlimited) |
| `autoRead` | `true` | Automatically read assistant replies when a turn ends |
| `stopOnNewTurn` | `true` | Stop playback automatically when sending a new message |
| `skipCodeBlocks` | `true` | Replace multi-line fenced code blocks with a short spoken notice |
| `fallbackOnError` | `true` | Fall back to the next free engine if the primary engine fails |

### CLI Examples

```powershell
$cli = "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py"

python $cli status
python $cli speak "Hello from Read Aloud Studio"
python $cli clipboard
python $cli reply
python $cli stop
python $cli gui

python $cli config --engine edge --edge-voice en-US-AriaNeural --speed 1.1 --language en
python $cli config --max-chars 0 --auto-read on
```

---

## Architecture

```text
antigravity-read-aloud/
├── plugin.json                    # Antigravity plugin manifest
├── hooks.json                     # Stop (auto-read) & PreInvocation (interrupt)
├── mcp_config.json                # MCP App stdio server definition
├── tts_config.json                # Default configuration (no secrets)
├── install.ps1                    # Windows installer
├── assets/logo.svg                # Monochrome Material Symbol sidebar icon
├── skills/read-aloud/SKILL.md     # Natural-language agent control skill
├── sidecars/ui-bridge/
│   ├── sidecar.json               # Sidecar manifest
│   ├── main.mjs                   # CDP bridge + warm daemon supervisor (zero npm deps)
│   └── ui-inject.js               # Native circular reply buttons, unified pill, tooltips, popover
├── scripts/
│   ├── tts_engine.py              # 6 engines, persistent OneCore worker, prefetch pipeline, Markdown cleaner
│   ├── tts_daemon.py              # Loopback HTTP warm daemon (127.0.0.1 + per-session token)
│   ├── speak.py                   # CLI & JSON bridge
│   ├── hook_stop.py               # Tail-reading Stop hook
│   ├── hook_pre_invocation.py     # PreInvocation interrupt hook
│   └── gui.py                     # Standalone Tkinter floating window
├── mcp/
│   ├── server.mjs                 # MCP App server (warm daemon first, CLI fallback)
│   ├── build.mjs                  # Single-file HTML bundler (esbuild)
│   ├── src/studio.js              # Theme-aware MCP App frontend
│   └── app.html                   # Prebuilt self-contained MCP App view
└── tests/
    └── test_tts_engine.py         # Zero-dependency unittest suite
```

---

## Privacy & Security

- **Local files read**: Only reads `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript*.jsonl` (read-only) and `%APPDATA%\Antigravity\DevToolsActivePort`.
- **Network traffic**: Only contacts the selected online TTS provider (`edge`, `gemini`, or `google`). `onecore`, `kokoro`, and `sapi` are 100% offline.
- **No binary patching**: Never modifies `app.asar` or Antigravity client files.
- **Bridge hardening**: Per-connection random nonce verification, restricted target matching, and zero shell string interpolation in PowerShell workers.
- **Uninstall**: Disable the plugin in Antigravity and delete `%USERPROFILE%\.gemini\config\plugins\read-aloud\`.

---

## Testing

```powershell
python -W error::ResourceWarning -m unittest discover -s tests -v
```

---

## Contributing & Notices

- Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
- Third-party open-source licenses and attributions are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Licensed under the [MIT License](LICENSE).
