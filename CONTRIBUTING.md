# Contributing to Antigravity Read Aloud Studio

Thank you for your interest in improving Antigravity Read Aloud Studio!

---

## Development Setup (Windows)

1. **Prerequisites**:
   - Windows 10/11
   - Python 3.10+ (`python --version`)
   - Node.js 22+ (`node --version`)
2. **Clone & install MCP build dependencies**:
   ```powershell
   git clone https://github.com/qingning0505/antigravity-read-aloud.git
   cd antigravity-read-aloud
   cd mcp
   npm install
   ```
3. **Rebuild the single-file MCP App after editing `mcp/build.mjs` or `mcp/src/studio.js`**:
   ```powershell
   npm run build
   ```
   This regenerates `mcp/app.html`. Commit `mcp/app.html` alongside changes to `mcp/build.mjs` or `mcp/src/studio.js`.
4. **Sync changes into your local Antigravity plugin directory**:
   ```powershell
   cd ..
   .\install.ps1
   ```
   Then reload/restart Antigravity (or toggle the plugin in **Plugins**) to test the updated sidecar and MCP server.

---

## Running Tests & Syntax Checks

All checks run with zero external test dependencies:

```powershell
# Unit test suite (treats ResourceWarning as failure)
python -W error::ResourceWarning -m unittest discover -s tests -v

# Python bytecode check
python -m py_compile scripts/tts_engine.py scripts/tts_daemon.py scripts/speak.py scripts/hook_stop.py scripts/hook_pre_invocation.py scripts/gui.py

# Node.js syntax check
node --check sidecars/ui-bridge/main.mjs
node --check sidecars/ui-bridge/ui-inject.js
node --check mcp/server.mjs
```

---

## Design & Coding Guidelines

- **Antigravity-native UI**:
  - In-page components (`sidecars/ui-bridge/ui-inject.js`) must use host CSS tokens (`--background`, `--card`, `--foreground`, `--muted-foreground`, `--border`, `--primary`, `--primary-foreground`) and inline Material Symbols SVGs — never external CDN fonts or `innerHTML`.
  - MCP App views (`mcp/build.mjs`, `mcp/src/studio.js`) must use official MCP App host style variables (`--color-background-*`, `--color-text-*`, `--color-border-*`, `--color-ring-primary`, `--font-sans`) with clean light and dark fallbacks.
  - Keep copy concise and avoid noisy parenthetical notes.
- **i18n**:
  - Add every user-facing string to both `zh-CN` and `en` dictionaries across `sidecars/ui-bridge/ui-inject.js`, `mcp/src/studio.js`, and `scripts/gui.py`.
- **Security**:
  - Never interpolate untrusted strings (voice names, paths, text) into PowerShell or shell scripts; pass data via environment variables or JSON stdin.
  - Keep `tts_config.json` and `.state/` writes atomic (`_atomic_write_text`), and never log or return raw `geminiApiKey` values.
  - Never auto-select paid cloud engines in `auto` mode.
- **Small, focused commits**:
  - Follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat(...)`, `fix(...)`, `style(...)`, `docs(...)`, `test(...)`, `chore(...)`), with one logical change per commit.

---

## Pull Request Checklist

- [ ] Unit tests pass (`python -W error::ResourceWarning -m unittest discover -s tests -v`).
- [ ] `mcp/app.html` is rebuilt if `mcp/build.mjs` or `mcp/src/studio.js` changed.
- [ ] Both `zh-CN` and `en` UI strings are updated for any new UI text.
- [ ] New third-party dependencies or assets are documented in `THIRD_PARTY_NOTICES.md`.
- [ ] No secrets, `.state/` files, or `models/` binaries are staged in git.
