# Changelog

All notable changes to Antigravity Read Aloud Studio are documented in this file.

## [2.3.0] - 2026-12-22

### Added
- **Granular speech skip filters**: Split the monolithic code-skip option into five independent toggles (`skipCodeBlocks`, `skipInlineTech`, `skipUrlsAndPaths`, `skipParentheticals`, and `skipTables`) across `tts_config.json`, CLI (`speak.py config`), in-page popover filter chips, MCP Side Pane switches, and Tkinter GUI.
- **Dynamic reply button sizing**: Per-reply **Read Aloud** buttons now default to `24px` (`14px` icon) and match the exact pixel dimensions and icon size of the adjacent **Copy** button.

### Fixed
- **Hidden assistant prefix**: Stripped `.sr-only` / visually hidden accessibility elements during DOM extraction and leading `助手回复` / `Assistant response` headings in `clean_markdown_for_speech()` so playback never starts by announcing the role label.

### Changed
- **Documentation**: Restructured `README.md` and `README.zh-CN.md` with an FAQ-style "What this is and why it exists" opening, GitHub Alerts, collapsible `<details>` sections, and a Mermaid architecture diagram.

## [2.2.0] - 2026-12-22

### Changed
- **Antigravity-native UI redesign**:
  - Per-reply Read Aloud buttons match Antigravity's circular (`9999px`) action button geometry, muted foreground ink, and circular hover wash.
  - Replaced the two redundant composer buttons (`volume_up` and `tune`) with a single unified `[volume_up ▾]` dropdown pill that shows a direct one-click **Stop** button while playing.
  - Replaced unbalanced `play_arrow` icons with `play_circle` to match `stop_circle`, and removed the redundant popover close button (click outside or press `Esc` to dismiss).
  - Replaced OS browser `title` tooltips with instant Antigravity-style floating pill tooltips.
  - Redesigned the in-page popover and MCP Side Pane with Material pill switches, inline voice preview buttons, concise copy, automatic pitch-slider hiding for engines without pitch support, and full light and dark Antigravity host theme support.
  - Updated `assets/logo.svg` to neutral Antigravity sidebar icon gray (`#7F858D` and `#9AA0A6` in dark mode).
  - Aligned the standalone Tkinter floating window with the Antigravity dark palette.
- **Speech text cleaning**:
  - Redesigned `clean_markdown_for_speech()` to strip git commit hashes (such as `0a6749d`), UUIDs, hex color codes, CSS custom properties, CLI commands and flags, function calls, and noisy inline code tokens while keeping human-readable terms and version numbers (`v2.2.0`).
  - Preserved inline `<code>` boundaries during in-page DOM extraction so clicked replies use the same filter as the `Stop` hook.
- **Internationalization (i18n) and daemon lifecycle**:
  - Added full `zh-CN` and `en` localization across the in-page UI, MCP Side Pane, Tkinter GUI, CLI (`--language`), and Markdown speech cleaner (`language: "auto" | "zh-CN" | "en"`).
  - Fixed language reverting to `auto` after playback by preventing status polls from fabricating `"auto"`, guarding in-flight config patches, and automatically recycling stale `tts_daemon.py` processes after plugin upgrades.
- **Documentation**:
  - Rewrote `README.md` (English) and `README.zh-CN.md` following high-star README, Anthropic documentation, and Diátaxis technical-writing standards.
  - Added `docs/configuration.md`, `docs/architecture.md`, `THIRD_PARTY_NOTICES.md`, `CONTRIBUTING.md`, and `CHANGELOG.md`.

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
