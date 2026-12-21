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
  .shell {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    padding: 12px;
    gap: 10px;
  }
  .header {
    background: var(--bg2);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    font-size: 14px;
  }
  .status-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    padding: 3px 8px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--bg3);
    color: var(--fg2);
  }
  .status-badge.playing {
    background: var(--ok-soft);
    border-color: rgba(34, 197, 94, 0.4);
    color: var(--ok);
    font-weight: 600;
  }
  .idle-dot, .pulse-dot {
    width: 7px; height: 7px; border-radius: 50%; display: inline-block;
  }
  .idle-dot { background: var(--fg2); opacity: 0.6; }
  .pulse-dot {
    background: var(--ok);
    animation: pulse 1.2s infinite;
  }
  @keyframes pulse {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.45); opacity: 0.45; }
  }
  .quick-bar {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .btn {
    appearance: none;
    border: 1px solid var(--border);
    background: var(--bg3);
    color: var(--fg);
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: background 0.14s, border-color 0.14s, transform 0.08s;
  }
  .btn:hover { border-color: var(--accent); background: var(--accent-soft); }
  .btn:active { transform: translateY(1px); }
  .btn-sm { padding: 4px 9px; font-size: 11.5px; border-radius: 7px; }
  .btn-primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .btn-primary:hover { filter: brightness(1.08); background: var(--accent); }
  .btn-danger, .danger-active {
    background: var(--danger-soft);
    border-color: rgba(239, 68, 68, 0.5);
    color: var(--danger);
  }
  .btn-danger:hover, .danger-active:hover {
    background: var(--danger);
    color: #fff;
    border-color: var(--danger);
  }
  .chip-btn {
    border-radius: 999px;
    padding: 3px 9px;
    font-size: 11px;
    border: 1px solid var(--border);
    cursor: pointer;
    background: var(--bg3);
    color: var(--fg2);
  }
  .chip-on {
    background: var(--accent-soft);
    border-color: rgba(76, 139, 245, 0.45);
    color: var(--accent);
    font-weight: 600;
  }
  .tabs {
    display: flex;
    gap: 4px;
    background: var(--bg2);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 4px;
  }
  .tab-btn {
    flex: 1;
    border: none;
    background: transparent;
    color: var(--fg2);
    padding: 6px 8px;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }
  .tab-btn.active {
    background: var(--bg3);
    color: var(--fg);
    font-weight: 600;
  }
  .tab-panel { display: none; flex-direction: column; gap: 10px; }
  .tab-panel.active { display: flex; }

  .toolbar {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  select, input[type="text"], input[type="password"], input[type="number"], textarea {
    width: 100%;
    background: var(--bg2);
    color: var(--fg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 6px 9px;
    font-size: 12px;
    font-family: inherit;
    outline: none;
  }
  select:focus, input:focus, textarea:focus { border-color: var(--accent); }

  .replies-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .reply-card {
    background: var(--bg2);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 10px 11px;
    display: flex;
    flex-direction: column;
    gap: 5px;
    transition: border-color 0.15s;
  }
  .reply-card.is-playing {
    border-color: var(--ok);
    box-shadow: 0 0 0 1px rgba(34, 197, 94, 0.25);
  }
  .reply-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .reply-meta {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 11px;
    color: var(--fg2);
  }
  .turn-pill {
    background: var(--accent-soft);
    color: var(--accent);
    padding: 1px 6px;
    border-radius: 5px;
    font-weight: 600;
  }
  .reply-prompt {
    font-size: 11px;
    color: var(--fg2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .reply-preview {
    font-size: 12.5px;
    color: var(--fg);
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .empty-box {
    text-align: center;
    padding: 28px 16px;
    color: var(--fg2);
    background: var(--bg2);
    border: 1px dashed var(--border);
    border-radius: var(--radius);
  }

  .card {
    background: var(--bg2);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 11px 12px;
    display: flex;
    flex-direction: column;
    gap: 9px;
  }
  .section-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--fg);
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .engine-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
    gap: 6px;
  }
  .engine-card {
    text-align: left;
    background: var(--bg3);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 9px;
    cursor: pointer;
    color: var(--fg);
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .engine-card.active {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .engine-title {
    font-weight: 600;
    font-size: 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
  }
  .engine-desc {
    font-size: 10.5px;
    color: var(--fg2);
  }
  .mini-warn {
    font-size: 10px;
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(245, 158, 11, 0.2);
    color: #f59e0b;
  }

  .slider-group {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .slider-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
  }
  .slider-val {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    color: var(--accent);
  }
  input[type="range"] {
    width: 100%;
    accent-color: var(--accent);
    cursor: pointer;
  }
  .presets {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
  }
  .preset-btn {
    border: 1px solid var(--border);
    background: var(--bg3);
    color: var(--fg2);
    border-radius: 6px;
    padding: 2px 7px;
    font-size: 11px;
    cursor: pointer;
  }
  .preset-btn:hover { color: var(--fg); border-color: var(--accent); }

  .toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
  }
  .toggle-row input[type="checkbox"] {
    width: 16px; height: 16px; accent-color: var(--accent); cursor: pointer;
  }
  .key-badge {
    font-size: 10.5px;
    padding: 2px 7px;
    border-radius: 999px;
  }
  .key-badge.ok { background: var(--ok-soft); color: var(--ok); }
  .key-badge.missing { background: var(--bg3); color: var(--fg2); }
  .row-inline { display: flex; gap: 6px; align-items: center; }

  .toast {
    position: fixed;
    bottom: 12px;
    left: 50%;
    transform: translateX(-50%) translateY(20px);
    background: var(--bg3);
    border: 1px solid var(--accent);
    color: var(--fg);
    padding: 6px 14px;
    border-radius: 999px;
    font-size: 12px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s, transform 0.2s;
    z-index: 999;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
  }
  .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
  .toast.error { border-color: var(--danger); color: var(--danger); }
</style>
</head>
<body>
<div class="shell">
  <div class="header">
    <div class="header-row">
      <div class="brand">🔊 Read Aloud Studio</div>
      <div class="row-inline">
        <button id="auto-indicator" class="chip-btn chip-on">自动朗读: 开</button>
        <div id="status-badge" class="status-badge idle"><span class="idle-dot"></span><span>就绪</span></div>
      </div>
    </div>
    <div class="quick-bar">
      <button id="btn-play-latest" class="btn btn-primary">▶ 读最新回复</button>
      <button id="btn-play-clip" class="btn">📋 读剪贴板</button>
      <button id="btn-stop-top" class="btn">⏹ 停止</button>
      <button id="btn-desktop-gui" class="btn">🪟 悬浮窗</button>
    </div>
  </div>

  <div class="tabs">
    <button class="tab-btn active" data-tab="replies">💬 本对话回复</button>
    <button class="tab-btn" data-tab="settings">🎛 引擎与音色</button>
    <button class="tab-btn" data-tab="custom">📝 自由朗读</button>
  </div>

  <!-- TAB 1: REPLIES -->
  <div id="tab-replies" class="tab-panel active">
    <div class="toolbar">
      <select id="conv-select" aria-label="选择对话"></select>
      <button id="btn-refresh-replies" class="btn" title="刷新">🔄</button>
    </div>
    <div id="replies-list" class="replies-list"></div>
  </div>

  <!-- TAB 2: SETTINGS -->
  <div id="tab-settings" class="tab-panel">
    <div class="card">
      <div class="section-title">
        <span>语音引擎</span>
        <button id="btn-preview-voice" class="btn btn-sm btn-primary">🔊 试听当前效果</button>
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
        <div class="slider-head">
          <span>语速 (Speed)</span>
          <span id="speed-val" class="slider-val">1.00x</span>
        </div>
        <input id="speed-slider" type="range" min="0.5" max="2.0" step="0.05" value="1.0" />
        <div class="presets">
          <button class="preset-btn" data-speed-preset="0.8">0.8x 慢速</button>
          <button class="preset-btn" data-speed-preset="1.0">1.0x 标准</button>
          <button class="preset-btn" data-speed-preset="1.2">1.2x 轻快</button>
          <button class="preset-btn" data-speed-preset="1.5">1.5x 倍速</button>
        </div>
      </div>

      <div class="slider-group" style="margin-top:4px;">
        <div class="slider-head">
          <span>音高 (Pitch · Edge / SAPI 原生支持)</span>
          <span id="pitch-val" class="slider-val">+0 Hz</span>
        </div>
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
      <label class="toggle-row">
        <span>每轮回复结束后自动朗读</span>
        <input id="chk-auto-read" type="checkbox" checked />
      </label>
      <label class="toggle-row">
        <span>发送新消息时自动打断上一段朗读</span>
        <input id="chk-stop-turn" type="checkbox" checked />
      </label>
      <label class="toggle-row">
        <span>自动跳过大段代码块</span>
        <input id="chk-skip-code" type="checkbox" checked />
      </label>
      <div class="toggle-row">
        <span>单次最大朗读字数</span>
        <input id="inp-max-chars" type="number" min="100" max="20000" step="100" style="width:96px;" value="1500" />
      </div>
    </div>

    <div class="card">
      <div class="section-title">
        <span>官方 Gemini TTS 配置</span>
        <span id="gemini-key-status" class="key-badge missing">未配置</span>
      </div>
      <input id="inp-gemini-key" type="password" placeholder="粘贴 GEMINI_API_KEY（本地保存，不回传模型）" />
      <input id="inp-gemini-style" type="text" placeholder="可选风格指令，如：用温和舒缓的播音腔朗读：" />
      <div class="row-inline" style="justify-content:flex-end;">
        <button id="btn-save-gemini" class="btn btn-sm btn-primary">保存 Gemini 配置</button>
      </div>
    </div>
  </div>

  <!-- TAB 3: CUSTOM -->
  <div id="tab-custom" class="tab-panel">
    <div class="card">
      <div class="section-title">输入或粘贴任意内容朗读</div>
      <textarea id="custom-text" rows="8" placeholder="在此粘贴任意文章、Markdown 或回复内容，点击下方按钮立即朗读…"></textarea>
      <div class="quick-bar">
        <button id="btn-speak-custom" class="btn btn-primary">▶ 朗读输入文本</button>
        <button id="btn-speak-clip-tab" class="btn">📋 朗读剪贴板</button>
        <button id="btn-stop-custom" class="btn">⏹ 停止</button>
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
