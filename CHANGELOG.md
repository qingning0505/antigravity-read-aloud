# Changelog

All notable changes to Antigravity Read Aloud Studio are documented in this file.

## [2.2.0] - 2026-12-22

### Changed
- **Antigravity-native UI redesign**:
  - Per-reply Read Aloud buttons now match Antigravity's circular (`9999px`) action button geometry, muted foreground ink, and circular hover wash.
  - Replaced the two redundant composer buttons (`volume_up` + `tune`) with a single unified `[volume_up ▾]` dropdown pill that reveals a direct one-click **Stop** button while playing.
  - Replaced OS browser `title` tooltips with instant Antigravity-style floating pill tooltips.
  - Redesigned the in-page popover and MCP Side Pane with Material pill switches, inline voice preview buttons, concise copy (no redundant parenthetical notes), automatic pitch-slider hiding for engines without pitch support, and full light/dark Antigravity host theme support.
  - Updated `assets/logo.svg` to neutral Antigravity sidebar icon gray (`#7F858D` / `#9AA0A6` in dark mode).
  - Aligned the standalone Tkinter floating window with the Antigravity dark palette.
- **Internationalization (i18n)**:
  - Added full `zh-CN` / `en` localization across in-page UI, MCP Side Pane, Tkinter GUI, CLI (`--language`), and Markdown speech cleaner (`language: "auto" | "zh-CN" | "en"`).
- **Documentation**:
  - Rewrote `README.md` (English) and added `README.zh-CN.md`, `THIRD_PARTY_NOTICES.md`, `CONTRIBUTING.md`, and `CHANGELOG.md`.

## [2.1.0] - 2026-12-22

### Fixed
- **Icons**: Replaced broken Google Symbols webfont ligatures in `ui-inject.js` with offline inline Material Symbols SVGs.
- **Security**: Eliminated PowerShell command injection (including Unicode smart-quote breakouts) in OneCore and SAPI synthesizers; added per-connection random nonce verification and strict target filtering to the CDP bridge.
- **Engine priority & billing safety**: Prioritized Edge Neural in `auto` mode and UI, removed silent `GEMINI_API_KEY` auto-billing from `auto`, and removed default `1500`-character truncation (`maxChars: 0`).
- **Cancellation & concurrency**: Replaced eager whole-reply thread-pool submission with a bounded sliding-window prefetch pipeline that cancels pending chunks immediately on stop, serialized Kokoro ONNX `generate()` calls, and fixed playback status lock/polling races.
- **Performance**: Added a persistent WinRT OneCore worker (~12 ms warm synthesis), Edge TTS transient disconnect retry, MCP warm-daemon routing with transcript `(mtime, size)` caching, and tail-reading in `hook_stop.py`.
- **Reliability**: Made `tts_config.json` and status writes atomic, debounced GUI slider updates, removed hardcoded personal model paths, updated `install.ps1` to download FP32 Kokoro into the plugin directory, and added a zero-dependency `unittest` suite.

## [2.0.0] - 2026-12-21

- Added CDP UI Bridge sidecar with in-page reply buttons, composer controls, and quick studio popover.
- Added persistent local TTS daemon (`tts_daemon.py`), Kokoro local neural TTS, and Windows OneCore engine.

## [1.1.0] - 2026-12-20

- Initial release with MCP App Side Pane, Tkinter floating desktop window, CLI, and `Stop`/`PreInvocation` hooks supporting Edge, Gemini, Google, and Windows SAPI.
