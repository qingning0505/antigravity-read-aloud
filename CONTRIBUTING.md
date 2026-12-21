# Contributing to Antigravity Read Aloud Studio

This guide covers local setup, building the MCP App bundle, running checks, and submitting pull requests.

## Set up your environment

### Prerequisites

- Windows 10 or Windows 11
- Python 3.10 or later
- Node.js 22 or later

### Clone and install build dependencies

```powershell
git clone https://github.com/qingning0505/antigravity-read-aloud.git
cd antigravity-read-aloud
cd mcp
npm install
```

## Rebuild the MCP side pane

If you edit `mcp/build.mjs` or `mcp/src/studio.js`, rebuild the single-file bundle before committing:

```powershell
cd mcp
npm run build
```

This command updates `mcp/app.html`. Commit `mcp/app.html` in the same commit as your source changes.

## Install into your local Antigravity plugin directory

From the repository root, sync your changes to `%USERPROFILE%\.gemini\config\plugins\read-aloud`:

```powershell
.\install.ps1
```

Restart or refresh Antigravity (or toggle **Read Aloud Studio** in **Plugins**) to load updated sidecar and MCP server processes.

## Run tests and syntax checks

Run all checks from the repository root before opening a pull request:

```powershell
python -W error::ResourceWarning -m unittest discover -s tests -v
python -m py_compile scripts/tts_engine.py scripts/tts_daemon.py scripts/speak.py scripts/hook_stop.py scripts/hook_pre_invocation.py scripts/gui.py
node --check sidecars/ui-bridge/main.mjs
node --check sidecars/ui-bridge/ui-inject.js
node --check mcp/server.mjs
```

The test suite requires no external packages and enforces zero `ResourceWarning` leaks.

## Implementation rules

- **UI tokens and icons**: Use host semantic CSS variables (`--card`, `--foreground`, `--muted-foreground`, `--primary` in `ui-inject.js`, and `--color-background-*`, `--color-text-*`, `--color-border-*`, `--color-ring-primary` in `mcp/build.mjs`). Render icons as inline `<svg>` elements with `createElementNS`. Do not use `innerHTML` or external font CDNs.
- **Localization**: Add every user-facing string to both `zh-CN` and `en` in `sidecars/ui-bridge/ui-inject.js`, `mcp/src/studio.js`, and `scripts/gui.py`. The unit test suite verifies key parity across `ui-inject.js` and `mcp/src/studio.js`.
- **Security**: Never interpolate user-controlled strings into PowerShell commands. Pass data through environment variables or JSON stdin. Write config and state files through `_atomic_write_text()`. Never return unmasked `geminiApiKey` values.
- **Commits**: Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat`, `fix`, `style`, `docs`, `test`, `chore`) with one logical change per commit.

## Pull request checklist

- [ ] All unit tests pass under `python -W error::ResourceWarning -m unittest discover -s tests -v`.
- [ ] `mcp/app.html` is rebuilt when `mcp/build.mjs` or `mcp/src/studio.js` changes.
- [ ] New UI strings exist in both `zh-CN` and `en`.
- [ ] New third-party packages, icons, or models are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- [ ] No secrets, `.state/` files, or `models/` binaries are staged.
