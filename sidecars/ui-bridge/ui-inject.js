(() => {
  try {
    globalThis.__raUiInject?.dispose?.();
  } catch {}

  const BRIDGE_NAME = "__raHostBridge";
  const BRIDGE_NONCE = "__RA_BRIDGE_NONCE__";
  const STYLE_ID = "ra-ui-inject-style";

  const hostBridge = typeof globalThis[BRIDGE_NAME] === "function" ? globalThis[BRIDGE_NAME] : null;
  try {
    if (hostBridge) delete globalThis[BRIDGE_NAME];
  } catch {}

  const I18N = {
    "zh-CN": {
      title: "语音朗读",
      readReply: "朗读回复",
      stopReading: "停止朗读",
      readAloudMenu: "语音朗读",
      settings: "朗读设置",
      playLatest: "朗读最新回复",
      playClipboard: "朗读剪贴板",
      floatingWindow: "独立悬浮窗",
      engine: "引擎",
      voice: "音色",
      googleLang: "语言",
      preview: "试听当前音色",
      speed: "语速",
      pitch: "音高",
      reset: "点击重置",
      autoRead: "自动朗读回复",
      stopOnNewTurn: "新消息自动打断",
      skipSection: "朗读忽略",
      skipCodeBlocks: "代码块",
      skipInlineTech: "哈希与代码",
      skipUrlsAndPaths: "链接与路径",
      skipParentheticals: "括号内容",
      skipTables: "表格",
      uiLanguage: "界面语言",
      langAuto: "自动",
      auto: "自动",
      playing: "朗读中",
      systemDefault: "系统默认",
      omittedCode: " （此处省略一段代码） ",
      sampleText: "你好，这是语音朗读试听，当前音色与语速设置已生效。",
      hintGemini: "请先在侧边栏 Read Aloud 面板填写 GEMINI_API_KEY。",
      hintKokoro: "未检测到本地 Kokoro 模型，运行时将自动回退。",
      hintEdge: "未安装 edge-tts，运行时将自动回退到 OneCore。",
      errSave: "保存失败",
      errAction: "操作失败",
    },
    en: {
      title: "Read Aloud",
      readReply: "Read aloud",
      stopReading: "Stop reading",
      readAloudMenu: "Read Aloud",
      settings: "Read Aloud settings",
      playLatest: "Read latest reply",
      playClipboard: "Read clipboard",
      floatingWindow: "Floating window",
      engine: "Engine",
      voice: "Voice",
      googleLang: "Language",
      preview: "Preview voice",
      speed: "Speed",
      pitch: "Pitch",
      reset: "Click to reset",
      autoRead: "Auto-read replies",
      stopOnNewTurn: "Interrupt on send",
      skipSection: "Skip when reading",
      skipCodeBlocks: "Code blocks",
      skipInlineTech: "Hashes & code",
      skipUrlsAndPaths: "URLs & paths",
      skipParentheticals: "Parentheses",
      skipTables: "Tables",
      uiLanguage: "Language",
      langAuto: "Auto",
      auto: "Auto",
      playing: "Playing",
      systemDefault: "System default",
      omittedCode: " (code block omitted) ",
      sampleText: "Hello, this is a Read Aloud voice preview with your current speed settings.",
      hintGemini: "Set GEMINI_API_KEY in the Read Aloud side pane first.",
      hintKokoro: "Local Kokoro model not found; will fall back automatically.",
      hintEdge: "edge-tts is not installed; will fall back to OneCore.",
      errSave: "Failed to save",
      errAction: "Action failed",
    },
  };

  const ENGINES = ["auto", "edge", "onecore", "kokoro", "gemini", "google", "sapi"];
  const ENGINE_NAMES = {
    edge: "Edge",
    onecore: "OneCore",
    kokoro: "Kokoro",
    gemini: "Gemini",
    google: "Google",
    sapi: "SAPI",
  };
  const PITCH_ENGINES = new Set(["edge", "onecore", "sapi"]);

  const ICON_PATHS = {
    volume_up:
      "M560-131v-82q90-26 145-100t55-168q0-94-55-168T560-749v-82q124 28 202 125.5T840-481q0 127-78 224.5T560-131ZM120-360v-240h160l200-200v640L280-360H120Zm440 40v-322q47 22 73.5 66t26.5 96q0 51-26.5 94.5T560-320ZM400-606l-86 86H200v80h114l86 86v-252Z",
    stop_circle:
      "M320-320h320v-320H320v320ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z",
    play_circle:
      "m380-300 280-180-280-180v360ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z",
    graphic_eq:
      "M280-240v-480h80v480h-80Zm160 160v-800h80v800h-80ZM120-400v-160h80v160h-80Zm480 160v-480h80v480h-80Zm160-160v-160h80v160h-80Z",
    content_paste:
      "M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h167q11-35 43-57.5t70-22.5q40 0 71.5 22.5T594-840h166q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560h-80v120H280v-120h-80v560Zm280-560q17 0 28.5-11.5T520-800q0-17-11.5-28.5T480-840q-17 0-28.5 11.5T440-800q0 17 11.5 28.5T480-760Z",
    open_in_new:
      "M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h280v80H200v560h560v-280h80v280q0 33-23.5 56.5T760-120H200Zm188-212-56-56 372-372H560v-80h280v280h-80v-144L388-332Z",
    chevron_down:
      "M480-344 240-584l56-56 184 184 184-184 56 56-240 240Z",
  };

  let reqSeq = 1;
  const pending = new Map();
  let disposed = false;
  let scanTimer = null;
  let popoverEl = null;
  let popoverAnchor = null;
  let noticeText = "";
  let tooltipEl = null;
  let tooltipTimer = null;
  let tooltipOwner = null;
  let configLockUntil = 0;

  const state = {
    playing: false,
    replyKey: "",
    effectiveEngine: "edge",
    resolvedLanguage: "",
    kokoroAvailable: false,
    edgeAvailable: true,
    geminiApiKeyConfigured: false,
    config: {
      language: "auto",
      autoRead: true,
      stopOnNewTurn: true,
      skipCodeBlocks: true,
      skipInlineTech: true,
      skipUrlsAndPaths: true,
      skipParentheticals: false,
      skipTables: false,
      engine: "auto",
      edgeVoice: "zh-CN-XiaoxiaoNeural",
      onecoreVoice: "Microsoft Yaoyao",
      kokoroVoice: "45",
      geminiVoice: "Kore",
      googleLang: "auto",
      sapiVoice: "",
      speed: 1.05,
      pitch: 0,
      maxChars: 0,
    },
    voices: { edge: [], onecore: [], kokoro: [], gemini: [], google: [], sapi: [] },
  };

  function currentLang() {
    const cfgLang = String(state.config.language || "auto").toLowerCase();
    if (cfgLang.startsWith("zh")) return "zh-CN";
    if (cfgLang.startsWith("en")) return "en";
    const docLang = String(document.documentElement.lang || "").toLowerCase();
    if (docLang.startsWith("zh")) return "zh-CN";
    const navLang = String(navigator.language || "").toLowerCase();
    if (navLang.startsWith("zh")) return "zh-CN";
    if (state.resolvedLanguage) return state.resolvedLanguage;
    return "en";
  }

  function t(key) {
    const lang = currentLang();
    return I18N[lang]?.[key] || I18N.en[key] || key;
  }

  function engineLabel(id) {
    return id === "auto" ? t("auto") : ENGINE_NAMES[id] || id;
  }

  function voiceDisplayLabel(v) {
    if (currentLang() === "en" && v.labelEn) return v.labelEn;
    return v.label || v.id;
  }

  function rpc(method, params = {}) {
    return new Promise((resolve, reject) => {
      const fn = hostBridge || (typeof globalThis[BRIDGE_NAME] === "function" ? globalThis[BRIDGE_NAME] : null);
      if (typeof fn !== "function") {
        reject(new Error("Read Aloud host bridge unavailable"));
        return;
      }
      const id = reqSeq++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("RPC timeout"));
      }, 10000);
      pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      fn(JSON.stringify({ id, nonce: BRIDGE_NONCE, method, params }));
    });
  }

  function onReply(id, payload) {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    p.resolve(payload);
  }

  function el(tag, className, attrs = {}) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "text") node.textContent = v;
      else if (k === "tip") {
        node.dataset.raTip = String(v);
        node.setAttribute("aria-label", String(v));
      } else {
        node.setAttribute(k, String(v));
      }
    }
    return node;
  }

  function gIcon(name, size = 16) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "ra-ico");
    svg.setAttribute("viewBox", "0 -960 960 960");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    svg.dataset.raIcon = name;
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", ICON_PATHS[name] || ICON_PATHS.volume_up);
    svg.appendChild(p);
    return svg;
  }

  function setIcon(container, name) {
    const svg = container.querySelector("svg.ra-ico");
    if (!svg || svg.dataset.raIcon === name) return;
    svg.dataset.raIcon = name;
    const p = svg.querySelector("path");
    if (p) p.setAttribute("d", ICON_PATHS[name] || ICON_PATHS.volume_up);
  }

  // Native Antigravity-style floating tooltip (replaces browser title tooltips)
  function hideTooltip() {
    clearTimeout(tooltipTimer);
    tooltipTimer = null;
    tooltipOwner = null;
    if (tooltipEl) {
      tooltipEl.classList.remove("ra-tip-show");
    }
  }

  function showTooltip(target) {
    const text = target?.dataset?.raTip;
    if (!text || !target.isConnected) return;
    if (!tooltipEl) {
      tooltipEl = el("div", "ra-tooltip", { "data-ra-root": "tooltip", role: "tooltip" });
      document.body.appendChild(tooltipEl);
    }
    tooltipEl.textContent = text;
    tooltipEl.classList.remove("ra-tip-show");
    tooltipEl.style.left = "-9999px";
    tooltipEl.style.top = "-9999px";

    const r = target.getBoundingClientRect();
    const tr = tooltipEl.getBoundingClientRect();
    const gap = 7;
    let left = r.left + r.width / 2 - tr.width / 2;
    left = Math.max(8, Math.min(window.innerWidth - tr.width - 8, left));
    let top = r.top - tr.height - gap;
    if (top < 8) top = r.bottom + gap;

    tooltipEl.style.left = `${Math.round(left)}px`;
    tooltipEl.style.top = `${Math.round(top)}px`;
    requestAnimationFrame(() => {
      if (tooltipOwner === target && tooltipEl) {
        tooltipEl.classList.add("ra-tip-show");
      }
    });
  }

  function onPointerOver(evt) {
    const target = evt.target?.closest?.("[data-ra-tip]");
    if (!target || target === tooltipOwner) return;
    hideTooltip();
    tooltipOwner = target;
    tooltipTimer = setTimeout(() => showTooltip(target), 180);
  }

  function onPointerOut(evt) {
    if (!tooltipOwner) return;
    const related = evt.relatedTarget?.closest?.("[data-ra-tip]");
    if (related !== tooltipOwner) hideTooltip();
  }

  function injectStyles() {
    document.getElementById(STYLE_ID)?.remove();
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .ra-ico {
        display: block;
        flex-shrink: 0;
        pointer-events: none;
      }
      .ra-reply-btn {
        appearance: none;
        border: none;
        background: transparent;
        color: var(--muted-foreground, currentColor);
        width: 24px;
        height: 24px;
        padding: 0;
        border-radius: 9999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        overflow: hidden;
        transition: background-color 0.14s ease, color 0.14s ease;
        flex-shrink: 0;
      }
      .ra-reply-btn:hover {
        color: var(--foreground, currentColor);
        background: color-mix(in srgb, var(--foreground, currentColor) 8%, transparent);
      }
      .ra-reply-btn.ra-playing {
        color: var(--primary, #4c8bf5);
        background: color-mix(in srgb, var(--primary, #4c8bf5) 14%, transparent);
      }
      .ra-reply-btn.ra-playing .ra-ico {
        animation: raPulse 1.5s ease-in-out infinite;
      }
      @keyframes raPulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.45; }
      }
      .ra-composer-pill {
        display: inline-flex;
        align-items: center;
        height: 28px;
        border-radius: 9999px;
        margin-left: 2px;
        color: var(--muted-foreground, currentColor);
        transition: background-color 0.14s ease, color 0.14s ease;
        flex-shrink: 0;
      }
      .ra-composer-pill.ra-playing {
        color: var(--primary, #4c8bf5);
        background: color-mix(in srgb, var(--primary, #4c8bf5) 13%, transparent);
      }
      .ra-pill-trigger {
        appearance: none;
        border: none;
        background: transparent;
        color: inherit;
        height: 28px;
        padding: 0 6px 0 8px;
        border-radius: 9999px;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        cursor: pointer;
        transition: background-color 0.14s ease, color 0.14s ease;
      }
      .ra-pill-trigger:hover {
        color: var(--foreground, currentColor);
        background: color-mix(in srgb, var(--foreground, currentColor) 8%, transparent);
      }
      .ra-composer-pill.ra-playing .ra-pill-trigger {
        padding: 0 7px 0 4px;
      }
      .ra-composer-pill.ra-playing .ra-pill-trigger:hover {
        color: var(--primary, #4c8bf5);
        background: color-mix(in srgb, var(--primary, #4c8bf5) 12%, transparent);
      }
      .ra-pill-stop {
        appearance: none;
        border: none;
        background: transparent;
        color: inherit;
        width: 28px;
        height: 28px;
        padding: 0;
        border-radius: 9999px;
        display: none;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background-color 0.14s ease;
      }
      .ra-composer-pill.ra-playing .ra-pill-stop {
        display: inline-flex;
      }
      .ra-pill-stop:hover {
        background: color-mix(in srgb, var(--primary, #4c8bf5) 16%, transparent);
      }
      .ra-composer-pill.ra-playing .ra-pill-stop .ra-ico {
        animation: raPulse 1.5s ease-in-out infinite;
      }
      .ra-composer-pill.ra-playing .ra-pill-vol {
        display: none;
      }
      .ra-tooltip {
        position: fixed;
        z-index: 2147483600;
        pointer-events: none;
        padding: 4px 8px;
        border-radius: 6px;
        font-size: 11.5px;
        font-weight: 500;
        line-height: 1.3;
        white-space: nowrap;
        background: var(--foreground, #eef1f6);
        color: var(--background, #14161a);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.24);
        opacity: 0;
        transform: translateY(2px);
        transition: opacity 0.12s ease, transform 0.12s ease;
      }
      .ra-tooltip.ra-tip-show {
        opacity: 1;
        transform: translateY(0);
      }
      .ra-popover {
        position: fixed;
        z-index: 2147483000;
        width: 312px;
        max-height: calc(100vh - 24px);
        overflow-y: auto;
        background: var(--card, var(--background, #1b1e24));
        color: var(--foreground, #eceff4);
        border: 1px solid var(--card-border, var(--border, rgba(148, 163, 184, 0.2)));
        border-radius: 16px;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3);
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        font-family: inherit;
        font-size: 12.5px;
      }
      .ra-pop-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .ra-pop-brand {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-weight: 600;
        font-size: 13px;
        min-width: 0;
      }
      .ra-pop-brand .ra-ico {
        color: var(--muted-foreground, currentColor);
      }
      .ra-status-dot {
        width: 6px;
        height: 6px;
        border-radius: 9999px;
        background: var(--primary, #4c8bf5);
        animation: raPulse 1.4s ease-in-out infinite;
      }
      .ra-head-actions {
        display: inline-flex;
        align-items: center;
        gap: 2px;
      }
      .ra-icon-btn {
        appearance: none;
        border: none;
        background: transparent;
        color: var(--muted-foreground, currentColor);
        width: 28px;
        height: 28px;
        padding: 0;
        border-radius: 9999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background-color 0.14s ease, color 0.14s ease;
        flex-shrink: 0;
      }
      .ra-icon-btn:hover {
        color: var(--foreground, currentColor);
        background: color-mix(in srgb, var(--foreground, currentColor) 8%, transparent);
      }
      .ra-icon-btn.ra-danger-on {
        color: var(--error, #ef4444);
        background: color-mix(in srgb, var(--error, #ef4444) 12%, transparent);
      }
      .ra-divider {
        height: 1px;
        background: var(--card-border, var(--border, rgba(148, 163, 184, 0.16)));
        margin: -2px 0;
      }
      .ra-section {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .ra-label-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 11.5px;
        color: var(--muted-foreground, #9aa4b2);
      }
      .ra-val-btn {
        appearance: none;
        border: none;
        background: transparent;
        color: var(--foreground, #eceff4);
        font-size: 11.5px;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        padding: 1px 5px;
        border-radius: 6px;
        cursor: pointer;
      }
      .ra-val-btn:hover {
        background: color-mix(in srgb, var(--foreground, currentColor) 8%, transparent);
      }
      .ra-chip-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .ra-chip {
        appearance: none;
        border: 1px solid var(--border, rgba(148, 163, 184, 0.22));
        background: transparent;
        color: var(--muted-foreground, #9aa4b2);
        border-radius: 9999px;
        padding: 4px 10px;
        font-size: 11.5px;
        font-weight: 500;
        line-height: 1.2;
        cursor: pointer;
        transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
      }
      .ra-chip:hover {
        color: var(--foreground, #eceff4);
        background: color-mix(in srgb, var(--foreground, currentColor) 6%, transparent);
      }
      .ra-chip.ra-active {
        background: var(--primary, #4c8bf5);
        border-color: var(--primary, #4c8bf5);
        color: var(--primary-foreground, #ffffff);
      }
      .ra-hint {
        font-size: 11.5px;
        color: var(--warning, #f59e0b);
        background: color-mix(in srgb, var(--warning, #f59e0b) 10%, transparent);
        border-radius: 8px;
        padding: 6px 9px;
        line-height: 1.4;
      }
      .ra-voice-row {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .ra-select {
        flex: 1;
        min-width: 0;
        background: var(--background, #14161a);
        color: var(--foreground, #eceff4);
        border: 1px solid var(--border, rgba(148, 163, 184, 0.22));
        border-radius: 8px;
        padding: 5px 8px;
        font-size: 12px;
        font-family: inherit;
        outline: none;
      }
      .ra-select:focus {
        border-color: var(--primary, #4c8bf5);
      }
      .ra-range {
        -webkit-appearance: none;
        appearance: none;
        width: 100%;
        height: 4px;
        border-radius: 9999px;
        background: color-mix(in srgb, var(--foreground, currentColor) 16%, transparent);
        outline: none;
        cursor: pointer;
      }
      .ra-range::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 14px;
        height: 14px;
        border-radius: 9999px;
        background: var(--primary, #4c8bf5);
        cursor: pointer;
        border: none;
      }
      .ra-switch-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ra-switch-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        font-size: 12px;
        color: var(--foreground, #eceff4);
        cursor: pointer;
      }
      .ra-switch {
        position: relative;
        width: 32px;
        height: 18px;
        flex-shrink: 0;
      }
      .ra-switch input {
        opacity: 0;
        width: 0;
        height: 0;
        position: absolute;
      }
      .ra-switch-track {
        position: absolute;
        inset: 0;
        border-radius: 9999px;
        background: color-mix(in srgb, var(--foreground, currentColor) 22%, transparent);
        transition: background-color 0.16s ease;
      }
      .ra-switch-track::after {
        content: "";
        position: absolute;
        top: 2px;
        left: 2px;
        width: 14px;
        height: 14px;
        border-radius: 9999px;
        background: var(--background, #ffffff);
        transition: transform 0.16s ease;
      }
      .ra-switch input:checked + .ra-switch-track {
        background: var(--primary, #4c8bf5);
      }
      .ra-switch input:checked + .ra-switch-track::after {
        transform: translateX(14px);
      }
      .ra-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 11.5px;
        color: var(--muted-foreground, #9aa4b2);
      }
      .ra-seg {
        display: inline-flex;
        gap: 2px;
        padding: 2px;
        border-radius: 9999px;
        background: color-mix(in srgb, var(--foreground, currentColor) 6%, transparent);
      }
      .ra-seg-btn {
        appearance: none;
        border: none;
        background: transparent;
        color: var(--muted-foreground, #9aa4b2);
        border-radius: 9999px;
        padding: 2px 8px;
        font-size: 11px;
        cursor: pointer;
      }
      .ra-seg-btn.ra-active {
        background: var(--background, #14161a);
        color: var(--foreground, #eceff4);
        font-weight: 500;
      }
    `;
    document.head.appendChild(style);
  }

  function isExcludedButton(btn, ownerResponse) {
    if (!btn) return true;
    if (btn.closest("[data-ra-root],[data-agy-powertools-root],[data-markdown-root],[data-testid='user-input-step']")) {
      return true;
    }
    const owner = btn.closest("[data-testid='agent-response']");
    return Boolean(owner && owner !== ownerResponse);
  }

  function buttonRoleRank(btn) {
    const attrs = [
      btn.getAttribute("aria-label"),
      btn.getAttribute("data-agy-original-aria-label"),
      btn.getAttribute("title"),
      btn.getAttribute("data-agy-original-title"),
    ];
    for (const v of attrs) {
      const s = String(v || "").trim();
      if (/^(?:Copy|复制|複製)$/i.test(s)) return 3;
      if (/^(?:Good response|Bad response|有帮助|无帮助|有幫助|無幫助)$/i.test(s)) return 2;
    }
    if (/copy/i.test(String(btn.getAttribute("data-testid") || ""))) return 3;
    const iconTexts = [...btn.querySelectorAll("span,i")].map((n) => (n.textContent || "").trim());
    if (iconTexts.some((t) => t === "content_copy")) return 3;
    if (iconTexts.some((t) => t === "thumb_up" || t === "thumb_down")) return 2;
    return 0;
  }

  function findCopyAnchorForResponse(response) {
    const containers = [];
    const turnContent = response.closest("[data-turn-content]");
    if (turnContent && turnContent.querySelectorAll("[data-testid='agent-response']").length <= 1) {
      containers.push(turnContent);
    }
    let cur = response;
    for (let i = 0; i < 6 && cur; i++, cur = cur.parentElement) {
      if (cur === document.body || cur === document.documentElement) break;
      if (cur.matches?.("[data-testid='conversation-view'],.surface-composer-card")) break;
      if (cur.querySelector?.("[data-testid='agent-input-box'],[data-testid='model-selector-trigger']")) break;
      if (cur.querySelectorAll("[data-testid='agent-response']").length > 1) break;
      if (!containers.includes(cur)) containers.push(cur);
    }

    let fallbackThumb = null;
    for (const box of containers) {
      const btns = [...box.querySelectorAll("button,[role='button']")].filter((b) => !isExcludedButton(b, response));
      for (const b of btns) {
        const r = buttonRoleRank(b);
        if (r === 3) return b;
        if (r === 2 && !fallbackThumb) fallbackThumb = b;
      }
    }
    return fallbackThumb;
  }

  function extractReplyText(response) {
    const target = response.querySelector("[data-testid='planner-response-text']") || response;
    const clone = target.cloneNode(true);
    const removeSel = [
      "[data-ra-root]",
      "[data-agy-powertools-root]",
      "[data-testid='worked-for-collapsible']",
      ".sr-only",
      "[class*='sr-only']",
      ".visually-hidden",
      "[aria-hidden='true']",
      "[hidden]",
      "style",
      "script",
      "noscript",
      ".google-symbols",
      "button",
      "svg",
      ...(state.config.skipCodeBlocks ? ["pre"] : []),
      ...(state.config.skipTables ? ["table"] : []),
    ].join(",");
    for (const n of clone.querySelectorAll(removeSel)) {
      if (n.tagName === "PRE") {
        n.replaceWith(document.createTextNode(t("omittedCode")));
      } else {
        n.remove();
      }
    }
    // Preserve inline <code> boundaries as backticks so tts_engine filters hashes/flags/vars identically
    for (const codeEl of clone.querySelectorAll("code")) {
      const raw = (codeEl.textContent || "").trim();
      codeEl.replaceWith(document.createTextNode(raw ? `\`${raw}\`` : ""));
    }
    let text = (clone.innerText || clone.textContent || "").replace(/\s+\n/g, "\n").trim();
    text = text.replace(/^(?:助手回复|模型回复|助手|Assistant(?:\s+response|\s+reply)?|Model(?:\s+response)?)(?:\s*[:：]\s*|\s+|$)/i, "");
    return text.trim();
  }

  function matchSiblingButtonMetrics(btn, siblingBtn) {
    const rect = siblingBtn.getBoundingClientRect();
    if (rect.width >= 18 && rect.width <= 34) {
      const size = Math.round(rect.width);
      btn.style.width = `${size}px`;
      btn.style.height = `${Math.round(rect.height || size)}px`;
    }
    const sibIcon = siblingBtn.querySelector("svg") || siblingBtn.querySelector(".google-symbols, [class*='icon']");
    const svg = btn.querySelector("svg.ra-ico");
    if (sibIcon && svg) {
      const ir = sibIcon.getBoundingClientRect();
      if (ir.width >= 11 && ir.width <= 18) {
        const icoSize = Math.round(ir.width);
        svg.setAttribute("width", String(icoSize));
        svg.setAttribute("height", String(icoSize));
      }
    }
  }

  function makeReplyKey(text) {
    let h = 2166136261;
    const sample = text.slice(0, 120) + "|" + text.length;
    for (let i = 0; i < sample.length; i++) {
      h ^= sample.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return "rk_" + (h >>> 0).toString(36);
  }

  function syncReplyButtons() {
    const responses = document.querySelectorAll("[data-testid='agent-response']");
    for (const response of responses) {
      if (!response.isConnected) continue;
      if (response.__raBtn && response.__raBtn.isConnected) continue;

      const copyBtn = findCopyAnchorForResponse(response);
      if (!copyBtn || !copyBtn.parentElement) continue;
      const row = copyBtn.parentElement;

      let btn = row.querySelector("button[data-ra-root='reply-btn']");
      if (!btn) {
        btn = el("button", "ra-reply-btn", {
          type: "button",
          "data-ra-root": "reply-btn",
          tip: t("readReply"),
        });
        btn.appendChild(gIcon("volume_up", 14));
        matchSiblingButtonMetrics(btn, copyBtn);
        btn.addEventListener("click", async (evt) => {
          evt.preventDefault();
          evt.stopPropagation();
          hideTooltip();
          const txt = extractReplyText(response);
          if (!txt) return;
          const rk = makeReplyKey(txt);
          btn.dataset.raReplyKey = rk;
          if (state.playing && state.replyKey === rk) {
            try { await rpc("stop"); } catch {}
            state.playing = false;
            state.replyKey = "";
            updatePlayingIndicators();
            return;
          }
          const prevPlaying = state.playing;
          const prevKey = state.replyKey;
          state.playing = true;
          state.replyKey = rk;
          updatePlayingIndicators();
          try {
            const res = await rpc("speak", { text: txt, replyKey: rk });
            if (!res || res.ok === false) {
              state.playing = prevPlaying;
              state.replyKey = prevKey;
              updatePlayingIndicators();
            }
          } catch {
            state.playing = prevPlaying;
            state.replyKey = prevKey;
            updatePlayingIndicators();
          }
        });
        copyBtn.insertAdjacentElement("afterend", btn);
      }
      response.__raBtn = btn;
    }
  }

  function syncComposerButtons() {
    for (const modelBtn of document.querySelectorAll("[data-testid='model-selector-trigger']")) {
      const card = modelBtn.closest(".surface-composer-card");
      if (!card) continue;

      let anchor = modelBtn;
      while (anchor.parentElement && anchor.parentElement !== card && getComputedStyle(anchor.parentElement).display !== "flex") {
        anchor = anchor.parentElement;
      }
      const row = anchor.parentElement;
      if (!row || row.querySelector("[data-ra-root='composer-pill']")) continue;

      const pill = el("div", "ra-composer-pill", { "data-ra-root": "composer-pill" });

      const stopBtn = el("button", "ra-pill-stop", {
        type: "button",
        "data-ra-role": "comp-stop",
        tip: t("stopReading"),
      });
      stopBtn.appendChild(gIcon("stop_circle", 16));
      stopBtn.addEventListener("click", async (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        hideTooltip();
        try { await rpc("stop"); } catch {}
        state.playing = false;
        state.replyKey = "";
        updatePlayingIndicators();
      });

      const menuBtn = el("button", "ra-pill-trigger", {
        type: "button",
        "data-ra-role": "comp-menu",
        tip: t("readAloudMenu"),
      });
      const volIco = gIcon("volume_up", 16);
      volIco.classList.add("ra-pill-vol");
      menuBtn.appendChild(volIco);
      menuBtn.appendChild(gIcon("chevron_down", 14));
      menuBtn.addEventListener("click", (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        hideTooltip();
        togglePopover(pill);
      });

      pill.appendChild(stopBtn);
      pill.appendChild(menuBtn);
      anchor.insertAdjacentElement("afterend", pill);
    }
  }

  function closePopover() {
    hideTooltip();
    if (popoverEl) {
      popoverEl.remove();
      popoverEl = null;
      popoverAnchor = null;
      noticeText = "";
    }
  }

  function applyStatePayload(data) {
    if (!data || typeof data !== "object") return;
    if (data.effectiveEngine) state.effectiveEngine = data.effectiveEngine;
    if (data.resolvedLanguage) state.resolvedLanguage = data.resolvedLanguage;
    if (typeof data.kokoroAvailable === "boolean") state.kokoroAvailable = data.kokoroAvailable;
    if (typeof data.edgeAvailable === "boolean") state.edgeAvailable = data.edgeAvailable;
    if (typeof data.geminiApiKeyConfigured === "boolean") state.geminiApiKeyConfigured = data.geminiApiKeyConfigured;
    if (data.playback) {
      state.playing = Boolean(data.playback.playing);
      state.replyKey = data.playback.replyKey || "";
    }
    if (data.config) state.config = { ...state.config, ...data.config };
    if (data.voices) state.voices = { ...state.voices, ...data.voices };
  }

  function activeEngineId() {
    return state.config.engine === "auto" ? state.effectiveEngine : state.config.engine;
  }

  function currentVoiceMeta() {
    const activeEng = activeEngineId();
    if (activeEng === "edge") {
      return { label: t("voice"), key: "edgeVoice", list: state.voices.edge || [], val: String(state.config.edgeVoice || "zh-CN-XiaoxiaoNeural") };
    }
    if (activeEng === "onecore") {
      return { label: t("voice"), key: "onecoreVoice", list: state.voices.onecore || [], val: String(state.config.onecoreVoice || "Microsoft Yaoyao") };
    }
    if (activeEng === "kokoro") {
      return { label: t("voice"), key: "kokoroVoice", list: state.voices.kokoro || [], val: String(state.config.kokoroVoice || "45") };
    }
    if (activeEng === "gemini") {
      return { label: t("voice"), key: "geminiVoice", list: state.voices.gemini || [], val: String(state.config.geminiVoice || "Kore") };
    }
    if (activeEng === "google") {
      return { label: t("googleLang"), key: "googleLang", list: state.voices.google || [], val: String(state.config.googleLang || "auto") };
    }
    return {
      label: t("voice"),
      key: "sapiVoice",
      list: [{ id: "", label: t("systemDefault") }, ...(state.voices.sapi || [])],
      val: String(state.config.sapiVoice || ""),
    };
  }

  function engineHintText() {
    const eng = state.config.engine;
    if (eng === "gemini" && !state.geminiApiKeyConfigured) return t("hintGemini");
    if (eng === "kokoro" && !state.kokoroAvailable) return t("hintKokoro");
    if (eng === "edge" && !state.edgeAvailable) return t("hintEdge");
    return noticeText;
  }

  async function savePatch(patch) {
    configLockUntil = Date.now() + 2500;
    state.config = { ...state.config, ...patch };
    const res = await rpc("updateConfig", { patch }).catch((err) => ({ ok: false, error: err.message }));
    if (res && res.ok !== false) {
      noticeText = "";
      applyStatePayload(res);
    } else if (res?.error) {
      noticeText = `${t("errSave")}: ${res.error}`;
    }
    updatePlayingIndicators();
    if (popoverEl && popoverAnchor) renderPopoverContents();
  }

  async function runAction(method, params = {}) {
    try {
      const res = await rpc(method, params);
      if (res && res.ok === false && res.error) {
        noticeText = res.error;
        if (popoverEl) renderPopoverContents();
      } else {
        noticeText = "";
      }
    } catch (err) {
      noticeText = `${t("errAction")}: ${err.message}`;
      if (popoverEl) renderPopoverContents();
    }
  }

  function renderPopoverContents() {
    if (!popoverEl) return;
    popoverEl.replaceChildren();

    // Header + compact circular icon toolbar
    const head = el("div", "ra-pop-head");
    const brand = el("div", "ra-pop-brand");
    brand.appendChild(gIcon("graphic_eq", 16));
    brand.appendChild(el("span", "", { text: t("title") }));
    if (state.playing) brand.appendChild(el("span", "ra-status-dot"));

    const actions = el("div", "ra-head-actions");
    const mkIconAct = (icon, tipKey, extraCls, onClick) => {
      const b = el("button", `ra-icon-btn ${extraCls}`.trim(), { type: "button", tip: t(tipKey) });
      b.appendChild(gIcon(icon, 16));
      b.addEventListener("click", (evt) => {
        evt.stopPropagation();
        hideTooltip();
        onClick();
      });
      return b;
    };
    actions.appendChild(mkIconAct("play_circle", "playLatest", "", () => void runAction("latest")));
    actions.appendChild(mkIconAct("content_paste", "playClipboard", "", () => void runAction("clipboard")));
    actions.appendChild(mkIconAct("stop_circle", "stopReading", state.playing ? "ra-danger-on" : "", () => void runAction("stop")));
    actions.appendChild(mkIconAct("open_in_new", "floatingWindow", "", () => void runAction("openGui")));

    head.append(brand, actions);
    popoverEl.appendChild(head);
    popoverEl.appendChild(el("div", "ra-divider"));

    // Engine selector
    const engSec = el("div", "ra-section");
    const engLabel = el("div", "ra-label-row");
    engLabel.appendChild(el("span", "", { text: t("engine") }));
    if (state.config.engine === "auto") {
      engLabel.appendChild(el("span", "", { text: engineLabel(state.effectiveEngine) }));
    }
    const chips = el("div", "ra-chip-grid");
    for (const id of ENGINES) {
      const b = el("button", `ra-chip ${state.config.engine === id ? "ra-active" : ""}`, {
        type: "button",
        text: engineLabel(id),
      });
      b.addEventListener("click", () => void savePatch({ engine: id }));
      chips.appendChild(b);
    }
    engSec.append(engLabel, chips);
    popoverEl.appendChild(engSec);

    const hint = engineHintText();
    if (hint) popoverEl.appendChild(el("div", "ra-hint", { text: hint }));

    // Voice selector + inline preview button
    const vm = currentVoiceMeta();
    const voiceSec = el("div", "ra-section");
    voiceSec.appendChild(el("div", "ra-label-row", { text: vm.label }));
    const voiceRow = el("div", "ra-voice-row");
    const sel = el("select", "ra-select");
    for (const v of vm.list) {
      const o = document.createElement("option");
      o.value = v.id;
      o.textContent = voiceDisplayLabel(v);
      if (v.id === vm.val) o.selected = true;
      sel.appendChild(o);
    }
    sel.addEventListener("change", () => void savePatch({ [vm.key]: sel.value }));
    const prevBtn = mkIconAct("volume_up", "preview", "", () => {
      void runAction("speak", { text: t("sampleText") });
    });
    voiceRow.append(sel, prevBtn);
    voiceSec.appendChild(voiceRow);
    popoverEl.appendChild(voiceSec);

    // Speed slider
    const spSec = el("div", "ra-section");
    const spHead = el("div", "ra-label-row");
    spHead.appendChild(el("span", "", { text: t("speed") }));
    const curSpeed = Number(state.config.speed || 1);
    const spVal = el("button", "ra-val-btn", { type: "button", text: `${curSpeed.toFixed(2)}x`, tip: t("reset") });
    spVal.addEventListener("click", () => void savePatch({ speed: 1.0 }));
    spHead.appendChild(spVal);
    const spRange = el("input", "ra-range", {
      type: "range", min: "0.5", max: "2.0", step: "0.05", value: String(curSpeed),
    });
    spRange.addEventListener("input", () => { spVal.textContent = `${Number(spRange.value).toFixed(2)}x`; });
    spRange.addEventListener("change", () => void savePatch({ speed: Number(spRange.value) }));
    spSec.append(spHead, spRange);
    popoverEl.appendChild(spSec);

    // Pitch slider (shown only when active engine supports pitch)
    if (PITCH_ENGINES.has(activeEngineId())) {
      const ptSec = el("div", "ra-section");
      const ptHead = el("div", "ra-label-row");
      ptHead.appendChild(el("span", "", { text: t("pitch") }));
      const curPitch = Number(state.config.pitch || 0);
      const ptVal = el("button", "ra-val-btn", {
        type: "button",
        text: `${curPitch >= 0 ? "+" : ""}${curPitch} Hz`,
        tip: t("reset"),
      });
      ptVal.addEventListener("click", () => void savePatch({ pitch: 0 }));
      ptHead.appendChild(ptVal);
      const ptRange = el("input", "ra-range", {
        type: "range", min: "-50", max: "50", step: "1", value: String(curPitch),
      });
      ptRange.addEventListener("input", () => {
        const v = Number(ptRange.value);
        ptVal.textContent = `${v >= 0 ? "+" : ""}${v} Hz`;
      });
      ptRange.addEventListener("change", () => void savePatch({ pitch: Number(ptRange.value) }));
      ptSec.append(ptHead, ptRange);
      popoverEl.appendChild(ptSec);
    }

    popoverEl.appendChild(el("div", "ra-divider"));

    // Material pill switches
    const switches = el("div", "ra-switch-list");
    const mkSwitch = (labelKey, cfgKey) => {
      const row = el("label", "ra-switch-row");
      row.appendChild(el("span", "", { text: t(labelKey) }));
      const wrap = el("span", "ra-switch");
      const chk = el("input", "", { type: "checkbox" });
      chk.checked = Boolean(state.config[cfgKey]);
      chk.addEventListener("change", () => void savePatch({ [cfgKey]: chk.checked }));
      wrap.append(chk, el("span", "ra-switch-track"));
      row.appendChild(wrap);
      return row;
    };
    switches.append(
      mkSwitch("autoRead", "autoRead"),
      mkSwitch("stopOnNewTurn", "stopOnNewTurn"),
    );
    popoverEl.appendChild(switches);

    // Granular speech filter chips
    const skipSec = el("div", "ra-section");
    skipSec.appendChild(el("div", "ra-label-row", { text: t("skipSection") }));
    const skipChips = el("div", "ra-chip-grid");
    for (const key of ["skipCodeBlocks", "skipInlineTech", "skipUrlsAndPaths", "skipParentheticals", "skipTables"]) {
      const active = Boolean(state.config[key]);
      const b = el("button", `ra-chip ${active ? "ra-active" : ""}`, {
        type: "button",
        text: t(key),
      });
      b.addEventListener("click", () => void savePatch({ [key]: !Boolean(state.config[key]) }));
      skipChips.appendChild(b);
    }
    skipSec.appendChild(skipChips);
    popoverEl.appendChild(skipSec);

    popoverEl.appendChild(el("div", "ra-divider"));

    // Language footer
    const foot = el("div", "ra-foot");
    foot.appendChild(el("span", "", { text: t("uiLanguage") }));
    const seg = el("div", "ra-seg");
    const langChoices = [
      { id: "auto", label: t("langAuto") },
      { id: "zh-CN", label: "中文" },
      { id: "en", label: "EN" },
    ];
    const curCfgLang = state.config.language || "auto";
    for (const item of langChoices) {
      const b = el("button", `ra-seg-btn ${curCfgLang === item.id ? "ra-active" : ""}`, {
        type: "button",
        text: item.label,
      });
      b.addEventListener("click", () => void savePatch({ language: item.id }));
      seg.appendChild(b);
    }
    foot.appendChild(seg);
    popoverEl.appendChild(foot);
  }

  async function togglePopover(anchorEl) {
    if (popoverEl && popoverAnchor === anchorEl) {
      closePopover();
      return;
    }
    closePopover();
    popoverAnchor = anchorEl;

    const data = await rpc("getState", { includeVoices: true }).catch(() => null);
    if (data) applyStatePayload(data);

    popoverEl = el("div", "ra-popover", { "data-ra-root": "popover" });
    renderPopoverContents();
    document.body.appendChild(popoverEl);

    const rect = anchorEl.getBoundingClientRect();
    const popRect = popoverEl.getBoundingClientRect();
    const left = Math.max(12, Math.min(window.innerWidth - popRect.width - 12, rect.left + rect.width / 2 - popRect.width / 2));
    const top = Math.max(12, Math.min(window.innerHeight - popRect.height - 12, rect.top - popRect.height - 10));
    popoverEl.style.left = `${Math.round(left)}px`;
    popoverEl.style.top = `${Math.round(top)}px`;
  }

  function updatePlayingIndicators() {
    for (const btn of document.querySelectorAll("button[data-ra-root='reply-btn']")) {
      const isThis = state.playing && state.replyKey && btn.dataset.raReplyKey === state.replyKey;
      btn.classList.toggle("ra-playing", Boolean(isThis));
      setIcon(btn, isThis ? "stop_circle" : "volume_up");
      const tip = isThis ? t("stopReading") : t("readReply");
      btn.dataset.raTip = tip;
      btn.setAttribute("aria-label", tip);
    }
    for (const pill of document.querySelectorAll("[data-ra-root='composer-pill']")) {
      pill.classList.toggle("ra-playing", Boolean(state.playing));
      const stopBtn = pill.querySelector("[data-ra-role='comp-stop']");
      const menuBtn = pill.querySelector("[data-ra-role='comp-menu']");
      if (stopBtn) {
        stopBtn.dataset.raTip = t("stopReading");
        stopBtn.setAttribute("aria-label", t("stopReading"));
      }
      if (menuBtn) {
        const menuTip = state.playing ? t("settings") : t("readAloudMenu");
        menuBtn.dataset.raTip = menuTip;
        menuBtn.setAttribute("aria-label", menuTip);
      }
    }
  }

  function onStatus(st) {
    if (!st) return;
    state.playing = Boolean(st.playing);
    state.replyKey = st.replyKey || "";
    if (st.effectiveEngine) state.effectiveEngine = st.effectiveEngine;
    if (st.resolvedLanguage) state.resolvedLanguage = st.resolvedLanguage;
    if (Date.now() >= configLockUntil) {
      if (typeof st.language === "string" && st.language) state.config.language = st.language;
      if (typeof st.autoRead === "boolean") state.config.autoRead = st.autoRead;
      if (typeof st.skipCodeBlocks === "boolean") state.config.skipCodeBlocks = st.skipCodeBlocks;
      if (typeof st.skipInlineTech === "boolean") state.config.skipInlineTech = st.skipInlineTech;
      if (typeof st.skipUrlsAndPaths === "boolean") state.config.skipUrlsAndPaths = st.skipUrlsAndPaths;
      if (typeof st.skipParentheticals === "boolean") state.config.skipParentheticals = st.skipParentheticals;
      if (typeof st.skipTables === "boolean") state.config.skipTables = st.skipTables;
    }
    updatePlayingIndicators();
    if (popoverEl && !popoverEl.contains(document.activeElement)) {
      renderPopoverContents();
    }
  }

  function scheduleScan() {
    if (disposed || scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      if (disposed) return;
      try {
        syncReplyButtons();
        syncComposerButtons();
        updatePlayingIndicators();
      } catch {}
    }, 140);
  }

  function onDocClick(evt) {
    if (popoverEl && !popoverEl.contains(evt.target) && !popoverAnchor?.contains?.(evt.target)) {
      closePopover();
    }
  }

  function onKeyDown(evt) {
    if (evt.key === "Escape") {
      hideTooltip();
      if (popoverEl) closePopover();
    }
  }

  injectStyles();
  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement || document.body, { childList: true, subtree: true });
  document.addEventListener("click", onDocClick, true);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("pointerover", onPointerOver, true);
  document.addEventListener("pointerout", onPointerOut, true);
  document.addEventListener("pointerdown", hideTooltip, true);
  window.addEventListener("scroll", hideTooltip, true);
  scheduleScan();

  void rpc("getState", { includeVoices: false }).then((d) => {
    if (d) { applyStatePayload(d); updatePlayingIndicators(); }
  }).catch(() => {});

  globalThis.__raUiInject = {
    version: "2.2.0",
    onReply,
    onStatus,
    rescan: scheduleScan,
    dispose() {
      disposed = true;
      clearTimeout(scanTimer);
      hideTooltip();
      observer.disconnect();
      document.removeEventListener("click", onDocClick, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerover", onPointerOver, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("pointerdown", hideTooltip, true);
      window.removeEventListener("scroll", hideTooltip, true);
      closePopover();
      tooltipEl?.remove();
      document.getElementById(STYLE_ID)?.remove();
      for (const n of document.querySelectorAll("[data-ra-root]")) n.remove();
      for (const r of document.querySelectorAll("[data-testid='agent-response']")) {
        delete r.__raBtn;
      }
    },
  };
})();
