# Architecture and design

This document explains how Antigravity Read Aloud Studio connects to Antigravity, synthesizes audio with low latency, and isolates untrusted input.

## System overview

The plugin separates user interfaces from audio synthesis through a local loopback daemon:

```mermaid
flowchart LR
  UI["Antigravity Renderer (ui-inject.js)"] -->|CDP binding + nonce| SC["Sidecar (main.mjs)"]
  MCP["MCP Side Pane (app.html)"] -->|MCP stdio| MS["MCP Server (server.mjs)"]
  HK["Hooks & CLI (speak.py)"] -->|Loopback HTTP| DM["Warm Daemon (tts_daemon.py)"]
  GUI["Tkinter Window (gui.py)"] -->|HTTP / fallback| DM
  SC -->|X-RA-Token| DM
  MS -->|X-RA-Token| DM
  DM --> EN["TTS Engine (tts_engine.py)"]
```

All control surfaces read and update the same `tts_config.json` file and share one warm `tts_daemon.py` process. If the daemon is not running, `speak.py` and the hooks fall back to spawning a detached worker process directly.

## Key design decisions

### Why a warm loopback daemon

Starting Python and importing audio dependencies on every click adds 300 to 600 ms of cold-start latency. `scripts/tts_daemon.py` binds exclusively to `127.0.0.1` on an ephemeral port and writes its PID, port, random `X-RA-Token`, and script modification timestamp to `.state/daemon.json`.

Keeping one warm daemon alive provides three benefits:

1. **Instant dispatch**: Hooks, CLI commands, the MCP server, and the UI bridge reuse warm voice caches, transcript `(mtime, size)` caches, and the persistent WinRT OneCore worker.
2. **Automatic upgrade recycling**: When `install.ps1` updates `tts_daemon.py` or `tts_engine.py`, `sidecars/ui-bridge/main.mjs` detects that the disk script timestamp is newer than `daemon.json.scriptMtimeMs`, shuts down the stale daemon, and launches a fresh instance.
3. **Serialized state updates**: `PlaybackController` increments a generation counter on every `speak` and `stop` call, writes the cancellation token atomically, and checks cancellation under `_STATUS_LOCK` before writing `.state/status.json`.

### Why bounded sliding-window prefetching

Long assistant replies often exceed 3,000 characters. Submitting every chunk to a thread pool at once causes two failures when you click **Stop**:

- Local CPU models keep churning through queued chunks in the background until `ThreadPoolExecutor` drains.
- Paid cloud APIs like Gemini continue billing for chunks you will never hear.

`_play_chunks_pipelined()` in `scripts/tts_engine.py` uses a bounded lookahead window of at most 2 in-flight chunks. While chunk `N` plays, chunk `N + 1` synthesizes. While waiting for a chunk to finish synthesizing, the loop checks cancellation every 40 ms and calls `pool.shutdown(wait=False, cancel_futures=True)` on stop. This lets `maxChars` default to `0` (unlimited) without wasting CPU or API quota.

### Why a persistent OneCore worker

Windows WinRT `SpeechSynthesizer` synthesizes a sentence in roughly 12 to 60 ms, but starting a new `powershell.exe` process per chunk costs 400 to 1,200 ms. `_OneCoreWorker` in `scripts/tts_engine.py` keeps one hidden PowerShell worker process alive inside the daemon and communicates over UTF-8 JSON lines on stdin and stdout. After initial startup, warm synthesis drops to ~12 ms per chunk while avoiding shell interpolation completely.

### Why inline SVGs instead of web fonts

Electron apps can restrict external fonts or rename internal symbol font families across releases. Using font ligature spans (such as `<span>volume_up</span>`) degrades into raw English key names whenever the font is absent. Both `sidecars/ui-bridge/ui-inject.js` and `mcp/build.mjs` render official Google Material Symbols paths via inline `<svg>` elements (`viewBox="0 -960 960 960"`), which work offline in every host theme.

### Why `auto` mode prioritizes Edge and excludes Gemini

- **Quality over quantization artifacts**: INT8-quantized Kokoro ONNX models can produce ISTFT static noise on short clauses. Microsoft Edge Neural provides cleaner prosody at zero cost, while persistent OneCore provides reliable offline fallback.
- **Explicit billing consent**: Developers often export `GEMINI_API_KEY` or `GOOGLE_API_KEY` in their shell for unrelated coding tools. Putting `gemini` inside `auto` mode would silently bill those keys on every reply. `get_effective_engine()` therefore restricts `gemini` to explicit selection.

## Security boundaries

- **No PowerShell string interpolation**: Windows PowerShell 5.1 treats Unicode curly quotes (`\u2018`, `\u2019`) as single-quote string delimiters, so escaping ASCII `'` is insufficient. OneCore passes all parameters as JSON over stdin (`ConvertFrom-Json`), and SAPI passes parameters via process environment variables (`$env:RA_*`).
- **Scoped CDP injection**: `isAntigravityMainTarget()` in `sidecars/ui-bridge/main.mjs` rejects external websites, `data:` splash windows, `devtools://` targets, and `localhost` pages whose title does not match Antigravity.
- **Private bridge binding**: On injection, `ui-inject.js` captures `globalThis.__raHostBridge` into a closure, removes the global property, and attaches a per-connection 128-bit random nonce to every RPC payload. `main.mjs` rejects any payload with a missing or mismatched nonce and restricts `updateConfig` to UI-safe keys (excluding `kokoroModelDir`, `geminiApiKey`, and `geminiModels`).
- **Loopback authentication**: `tts_daemon.py` validates `X-RA-Token` using `hmac.compare_digest` on every HTTP request.
