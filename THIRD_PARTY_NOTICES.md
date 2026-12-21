# Third-Party Open-Source Notices

Antigravity Read Aloud Studio incorporates or optionally integrates with the following third-party open-source software, icon assets, neural models, and platform services. Each component remains governed by its respective license.

---

## Bundled / Direct Dependencies

### 1. Google Material Symbols (Icon Paths)
- **Source**: <https://github.com/google/material-design-icons>
- **License**: Apache License 2.0 (<https://www.apache.org/licenses/LICENSE-2.0>)
- **Usage**: Inline SVG `<path>` geometry in `assets/logo.svg`, `sidecars/ui-bridge/ui-inject.js`, `mcp/build.mjs`, and `mcp/src/studio.js`.

### 2. `@modelcontextprotocol/sdk`
- **Copyright**: Model Context Protocol contributors
- **Source**: <https://github.com/modelcontextprotocol/typescript-sdk>
- **License**: MIT License
- **Usage**: Runtime dependency of `mcp/server.mjs` for MCP stdio transport and tool/resource registration.

### 3. `@modelcontextprotocol/ext-apps`
- **Copyright**: Model Context Protocol contributors
- **Source**: <https://github.com/modelcontextprotocol/ext-apps>
- **License**: MIT License
- **Usage**: Bundled into `mcp/app.html` at build time for MCP App iframe host communication and host theme synchronization.

### 4. `esbuild`
- **Copyright**: Evan Wallace
- **Source**: <https://github.com/evanw/esbuild>
- **License**: MIT License
- **Usage**: Development-time bundler invoked by `mcp/build.mjs` to produce `mcp/app.html` (not shipped at runtime).

---

## Optional Python Packages (Installed Separately by User / `install.ps1`)

These packages are **not** bundled in this repository; `install.ps1` optionally installs them from PyPI into the user's Python environment.

### 5. `edge-tts`
- **Author**: rany2 and contributors
- **Source**: <https://github.com/rany2/edge-tts>
- **License**: GNU Lesser General Public License v3.0 (LGPL-3.0)
- **Usage**: Optional runtime module imported dynamically by `scripts/tts_engine.py` when the `edge` engine is active.

### 6. `sherpa-onnx`
- **Author**: Next-gen Kaldi (`k2-fsa`) contributors
- **Source**: <https://github.com/k2-fsa/sherpa-onnx>
- **License**: Apache License 2.0
- **Usage**: Optional runtime module imported dynamically by `scripts/tts_engine.py` when local Kokoro neural TTS is enabled.

---

## Optional Local Models (Downloaded Only With `install.ps1 -DownloadKokoro`)

### 7. Kokoro-82M v1.1-zh (via `k2-fsa/sherpa-onnx` release package)
- **Source**: <https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh> / <https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models>
- **License**: Apache License 2.0
- **Note**: The sherpa-onnx release archive also bundles `espeak-ng-data` (GPL-3.0-or-later) and Chinese lexicon/jieba dictionaries (MIT/Apache-2.0) solely inside the user's separately downloaded `models/` directory; no model or `espeak-ng` files are distributed in this git repository.

---

## Platform APIs & External Services

- **Windows WinRT `Windows.Media.SpeechSynthesis` (OneCore)**, **Windows `System.Speech` (SAPI5)**, and **WinMM MCI (`winmm.dll`)**: System components provided by Microsoft Windows.
- **Google Gemini Developer API** (`generativelanguage.googleapis.com`): Accessed only when the user explicitly selects the `gemini` engine and supplies a `GEMINI_API_KEY`, subject to Google's API Terms of Service.
- **Microsoft Edge Read Aloud / Google Translate TTS endpoints**: Unofficial web endpoints accessed only when the corresponding `edge` or `google` engine is selected.
