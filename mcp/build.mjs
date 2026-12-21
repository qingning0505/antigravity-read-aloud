import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcJs = path.join(__dirname, "src", "studio.js");
const outHtml = path.join(__dirname, "app.html");

const bundled = await esbuild.build({
  entryPoints: [srcJs],
  bundle: true,
  format: "esm",
  minify: true,
  write: false,
  target: ["es2022"],
});

const jsCode = bundled.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

const MS = {
  graphic_eq: "M280-240v-480h80v480h-80Zm160 160v-800h80v800h-80ZM120-400v-160h80v160h-80Zm480 160v-480h80v480h-80Zm160-160v-160h80v160h-80Z",
  play_circle: "m380-300 280-180-280-180v360ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z",
  content_paste: "M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h167q11-35 43-57.5t70-22.5q40 0 71.5 22.5T594-840h166q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560h-80v120H280v-120h-80v560Zm280-560q17 0 28.5-11.5T520-800q0-17-11.5-28.5T480-840q-17 0-28.5 11.5T440-800q0 17 11.5 28.5T480-760Z",
  stop_circle: "M320-320h320v-320H320v320ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z",
  open_in_new: "M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h280v80H200v560h560v-280h80v280q0 33-23.5 56.5T760-120H200Zm188-212-56-56 372-372H560v-80h280v280h-80v-144L388-332Z",
  chat: "M240-400h320v-80H240v80Zm0-120h480v-80H240v80Zm0-120h480v-80H240v80ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Zm126-240h594v-480H160v525l46-45Z",
  tune: "M440-120v-240h80v80h320v80H520v80h-80Zm-320-80v-80h240v80H120Zm160-160v-80H120v-80h160v-80h80v240h-80Zm160-80v-80h400v80H440Zm160-160v-240h80v80h160v80H680v80h-80Zm-480-80v-80h400v80H120Z",
  edit_note: "M160-400v-80h280v80H160Zm0-160v-80h440v80H160Zm0-160v-80h440v80H160Zm360 520v-123l221-220q9-9 20-13t22-4q12 0 23 4.5t20 13.5l37 37q8 9 12.5 20t4.5 22q0 11-4 22.5T863-380L643-160H520Zm60-60h38l121-122-18-19-19-18-122 121v38Z",
  refresh: "M480-160q-134 0-227-93t-93-227q0-134 93-227t227-93q69 0 132 28.5T720-690v-110h80v280H520v-80h168q-32-56-87.5-88T480-720q-100 0-170 70t-70 170q0 100 70 170t170 70q77 0 139-44t87-116h84q-28 106-114 173t-196 67Z",
  volume_up: "M560-131v-82q90-26 145-100t55-168q0-94-55-168T560-749v-82q124 28 202 125.5T840-481q0 127-78 224.5T560-131ZM120-360v-240h160l200-200v640L280-360H120Zm440 40v-322q47 22 73.5 66t26.5 96q0 51-26.5 94.5T560-320ZM400-606l-86 86H200v80h114l86 86v-252Z",
};

const icon = (name, size = 16) =>
  `<svg class="ms-ico" viewBox="0 -960 960 960" width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><path d="${MS[name]}"/></svg>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Read Aloud</title>
<style>
  :root {
    --bg: var(--color-background-primary, #ffffff);
    --surface: var(--color-background-secondary, #f8f9fa);
    --surface2: var(--color-background-tertiary, #f1f3f4);
    --fg: var(--color-text-primary, #1f1f1f);
    --fg2: var(--color-text-secondary, #5f6368);
    --border: var(--color-border-primary, rgba(0, 0, 0, 0.1));
    --accent: var(--color-ring-primary, #1a73e8);
    --accent-fg: var(--color-text-inverse, #ffffff);
    --danger: var(--color-text-danger, #d93025);
    --ok: var(--color-text-success, #188038);
    --warn: var(--color-text-warning, #b06000);
    --radius: 12px;
  }
  [data-theme="dark"] {
    --bg: var(--color-background-primary, #131314);
    --surface: var(--color-background-secondary, #1e1f20);
    --surface2: var(--color-background-tertiary, #282a2c);
    --fg: var(--color-text-primary, #e3e3e3);
    --fg2: var(--color-text-secondary, #9aa0a6);
    --border: var(--color-border-primary, rgba(255, 255, 255, 0.1));
    --accent: var(--color-ring-primary, #8ab4f8);
    --accent-fg: var(--color-text-inverse, #131314);
    --danger: var(--color-text-danger, #f28b82);
    --ok: var(--color-text-success, #81c995);
    --warn: var(--color-text-warning, #fdd663);
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0;
    background: var(--bg);
    color: var(--fg);
    font-family: var(--font-sans, system-ui, -apple-system, "Segoe UI", sans-serif);
    font-size: 13px;
    line-height: 1.45;
    -webkit-font-smoothing: antialiased;
  }
  .ms-ico { display: block; flex-shrink: 0; pointer-events: none; }
  .shell { display: flex; flex-direction: column; min-height: 100vh; padding: 14px; gap: 12px; }
  .topbar {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding-bottom: 10px; border-bottom: 1px solid var(--border);
  }
  .brand { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; font-size: 14px; min-width: 0; }
  .brand .ms-ico { color: var(--fg2); }
  .status-pill {
    display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px;
    padding: 3px 9px; border-radius: 9999px; background: var(--surface); color: var(--fg2);
  }
  .status-pill.playing { color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); font-weight: 500; }
  .dot { width: 6px; height: 6px; border-radius: 9999px; background: currentColor; }
  .status-pill.playing .dot { animation: pulse 1.4s ease-in-out infinite; }
  @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
  .icon-row { display: inline-flex; align-items: center; gap: 2px; }
  .icon-btn {
    appearance: none; border: none; background: transparent; color: var(--fg2);
    width: 30px; height: 30px; padding: 0; border-radius: 9999px;
    display: inline-flex; align-items: center; justify-content: center;
    cursor: pointer; transition: background-color 0.14s, color 0.14s; flex-shrink: 0;
  }
  .icon-btn:hover { color: var(--fg); background: color-mix(in srgb, var(--fg) 8%, transparent); }
  .icon-btn.danger-on { color: var(--danger); background: color-mix(in srgb, var(--danger) 14%, transparent); }
  .btn {
    appearance: none; border: 1px solid var(--border); background: var(--surface); color: var(--fg);
    border-radius: 9999px; padding: 6px 12px; font-size: 12px; font-weight: 500; cursor: pointer;
    display: inline-flex; align-items: center; gap: 5px; transition: background-color 0.14s, border-color 0.14s;
  }
  .btn:hover { background: var(--surface2); }
  .btn-sm { padding: 4px 10px; font-size: 11.5px; }
  .btn-primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .btn-primary:hover { filter: brightness(1.06); background: var(--accent); }
  .btn-danger { background: color-mix(in srgb, var(--danger) 14%, transparent); border-color: transparent; color: var(--danger); }
  .btn-danger:hover { background: color-mix(in srgb, var(--danger) 22%, transparent); }
  .tabs {
    display: flex; gap: 2px; background: var(--surface); border-radius: 9999px; padding: 3px;
  }
  .tab-btn {
    flex: 1; border: none; background: transparent; color: var(--fg2);
    padding: 6px 10px; border-radius: 9999px; font-size: 12px; font-weight: 500;
    cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
    transition: background-color 0.14s, color 0.14s;
  }
  .tab-btn.active { background: var(--bg); color: var(--fg); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,0.12); }
  .tab-panel { display: none; flex-direction: column; gap: 12px; }
  .tab-panel.active { display: flex; }
  .toolbar { display: flex; gap: 6px; align-items: center; }
  select, input[type="text"], input[type="password"], input[type="number"], textarea {
    width: 100%; background: var(--surface); color: var(--fg); border: 1px solid var(--border);
    border-radius: 10px; padding: 7px 10px; font-size: 12.5px; font-family: inherit; outline: none;
  }
  select:focus, input:focus, textarea:focus { border-color: var(--accent); }
  .replies-list { display: flex; flex-direction: column; gap: 8px; }
  .reply-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
    padding: 10px 12px; display: flex; flex-direction: column; gap: 5px;
    transition: border-color 0.14s;
  }
  .reply-card.is-playing { border-color: var(--accent); }
  .reply-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .reply-meta { display: flex; align-items: center; gap: 8px; font-size: 11.5px; color: var(--fg2); font-variant-numeric: tabular-nums; }
  .turn-pill { font-weight: 600; color: var(--fg); }
  .reply-prompt { font-size: 11.5px; color: var(--fg2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .reply-preview { font-size: 12.5px; color: var(--fg); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .empty-box { text-align: center; padding: 32px 16px; color: var(--fg2); font-size: 12.5px; }
  .section {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
    padding: 12px 14px; display: flex; flex-direction: column; gap: 11px;
  }
  .section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; font-weight: 600; color: var(--fg); }
  .chip-grid { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip {
    appearance: none; border: 1px solid var(--border); background: transparent; color: var(--fg2);
    border-radius: 9999px; padding: 4px 11px; font-size: 12px; font-weight: 500; cursor: pointer;
    transition: background-color 0.14s, color 0.14s, border-color 0.14s;
  }
  .chip:hover { color: var(--fg); background: color-mix(in srgb, var(--fg) 6%, transparent); }
  .chip.active { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .sub-note { font-size: 11.5px; color: var(--fg2); }
  .sub-warn { font-size: 11.5px; color: var(--warn); background: color-mix(in srgb, var(--warn) 12%, transparent); padding: 6px 9px; border-radius: 8px; }
  .row-inline { display: flex; gap: 6px; align-items: center; }
  .field-label { font-size: 11.5px; color: var(--fg2); display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
  .val-btn {
    appearance: none; border: none; background: transparent; color: var(--fg);
    font-size: 12px; font-weight: 500; font-variant-numeric: tabular-nums;
    padding: 1px 6px; border-radius: 6px; cursor: pointer;
  }
  .val-btn:hover { background: color-mix(in srgb, var(--fg) 8%, transparent); }
  input[type="range"] {
    -webkit-appearance: none; appearance: none; width: 100%; height: 4px; border-radius: 9999px;
    background: color-mix(in srgb, var(--fg) 16%, transparent); outline: none; cursor: pointer;
  }
  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none; width: 14px; height: 14px; border-radius: 9999px;
    background: var(--accent); cursor: pointer; border: none;
  }
  .switch-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12.5px; cursor: pointer; }
  .switch { position: relative; width: 34px; height: 19px; flex-shrink: 0; }
  .switch input { opacity: 0; width: 0; height: 0; position: absolute; }
  .switch-track {
    position: absolute; inset: 0; border-radius: 9999px;
    background: color-mix(in srgb, var(--fg) 22%, transparent); transition: background-color 0.16s;
  }
  .switch-track::after {
    content: ""; position: absolute; top: 2px; left: 2px; width: 15px; height: 15px;
    border-radius: 9999px; background: var(--bg); transition: transform 0.16s;
  }
  .switch input:checked + .switch-track { background: var(--accent); }
  .switch input:checked + .switch-track::after { transform: translateX(15px); }
  .seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 9999px; background: var(--surface2); }
  .seg-btn {
    appearance: none; border: none; background: transparent; color: var(--fg2);
    border-radius: 9999px; padding: 3px 9px; font-size: 11.5px; cursor: pointer;
  }
  .seg-btn.active { background: var(--bg); color: var(--fg); font-weight: 500; }
  .key-badge { font-size: 11px; padding: 2px 8px; border-radius: 9999px; background: var(--surface2); color: var(--fg2); }
  .key-badge.ok { color: var(--ok); background: color-mix(in srgb, var(--ok) 14%, transparent); }
  .tooltip {
    position: fixed; z-index: 2000; pointer-events: none; padding: 4px 8px; border-radius: 6px;
    font-size: 11.5px; font-weight: 500; white-space: nowrap;
    background: var(--fg); color: var(--bg); box-shadow: 0 4px 12px rgba(0,0,0,0.22);
    opacity: 0; transform: translateY(2px); transition: opacity 0.12s, transform 0.12s;
  }
  .tooltip.show { opacity: 1; transform: translateY(0); }
  .toast {
    position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%) translateY(14px);
    background: var(--fg); color: var(--bg); padding: 6px 14px; border-radius: 9999px;
    font-size: 12px; font-weight: 500; opacity: 0; pointer-events: none;
    transition: opacity 0.18s, transform 0.18s; z-index: 1500;
  }
  .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
  .toast.error { background: var(--danger); color: #ffffff; }
</style>
</head>
<body>
<div class="shell">
  <div class="topbar">
    <div class="brand">
      ${icon("graphic_eq", 18)}
      <span data-i18n="title">Read Aloud</span>
      <span id="status-badge" class="status-pill"><span class="dot"></span><span></span></span>
    </div>
    <div class="icon-row">
      <button id="btn-play-latest" class="icon-btn" data-i18n-tip="playLatest">${icon("play_circle")}</button>
      <button id="btn-play-clip" class="icon-btn" data-i18n-tip="playClipboard">${icon("content_paste")}</button>
      <button id="btn-stop-top" class="icon-btn" data-i18n-tip="stop">${icon("stop_circle")}</button>
      <button id="btn-desktop-gui" class="icon-btn" data-i18n-tip="floatingWindow">${icon("open_in_new")}</button>
    </div>
  </div>

  <div class="tabs">
    <button class="tab-btn active" data-tab="replies">${icon("chat", 14)}<span data-i18n="tabReplies">Replies</span></button>
    <button class="tab-btn" data-tab="settings">${icon("tune", 14)}<span data-i18n="tabSettings">Settings</span></button>
    <button class="tab-btn" data-tab="custom">${icon("edit_note", 14)}<span data-i18n="tabSpeak">Speak</span></button>
  </div>

  <div id="tab-replies" class="tab-panel active">
    <div class="toolbar">
      <select id="conv-select"></select>
      <button id="btn-refresh-replies" class="icon-btn" data-i18n-tip="refresh">${icon("refresh")}</button>
    </div>
    <div id="replies-list" class="replies-list"></div>
  </div>

  <div id="tab-settings" class="tab-panel">
    <div class="section">
      <div class="section-head">
        <span data-i18n="engine">Engine</span>
        <span id="engine-active-note" class="sub-note"></span>
      </div>
      <div id="engine-grid" class="chip-grid"></div>
      <div id="engine-warn" class="sub-warn" style="display:none;"></div>
      <div>
        <div id="voice-label" class="field-label"></div>
        <div class="row-inline">
          <select id="voice-select" style="flex:1;"></select>
          <button id="btn-preview-voice" class="icon-btn" data-i18n-tip="preview">${icon("volume_up")}</button>
        </div>
      </div>
    </div>

    <div class="section">
      <div>
        <div class="field-label">
          <span data-i18n="speed">Speed</span>
          <button id="speed-val" type="button" class="val-btn" data-i18n-tip="reset">1.05x</button>
        </div>
        <input id="speed-slider" type="range" min="0.5" max="2.0" step="0.05" value="1.05" />
      </div>
      <div id="pitch-group">
        <div class="field-label">
          <span data-i18n="pitch">Pitch</span>
          <button id="pitch-val" type="button" class="val-btn" data-i18n-tip="reset">+0 Hz</button>
        </div>
        <input id="pitch-slider" type="range" min="-50" max="50" step="1" value="0" />
      </div>
    </div>

    <div class="section">
      <label class="switch-row">
        <span data-i18n="autoRead">Auto-read replies</span>
        <span class="switch"><input id="chk-auto-read" type="checkbox" checked /><span class="switch-track"></span></span>
      </label>
      <label class="switch-row">
        <span data-i18n="stopOnNewTurn">Interrupt on send</span>
        <span class="switch"><input id="chk-stop-turn" type="checkbox" checked /><span class="switch-track"></span></span>
      </label>
      <div class="switch-row" style="cursor:default;">
        <span data-i18n="maxChars">Max characters (0 = unlimited)</span>
        <input id="inp-max-chars" type="number" min="0" max="50000" step="100" style="width:88px;padding:4px 8px;" value="0" />
      </div>
      <div class="switch-row" style="cursor:default;">
        <span data-i18n="uiLanguage">Language</span>
        <div id="lang-seg" class="seg"></div>
      </div>
    </div>

    <div class="section">
      <div class="section-head"><span data-i18n="skipSection">Skip when reading</span></div>
      <label class="switch-row">
        <span data-i18n="skipCodeBlocks">Code blocks</span>
        <span class="switch"><input id="chk-skip-code" type="checkbox" checked /><span class="switch-track"></span></span>
      </label>
      <label class="switch-row">
        <span data-i18n="skipInlineTech">Inline code & hashes</span>
        <span class="switch"><input id="chk-skip-inline" type="checkbox" checked /><span class="switch-track"></span></span>
      </label>
      <label class="switch-row">
        <span data-i18n="skipUrlsAndPaths">URLs & file paths</span>
        <span class="switch"><input id="chk-skip-urls" type="checkbox" checked /><span class="switch-track"></span></span>
      </label>
      <label class="switch-row">
        <span data-i18n="skipParentheticals">Parenthetical remarks</span>
        <span class="switch"><input id="chk-skip-parens" type="checkbox" /><span class="switch-track"></span></span>
      </label>
      <label class="switch-row">
        <span data-i18n="skipTables">Markdown tables</span>
        <span class="switch"><input id="chk-skip-tables" type="checkbox" /><span class="switch-track"></span></span>
      </label>
    </div>

    <div class="section">
      <div class="section-head">
        <span data-i18n="geminiSection">Gemini API</span>
        <span id="gemini-key-status" class="key-badge"></span>
      </div>
      <div class="sub-note" data-i18n="geminiNote"></div>
      <input id="inp-gemini-key" type="password" data-i18n-placeholder="geminiKeyPh" />
      <input id="inp-gemini-style" type="text" data-i18n-placeholder="geminiStylePh" />
      <div class="row-inline" style="justify-content:flex-end;">
        <button id="btn-save-gemini" class="btn btn-sm btn-primary" data-i18n="save">Save</button>
      </div>
    </div>
  </div>

  <div id="tab-custom" class="tab-panel">
    <div class="section">
      <textarea id="custom-text" rows="8" data-i18n-placeholder="customPh"></textarea>
      <div class="row-inline">
        <button id="btn-speak-custom" class="btn btn-primary">${icon("play_circle", 15)}<span data-i18n="speakText">Speak</span></button>
        <button id="btn-speak-clip-tab" class="btn">${icon("content_paste", 15)}<span data-i18n="clipboard">Clipboard</span></button>
        <button id="btn-stop-custom" class="btn">${icon("stop_circle", 15)}<span data-i18n="stop">Stop</span></button>
      </div>
    </div>
  </div>
</div>
<div id="tooltip" class="tooltip" role="tooltip"></div>
<div id="toast" class="toast"></div>
<script type="module">${jsCode}</script>
</body>
</html>
`;

fs.writeFileSync(outHtml, html, "utf8");
console.log(`Built ${outHtml} (${(Buffer.byteLength(html, "utf8") / 1024).toFixed(1)} KB)`);
