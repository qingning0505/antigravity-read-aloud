# Configuration and CLI reference

This document describes all configuration fields in `tts_config.json`, all CLI commands in `scripts/speak.py`, and the speech text cleaning rules in `scripts/tts_engine.py`.

## Configuration file

Runtime configuration lives at `%USERPROFILE%\.gemini\config\plugins\read-aloud\tts_config.json`. All writes go through an atomic temporary-file swap (`os.replace`) so concurrent reads never see partial JSON.

| Key | Type | Default | Constraints and behavior |
| :--- | :--- | :--- | :--- |
| `language` | string | `"auto"` | `"auto"`, `"zh-CN"`, or `"en"`. Controls UI language in the in-page popover, MCP side pane, and Tkinter window. |
| `engine` | string | `"auto"` | `"auto"`, `"edge"`, `"onecore"`, `"kokoro"`, `"gemini"`, `"google"`, or `"sapi"`. `"auto"` selects `edge` if `edge-tts` is installed, then `onecore`. |
| `fallbackOnError` | boolean | `true` | Falls back through `edge`, `onecore`, `kokoro`, `google`, and `sapi` when the primary engine fails. Never falls back to paid `gemini`. |
| `edgeVoice` | string | `"zh-CN-XiaoxiaoNeural"` | Microsoft Edge Neural voice ID. |
| `onecoreVoice` | string | `"Microsoft Yaoyao"` | Windows WinRT OneCore display name. |
| `kokoroModelDir` | string | `""` | Optional custom directory containing `model.onnx` or `model.int8.onnx`. Defaults to `models/kokoro-multi-lang-v1_1` or `models/kokoro-int8-multi-lang-v1_1` inside the plugin directory. |
| `kokoroVoice` | string | `"45"` | Kokoro speaker ID (`0` to `102`). |
| `geminiApiKey` | string | `""` | Google AI Studio API key. Stored locally and masked as `"***SET***"` in all status responses. Also falls back to `GEMINI_API_KEY` or `GOOGLE_API_KEY` environment variables when `engine` is explicitly `"gemini"`. |
| `geminiModels` | string[] | `["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts", "gemini-2.5-flash-preview-tts"]` | Ordered list of Gemini TTS model IDs tried on `v1beta`. |
| `geminiVoice` | string | `"Kore"` | One of 30 Gemini prebuilt Studio voices. |
| `geminiStylePrompt` | string | `""` | Optional delivery instruction sent ahead of the text. When empty, a verbatim reading instruction is added automatically. |
| `googleLang` | string | `"auto"` | `"auto"`, `"zh-CN"`, `"zh-TW"`, `"en"`, `"ja"`, or `"ko"`. |
| `sapiVoice` | string | `""` | Windows SAPI5 voice name. Empty string uses the system default voice. |
| `speed` | number | `1.05` | Clamped to `0.5` through `2.0`. |
| `pitch` | integer | `0` | Clamped to `-50` through `+50` Hz. Applied by `edge`, `onecore`, and `sapi`. |
| `autoRead` | boolean | `true` | Enables automatic playback in `scripts/hook_stop.py` when an assistant turn ends. |
| `stopOnNewTurn` | boolean | `true` | Interrupts playback in `scripts/hook_pre_invocation.py` when you send a new user message. |
| `skipCodeBlocks` | boolean | `true` | Omits fenced code blocks and strips noisy inline technical tokens before synthesis. |
| `maxChars` | integer | `0` | `0` disables truncation. Positive values are clamped to `100` through `50000`. |
| `minChars` | integer | `2` | Clamped to `1` through `100`. Replies shorter than `minChars` after cleaning are skipped. |
| `requestTimeoutSeconds` | integer | `25` | Clamped to `5` through `120`. Network timeout for online synthesizers. |

## CLI commands

Set a shortcut variable for convenience:

```powershell
$cli = "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py"
```

| Command | Purpose |
| :--- | :--- |
| `python $cli status` | Prints effective engine, daemon status, playback state, and masked config JSON. |
| `python $cli state [--conv-id ID] [--include-voices]` | Prints state, recent conversations, replies, and optional voice lists. |
| `python $cli voices` | Lists available voices across all six engines. |
| `python $cli speak "Text" [--wait] [--raw] [--engine E] [--voice V] [--speed S] [--pitch P]` | Speaks argument text or standard input. |
| `python $cli file "C:\path\to\doc.md" [--wait]` | Reads and speaks a local text or Markdown file. |
| `python $cli clipboard` | Speaks current Windows clipboard text. |
| `python $cli reply [--conv-id ID] [--step-index N]` | Speaks the latest reply or a specific turn from Antigravity transcripts. |
| `python $cli stop` | Stops active playback immediately. |
| `python $cli gui` | Launches the standalone Tkinter floating window. |
| `python $cli config [options]` | Updates `tts_config.json` atomically. |

### `config` options

- `--language {auto,zh-CN,en}`
- `--engine {auto,edge,onecore,kokoro,gemini,google,sapi}`
- `--edge-voice NAME`, `--onecore-voice NAME`, `--kokoro-voice SID`, `--gemini-voice NAME`, `--sapi-voice NAME`, `--voice NAME`
- `--speed FLOAT` (`0.5` to `2.0`)
- `--pitch INT` (`-50` to `50`)
- `--max-chars INT` (`0` for unlimited, or `100` to `50000`)
- `--auto-read {on,off}`, `--stop-on-new-turn {on,off}`, `--skip-code {on,off}`
- `--gemini-api-key KEY`, `--gemini-model MODEL`, `--gemini-style PROMPT`, `--google-lang LANG`
- `--json-stdin`: Reads a partial JSON patch from standard input.

## Speech cleaning rules

When `skipCodeBlocks` is `true`, `clean_markdown_for_speech()` in `scripts/tts_engine.py` prepares text for listening as follows:

- **Fenced code blocks**: Multi-line blocks become a short localized notice (`（此处省略一段代码）` or `(code block omitted)`), and consecutive blocks collapse into one notice.
- **Links and paths**: Markdown badges are removed. Markdown links keep only their visible label. Raw URLs are removed. Multi-segment Windows and POSIX paths are shortened to their filename.
- **Inline code tokens**: Kept for short human-readable words, version numbers (such as `v2.2.0`), and Chinese phrases. Removed for git commit hashes (`0a6749d`), UUIDs, hex colors (`#9AA0A6`), hex literals (`0x...`), CSS custom properties (`--color-background-primary`), CSS declarations (`border-radius: 9999px`), CLI commands and flags, function calls (`apply_config_patch()`), snake_case identifiers, and long non-CJK technical tokens.
- **Orphaned punctuation**: Empty parentheses, stray slashes, and repeated punctuation left behind after stripping tokens are collapsed automatically.
- **Line-end punctuation**: Lines without terminal punctuation receive `.` for non-CJK lines and `。` for CJK lines.
