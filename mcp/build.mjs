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

// Official Google Material Symbols inline SVG helper (viewBox="0 -960 960 960")
const MS = {
  graphic_eq: "M280-240v-480h80v480h-80Zm160 160v-800h80v800h-80ZM120-400v-160h80v160h-80Zm480 160v-480h80v480h-80Zm160-160v-160h80v160h-80Z",
  play_arrow: "M320-200v-560l440 280-440 280Zm80-280Zm0 134 210-134-210-134v268Z",
  content_paste: "M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h167q11-35 43-57.5t70-22.5q40 0 71.5 22.5T594-840h166q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560h-80v120H280v-120h-80v560Zm280-560q17 0 28.5-11.5T520-800q0-17-11.5-28.5T480-840q-17 0-28.5 11.5T440-800q0 17 11.5 28.5T480-760Z",
  stop_circle: "M320-320h320v-320H320v320ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z",
  open_in_new: "M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h280v80H200v560h560v-280h80v280q0 33-23.5 56.5T760-120H200Zm188-212-56-56 372-372H560v-80h280v280h-80v-144L388-332Z",
  chat: "M240-400h320v-80H240v80Zm0-120h480v-80H240v80Zm0-120h480v-80H240v80ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Zm126-240h594v-480H160v525l46-45Z",
  tune: "M440-120v-240h80v80h320v80H520v80h-80Zm-320-80v-80h240v80H120Zm160-160v-80H120v-80h160v-80h80v240h-80Zm160-80v-80h400v80H440Zm160-160v-240h80v80h160v80H680v80h-80Zm-480-80v-80h400v80H120Z",
  edit_note: "M160-400v-80h280v80H160Zm0-160v-80h440v80H160Zm0-160v-80h440v80H160Zm360 520v-123l221-220q9-9 20-13t22-4q12 0 23 4.5t20 13.5l37 37q8 9 12.5 20t4.5 22q0 11-4 22.5T863-380L643-160H520Zm60-60h38l121-122-18-19-19-18-122 121v38Z",
  refresh: "M480-160q-134 0-227-93t-93-227q0-134 93-227t227-93q69 0 132 28.5T720-690v-110h80v280H520v-80h168q-32-56-87.5-88T480-720q-100 0-170 70t-70 170q0 100 70 170t170 70q77 0 139-44t87-116h84q-28 106-114 173t-196 67Z",
  volume_up: "M560-131v-82q90-26 145-100t55-168q0-94-55-168T560-749v-82q124 28 202 125.5T840-481q0 127-78 224.5T560-131ZM120-360v-240h160l200-200v640L280-360H120Zm440 40v-322q47 22 73.5 66t26.5 96q0 51-26.5 94.5T560-320ZM400-606l-86 86H200v80h114l86 86v-252Z",
};

const icon = (name, size = 15) =>
  `<svg class="ms-ico" viewBox="0 -960 960 960" width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><path d="${MS[name]}"/></svg>`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Read Aloud Studio</title>
<style>
  :root {
    --bg: var(--color-background-primary, #14161a);
    --bg2: var(--color-background-secondary, #1c1f26);
    --bg3: var(--color-background-tertiary, #252933);
    --fg: var(--color-text-primary, #eceff4);
    --fg2: var(--color-text-secondary, #9aa4b2);
    --border: var(--color-border-primary, rgba(148, 163, 184, 0.22));
    --accent: #4c8bf5;
    --accent-soft: rgba(76, 139, 245, 0.16);
    --danger: #ef4444;
    --danger-soft: rgba(239, 68, 68, 0.16);
    --ok: #22c55e;
    --ok-soft: rgba(34, 197, 94, 0.16);
    --radius: 10px;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0;
    background: var(--bg);
    color: var(--fg);
    font-family: var(--font-sans, "Segoe UI", system-ui, -apple-system, sans-serif);
    font-size: 13px;
    line-height: 1.45;
  }
  .ms-ico { display: inline-block; vertical-align: middle; flex-shrink: 0; }
  .shell { display: flex; flex-direction: column; min-height: 100vh; padding: 12px; gap: 10px; }
  .header {
    background: var(--bg2); border: 1px solid var(--border); border-radius: var(--radius);
    padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;
  }
  .header-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .brand { display: inline-flex; align-items: center; gap: 7px; font-weight: 600; font-size: 14px; }
  .brand .ms-ico { color: var(--accent); }
  .status-badge {
    display: inline-flex; align-items: center; gap: 6px; font-size: 11px;
    padding: 3px 8px; border-radius: 999px; border: 1px solid var(--border);
    background: var(--bg3); color: var(--fg2);
  }
  .status-badge.playing { background: var(--ok-soft); border-color: rgba(34, 197, 94, 0.4); color: var(--ok); font-weight: 600; }
  .idle-dot, .pulse-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  .idle-dot { background: var(--fg2); opacity: 0.6; }
  .pulse-dot { background: var(--ok); animation: pulse 1.2s infinite; }
  @keyframes pulse { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.45); opacity: 0.45; } }
  .quick-bar { display: flex; gap: 6px; flex-wrap: wrap; }
  .btn {
    appearance: none; border: 1px solid var(--border); background: var(--bg3); color: var(--fg);
    border-radius: 8px; padding: 6px 10px; font-size: 12px; font-weight: 500; cursor: pointer;
    display: inline-flex; align-items: center; gap: 5px; transition: background 0.14s, border-color 0.14s;
  }
  .btn:hover { border-color: var(--accent); background: var(--accent-soft); }
  .btn-sm { padding: 4px 9px; font-size: 11.5px; border-radius: 7px; }
  .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
  .btn-primary:hover { filter: brightness(1.08); background: var(--accent); }
  .btn-danger, .danger-active { background: var(--danger-soft); border-color: rgba(239, 68, 68, 0.5); color: var(--danger); }
  .btn-danger:hover, .danger-active:hover { background: var(--danger); color: #fff; border-color: var(--danger); }
  .chip-btn {
    border-radius: 999px; padding: 3px 9px; font-size: 11px;
    border: 1px solid var(--border); cursor: pointer; background: var(--bg3); color: var(--fg2);
  }
  .chip-on { background: var(--accent-soft); border-color: rgba(76, 139, 245, 0.45); color: var(--accent); font-weight: 600; }
  .tabs { display: flex; gap: 4px; background: var(--bg2); border: 1px solid var(--border); border-radius: var(--radius); padding: 4px; }
  .tab-btn {
    flex: 1; border: none; background: transparent; color: var(--fg2);
    padding: 6px 8px; border-radius: 7px; font-size: 12px; font-weight: 500;
    cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  }
  .tab-btn.active { background: var(--bg3); color: var(--fg); font-weight: 600; }
  .tab-panel { display: none; flex-direction: column; gap: 10px; }
  .tab-panel.active { display: flex; }
  .toolbar { display: flex; gap: 6px; align-items: center; }
  select, input[type="text"], input[type="password"], input[type="number"], textarea {
    width: 100%; background: var(--bg2); color: var(--fg); border: 1px solid var(--border);
    border-radius: 8px; padding: 6px 9px; font-size: 12px; font-family: inherit; outline: none;
  }
  select:focus, input:focus, textarea:focus { border-color: var(--accent); }
  .replies-list { display: flex; flex-direction: column; gap: 8px; }
  .reply-card {
    background: var(--bg2); border: 1px solid var(--border); border-radius: var(--radius);
    padding: 10px 11px; display: flex; flex-direction: column; gap: 5px;
  }
  .reply-card.is-playing { border-color: var(--ok); box-shadow: 0 0 0 1px rgba(34, 197, 94, 0.25); }
  .reply-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .reply-meta { display: flex; align-items: center; gap: 7px; font-size: 11px; color: var(--fg2); }
  .turn-pill { background: var(--accent-soft); color: var(--accent); padding: 1px 6px; border-radius: 5px; font-weight: 600; }
  .reply-prompt { font-size: 11px; color: var(--fg2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .reply-preview { font-size: 12.5px; color: var(--fg); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .empty-box { text-align: center; padding: 28px 16px; color: var(--fg2); background: var(--bg2); border: 1px dashed var(--border); border-radius: var(--radius); }
  .card { background: var(--bg2); border: 1px solid var(--border); border-radius: var(--radius); padding: 11px 12px; display: flex; flex-direction: column; gap: 9px; }
  .section-title { font-size: 12px; font-weight: 600; color: var(--fg); display: flex; align-items: center; justify-content: space-between; }
  .engine-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(145px, 1fr)); gap: 6px; }
  .engine-card {
    text-align: left; background: var(--bg3); border: 1px solid var(--border);
    border-radius: 8px; padding: 8px 9px; cursor: pointer; color: var(--fg);
    display: flex; flex-direction: column; gap: 3px;
  }
  .engine-card.active { border-color: var(--accent); background: var(--accent-soft); }
  .engine-title { font-weight: 600; font-size: 12px; display: flex; align-items: center; justify-content: space-between; gap: 4px; }
  .engine-desc { font-size: 10.5px; color: var(--fg2); }
  .mini-warn { font-size: 10px; padding: 1px 5px; border-radius: 4px; background: rgba(245, 158, 11, 0.2); color: #f59e0b; }
  .slider-group { display: flex; flex-direction: column; gap: 5px; }
  .slider-head { display: flex; justify-content: space-between; align-items: center; font-size: 12px; }
  .slider-val { font-variant-numeric: tabular-nums; font-weight: 600; color: var(--accent); }
  input[type="range"] { width: 100%; accent-color: var(--accent); cursor: pointer; }
  .presets { display: flex; gap: 5px; flex-wrap: wrap; }
  .preset-btn { border: 1px solid var(--border); background: var(--bg3); color: var(--fg2); border-radius: 6px; padding: 2px 7px; font-size: 11px; cursor: pointer; }
  .preset-btn:hover { color: var(--fg); border-color: var(--accent); }
  .toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; }
  .toggle-row input[type="checkbox"] { width: 16px; height: 16px; accent-color: var(--accent); cursor: pointer; }
  .key-badge { font-size: 10.5px; padding: 2px 7px; border-radius: 999px; }
  .key-badge.ok { background: var(--ok-soft); color: var(--ok); }
  .key-badge.missing { background: var(--bg3); color: var(--fg2); }
  .row-inline { display: flex; gap: 6px; align-items: center; }
  .toast {
    position: fixed; bottom: 12px; left: 50%; transform: translateX(-50%) translateY(20px);
    background: var(--bg3); border: 1px solid var(--accent); color: var(--fg);
    padding: 6px 14px; border-radius: 999px; font-size: 12px; opacity: 0; pointer-events: none;
    transition: opacity 0.2s, transform 0.2s; z-index: 999; box-shadow: 0 6px 20px rgba(0,0,0,0.35);
  }
  .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
  .toast.error { border-color: var(--danger); color: var(--danger); }
</style>
</head>
<body>
<div class="shell">
  <div class="header">
    <div class="header-row">
      <div class="brand">${icon("graphic_eq", 18)}<span>Read Aloud Studio</span></div>
      <div class="row-inline">
        <button id="auto-indicator" class="chip-btn chip-on">自动朗读: 开</button>
        <div id="status-badge" class="status-badge idle"><span class="idle-dot"></span><span>就绪</span></div>
      </div>
    </div>
    <div class="quick-bar">
      <button id="btn-play-latest" class="btn btn-primary">${icon("play_arrow")}<span>读最新回复</span></button>
      <button id="btn-play-clip" class="btn">${icon("content_paste")}<span>读剪贴板</span></button>
      <button id="btn-stop-top" class="btn">${icon("stop_circle")}<span>停止</span></button>
      <button id="btn-desktop-gui" class="btn">${icon("open_in_new")}<span>悬浮窗</span></button>
    </div>
  </div>

  <div class="tabs">
    <button class="tab-btn active" data-tab="replies">${icon("chat", 14)}<span>本对话回复</span></button>
    <button class="tab-btn" data-tab="settings">${icon("tune", 14)}<span>引擎与音色</span></button>
    <button class="tab-btn" data-tab="custom">${icon("edit_note", 14)}<span>自由朗读</span></button>
  </div>

  <div id="tab-replies" class="tab-panel active">
    <div class="toolbar">
      <select id="conv-select" aria-label="选择对话"></select>
      <button id="btn-refresh-replies" class="btn" title="刷新">${icon("refresh")}</button>
    </div>
    <div id="replies-list" class="replies-list"></div>
  </div>

  <div id="tab-settings" class="tab-panel">
    <div class="card">
      <div class="section-title">
        <span>语音引擎（默认 Edge 神经 · 免费最自然）</span>
        <button id="btn-preview-voice" class="btn btn-sm btn-primary">${icon("volume_up", 14)}<span>试听效果</span></button>
      </div>
      <div id="engine-grid" class="engine-grid"></div>
      <div>
        <div id="voice-label" style="font-size:11.5px;color:var(--fg2);margin-bottom:4px;">选择音色</div>
        <select id="voice-select"></select>
      </div>
    </div>

    <div class="card">
      <div class="section-title">语速与音高调节</div>
      <div class="slider-group">
        <div class="slider-head"><span>语速 (Speed)</span><span id="speed-val" class="slider-val">1.05x</span></div>
        <input id="speed-slider" type="range" min="0.5" max="2.0" step="0.05" value="1.05" />
        <div class="presets">
          <button class="preset-btn" data-speed-preset="0.85">0.85x 慢速</button>
          <button class="preset-btn" data-speed-preset="1.0">1.0x 标准</button>
          <button class="preset-btn" data-speed-preset="1.2">1.2x 轻快</button>
          <button class="preset-btn" data-speed-preset="1.5">1.5x 倍速</button>
        </div>
      </div>
      <div class="slider-group" style="margin-top:4px;">
        <div class="slider-head"><span>音高 (Pitch · Edge / OneCore / SAPI)</span><span id="pitch-val" class="slider-val">+0 Hz</span></div>
        <input id="pitch-slider" type="range" min="-50" max="50" step="1" value="0" />
        <div class="presets">
          <button class="preset-btn" data-pitch-preset="-15">-15Hz 低沉</button>
          <button class="preset-btn" data-pitch-preset="0">0Hz 标准</button>
          <button class="preset-btn" data-pitch-preset="12">+12Hz 清亮</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="section-title">朗读行为</div>
      <label class="toggle-row"><span>每轮回复结束后自动朗读</span><input id="chk-auto-read" type="checkbox" checked /></label>
      <label class="toggle-row"><span>发送新消息时自动打断上一段朗读</span><input id="chk-stop-turn" type="checkbox" checked /></label>
      <label class="toggle-row"><span>自动跳过大段代码块</span><input id="chk-skip-code" type="checkbox" checked /></label>
      <div class="toggle-row"><span>单次最大朗读字数（0 = 不限制）</span><input id="inp-max-chars" type="number" min="0" max="50000" step="100" style="width:96px;" value="0" /></div>
    </div>

    <div class="card">
      <div class="section-title"><span>官方 Gemini TTS 配置（可选 · 仅手动选 Gemini 时生效）</span><span id="gemini-key-status" class="key-badge missing">未配置</span></div>
      <div style="font-size:11px;color:var(--fg2);">消耗你自己的 Google AI Studio API Key 额度（云端生成，Auto 模式不会自动扣费）。</div>
      <input id="inp-gemini-key" type="password" placeholder="粘贴 GEMINI_API_KEY（本地保存，不回传模型）" />
      <input id="inp-gemini-style" type="text" placeholder="可选风格指令，如：用温和舒缓的播音腔朗读：" />
      <div class="row-inline" style="justify-content:flex-end;">
        <button id="btn-save-gemini" class="btn btn-sm btn-primary">保存 Gemini 配置</button>
      </div>
    </div>
  </div>

  <div id="tab-custom" class="tab-panel">
    <div class="card">
      <div class="section-title">输入或粘贴任意内容朗读</div>
      <textarea id="custom-text" rows="8" placeholder="在此粘贴任意文章、Markdown 或回复内容，点击下方按钮立即朗读…"></textarea>
      <div class="quick-bar">
        <button id="btn-speak-custom" class="btn btn-primary">${icon("play_arrow")}<span>朗读输入文本</span></button>
        <button id="btn-speak-clip-tab" class="btn">${icon("content_paste")}<span>朗读剪贴板</span></button>
        <button id="btn-stop-custom" class="btn">${icon("stop_circle")}<span>停止</span></button>
      </div>
    </div>
  </div>
</div>
<div id="toast" class="toast"></div>
<script type="module">${jsCode}</script>
</body>
</html>
`;

fs.writeFileSync(outHtml, html, "utf8");
console.log(`Built ${outHtml} (${(Buffer.byteLength(html, "utf8") / 1024).toFixed(1)} KB)`);
