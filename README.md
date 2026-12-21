<div align="center">

<img src="assets/logo.svg" width="52" height="52" alt="Antigravity Read Aloud Studio icon" />

# Antigravity Read Aloud Studio

**Native multi-engine text-to-speech plugin for Google Antigravity on Windows.**

[English](README.md) · [简体中文](README.zh-CN.md) · [Configuration](docs/configuration.md) · [Architecture](docs/architecture.md) · [Changelog](CHANGELOG.md)

</div>

---

## What this is

**Antigravity Read Aloud Studio** gives Google Antigravity on Windows a built-in voice. Instead of reading long agent replies line by line, you can listen to each response automatically when a turn finishes, replay any earlier turn on demand, or send clipboard text to speech while you focus on code.

It combines six speech engines, a warm local audio daemon, and native Antigravity controls in one plugin:

| Area | What you get |
| :--- | :--- |
| **Hands-free turn playback** | Auto-reads replies at turn end and stops immediately when you send a new message or press <kbd>Esc</kbd>. |
| **Speech-first Markdown cleanup** | Strips hidden role headings, commit hashes, CSS variables, URLs, and code blocks before synthesis so replies sound like spoken prose. |
| **Native in-page controls** | Circular **Read Aloud** button sized to match every reply's **Copy** button, plus a single speaker dropdown pill next to the composer model selector. |
| **Full studio & CLI surfaces** | Theme-aware **Read Aloud** MCP side pane for browsing past conversations, an optional always-on-top desktop window, and a PowerShell CLI. |
| **Bilingual UI & voices** | Full `English` and `简体中文` interface (`auto`, `zh-CN`, or `en`) with curated Chinese, English, Japanese, and Korean voices. |

<details>
<summary>Details: 5 independent speech skip filters</summary>

Every filter is an independent toggle in the in-page popover, **Read Aloud** side pane, floating window, and CLI:

| Filter chip | Config key | Default | What it skips |
| :--- | :--- | :---: | :--- |
| **Code blocks** | `skipCodeBlocks` | On | Multi-line fenced code blocks (replaced by a brief spoken notice) |
| **Hashes and code** | `skipInlineTech` | On | Git commit SHAs, UUIDs, hex colors, CSS custom properties, CLI flags, function calls |
| **URLs and paths** | `skipUrlsAndPaths` | On | Raw URLs and long directory paths (keeps visible Markdown link labels) |
| **Parentheses** | `skipParentheticals` | Off | Parenthetical remarks inside `(...)` and `（...）` |
| **Tables** | `skipTables` | Off | Markdown tables instead of reading cell by cell |

Hidden accessibility headings (such as `Assistant response` and `助手回复`) are always stripped automatically.

</details>

---

## Why it exists

> **Why build a dedicated plugin instead of using a browser extension or raw Windows TTS scripts?**
>
> Antigravity runs inside Electron, so browser extensions cannot mount reply buttons or react to turn-end and new-message hooks. Raw Windows TTS scripts cold-start PowerShell on every sentence and read Markdown syntax verbatim, turning commit hashes, CSS variables, URLs, and code fences into noise. This plugin keeps one warm local daemon alive, cleans technical tokens before synthesis, and cancels playback the instant you submit your next prompt.

> **Why default to Edge Neural instead of a local neural model like Kokoro?**
>
> Free Microsoft Edge Neural voices sound natural with zero model downloads. Local INT8 Kokoro models frequently produce quantization static on short clauses, so Kokoro is opt-in (downloading the cleaner FP32 weights) while a persistent WinRT Windows OneCore worker (~12 ms per warm chunk) serves as the zero-setup offline fallback.

> **Will it silently spend my Gemini API quota?**
>
> No. `auto` mode never invokes `gemini`, even when `GEMINI_API_KEY` or `GOOGLE_API_KEY` exists in your environment. Gemini TTS runs only when you select `gemini` explicitly.

> **Does it cut off long replies or keep burning CPU after I click Stop?**
>
> Neither. `maxChars` defaults to `0` (unlimited), and a bounded two-chunk prefetch pipeline streams replies of any length while cancelling queued work within 50 ms when you press **Stop** or <kbd>Esc</kbd>.

---

## Quick start

**Prerequisites:** Windows 10 or Windows 11, Python 3.10+, and Node.js 22+ on `PATH`.

```powershell
git clone https://github.com/qingning0505/antigravity-read-aloud.git
cd antigravity-read-aloud
.\install.ps1
```

Restart or refresh Antigravity (or toggle **Read Aloud Studio** off and on in **Plugins**). After reload:

- Click the circular speaker button beside any reply's **Copy** button to read or stop that reply.
- Click the speaker dropdown pill next to the composer model selector to switch engines, voices, filters, speed, pitch, or language. Click outside or press <kbd>Esc</kbd> to dismiss.
- Open **Read Aloud** from the side pane **+** menu or left sidebar for the full conversation player and Gemini key settings.

> [!NOTE]
> In-page reply and composer controls attach through Antigravity's local `DevToolsActivePort`. When debugging ports are disabled, the **Read Aloud** MCP side pane, lifecycle hooks, CLI, and floating desktop window still work.

<details>
<summary>Optional: install offline Kokoro FP32 model and verify via CLI</summary>

Download the clean FP32 Kokoro-82M bilingual model (~330 MB) into your plugin directory:

```powershell
.\install.ps1 -DownloadKokoro
```

Verify active engine, daemon health, and masked configuration from PowerShell:

```powershell
$cli = "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py"
python $cli status
python $cli config --engine edge --speed 1.1 --skip-parens on --language auto
```

</details>

---

## Speech engines

| Engine | Voices | Cost | Speed | Pitch | Mode |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **`edge`** *(default)* | Microsoft Neural (15+ curated voices) | Free | SSML | SSML | Online · auto-retry on disconnect |
| **`onecore`** | Windows WinRT system voices | Free | Native | Native | Offline · persistent worker (~12 ms warm) |
| **`kokoro`** | Kokoro-82M (103 bilingual zh and en voices) | Free | Native | — | Offline · optional FP32 model |
| **`gemini`** | Gemini 3.8 Flash TTS and Flash-Lite TTS (30 voices) | Google AI Studio API | Playback | Style prompt | Online · explicit selection only |
| **`google`** | Google Translate TTS (zh, en, ja, ko) | Free | Playback | — | Online |
| **`sapi`** | Classic Windows SAPI5 voices | Free | SSML | SSML | Offline |

> [!IMPORTANT]
> `gemini` generates audio in Google's cloud using your own Google AI Studio `GEMINI_API_KEY`. It does not consume Antigravity credits, and `auto` mode never invokes it.

---

## How it fits together

<details>
<summary>Architecture overview (Mermaid diagram)</summary>

```mermaid
flowchart LR
  UI["Antigravity UI (ui-inject.js)"] -->|CDP binding + nonce| SC["Sidecar (main.mjs)"]
  MCP["MCP Side Pane (app.html)"] -->|MCP stdio| MS["MCP Server (server.mjs)"]
  HK["Hooks & CLI (speak.py)"] -->|Loopback HTTP| DM["Warm Daemon (tts_daemon.py)"]
  SC -->|X-RA-Token| DM
  MS -->|X-RA-Token| DM
  DM --> EN["TTS Engine (tts_engine.py)"]
  EN --> PG["Bounded 2-chunk Prefetch + MCI Audio"]
```

Read [docs/architecture.md](docs/architecture.md) for the rationale behind each layer, upgrade recycling, and security boundaries.

</details>

### Privacy and boundaries

- **Zero binary patching:** Never modifies `app.asar` or Antigravity client files.
- **Minimal local reads:** Reads `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript*.jsonl` (read-only) and `%APPDATA%\Antigravity\DevToolsActivePort`.
- **Hardened bridge and shell calls:** Per-connection 128-bit CDP nonce, restricted target matching, `hmac.compare_digest` loopback auth, and zero PowerShell string interpolation.
- **Clean uninstall:** Disable **Read Aloud Studio** in **Plugins** and delete `%USERPROFILE%\.gemini\config\plugins\read-aloud\`.

---

## Documentation and community

| Document | Audience and purpose |
| :--- | :--- |
| [docs/configuration.md](docs/configuration.md) | Complete reference for `tts_config.json`, CLI flags, and speech filters |
| [docs/architecture.md](docs/architecture.md) | Design decisions, prefetch pipeline, and security boundaries |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Dev setup, MCP bundle build, test suite, and PR checklist |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | Third-party open-source licenses, icon paths, and model notices |
| [CHANGELOG.md](CHANGELOG.md) | Release history |

Licensed under the [MIT License](LICENSE).
