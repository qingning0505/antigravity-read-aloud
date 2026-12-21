# Antigravity Read Aloud Studio

[English](README.md) | [简体中文](README.zh-CN.md)

Multi-engine text-to-speech plugin for Google Antigravity on Windows.

Antigravity Read Aloud Studio reads assistant replies, clipboard text, and custom passages aloud without modifying client binaries. It adds a circular **Read Aloud** button beside each reply, a unified audio menu pill in the composer toolbar, a theme-aware **Read Aloud** side pane, and an optional floating desktop window.

## Why use it

- **Natural default voice**: Uses free Microsoft Edge Neural voices out of the box and falls back to offline Windows OneCore (~12 ms per warm chunk).
- **No mid-reply cutoff**: Defaults to unlimited reading length (`maxChars: 0`) with a bounded two-chunk prefetch pipeline that stops within 50 ms when you cancel.
- **Speech-clean technical output**: Strips fenced code blocks, git commit hashes, hex color codes, CSS custom properties, URLs, and noisy CLI commands before synthesis.
- **Zero surprise cloud charges**: `auto` mode never invokes paid Gemini TTS, even when `GEMINI_API_KEY` is set in your shell environment.
- **Bilingual UI**: Supports English and Simplified Chinese with automatic locale detection and live switching.

## Quick start

### Prerequisites

- Windows 10 or Windows 11
- Python 3.10 or later on `PATH`
- Node.js 22 or later on `PATH`

### Install

Clone the repository and run the Windows installer:

```powershell
git clone https://github.com/qingning0505/antigravity-read-aloud.git
cd antigravity-read-aloud
.\install.ps1
```

If you also want the optional offline Kokoro neural model (~330 MB FP32), pass `-DownloadKokoro`:

```powershell
.\install.ps1 -DownloadKokoro
```

Restart or refresh Antigravity (or disable and re-enable **Read Aloud Studio** in **Plugins**). After reload, you will see a circular speaker button beside each reply's **Copy** button and a speaker dropdown pill beside the composer model selector.

### Verify from the terminal

Check the active engine, daemon status, and current configuration:

```powershell
python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" status
```

## Speech engines

| Engine | Voices | Cost | Speed | Pitch | Network |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `edge` (default) | Microsoft Neural (15+ curated voices) | Free | Native SSML | Native SSML | Online, retries transient disconnects |
| `onecore` | Installed Windows WinRT voices | Free | Native | Native | Offline, persistent worker (~12 ms warm) |
| `kokoro` | Kokoro-82M (103 bilingual zh and en voices) | Free | Native | None | Offline, optional FP32 model download |
| `gemini` | Gemini 3.8 Flash TTS and Flash-Lite TTS (30 voices) | Google AI Studio API billing | Playback rate | Style prompt | Online, explicit selection only |
| `google` | Google Translate TTS (zh, en, ja, ko) | Free | Playback rate | None | Online |
| `sapi` | Classic Windows SAPI5 voices | Free | SSML | SSML | Offline |

Gemini TTS uses your own Google AI Studio `GEMINI_API_KEY` and generates audio in Google's cloud. It does not consume Antigravity credits.

## Boundaries and limitations

- **Windows only**: Audio playback uses Windows MCI (`winmm.dll`), and local voices use Windows WinRT and SAPI5.
- **In-page buttons require CDP**: Reply and composer controls connect to Antigravity's local `DevToolsActivePort`. When debugging ports are off, the **Read Aloud** MCP side pane, lifecycle hooks, CLI, and floating desktop window still work.
- **Unofficial web endpoints**: `edge` and `google` call unofficial public web endpoints and can experience temporary rate limits. When `fallbackOnError` is enabled, failed requests fall back to offline `onecore`.

## Privacy and security

- **Read-only local access**: Reads `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript*.jsonl` to list and speak replies, and reads `%APPDATA%\Antigravity\DevToolsActivePort` to attach in-page controls.
- **No client patching**: Never modifies `app.asar` or Antigravity installation files.
- **Hardened local bridge**: Authenticates CDP bridge messages with a per-connection random nonce, excludes external pages and unrelated `localhost` tabs, and passes all PowerShell arguments as environment variables or JSON stdin.
- **Complete removal**: Disable **Read Aloud Studio** in **Plugins** and delete `%USERPROFILE%\.gemini\config\plugins\read-aloud\`.

## Documentation

- [Configuration and CLI reference](docs/configuration.md): Every `tts_config.json` key, CLI subcommand, and speech cleaning rule.
- [Architecture and design](docs/architecture.md): How the CDP sidecar, warm daemon, bounded prefetch pipeline, and security boundaries work.
- [Contributing guide](CONTRIBUTING.md): Local development workflow, MCP App build step, and test commands.
- [Third-party notices](THIRD_PARTY_NOTICES.md): Licenses and attributions for icons, packages, models, and external services.
- [Changelog](CHANGELOG.md): Release history.

## License

Licensed under the [MIT License](LICENSE).
