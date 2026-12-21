import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Read Aloud", version: "2.3.0" }, {});

const I18N = {
  "zh-CN": {
    title: "语音朗读",
    playLatest: "朗读最新回复",
    playClipboard: "朗读剪贴板",
    stop: "停止",
    floatingWindow: "独立悬浮窗",
    refresh: "刷新列表",
    tabReplies: "回复",
    tabSettings: "设置",
    tabSpeak: "朗读",
    engine: "引擎",
    voice: "音色",
    googleLang: "语言",
    preview: "试听当前音色",
    speed: "语速",
    pitch: "音高",
    reset: "点击重置",
    autoRead: "自动朗读回复",
    stopOnNewTurn: "新消息自动打断",
    skipSection: "朗读过滤",
    skipCodeBlocks: "跳过代码块",
    skipInlineTech: "跳过行内代码与哈希",
    skipUrlsAndPaths: "跳过链接与长路径",
    skipParentheticals: "跳过括号内容",
    skipTables: "跳过 Markdown 表格",
    maxChars: "最大字数（0 = 不限）",
    uiLanguage: "界面语言",
    langAuto: "自动",
    auto: "自动",
    geminiSection: "Gemini API",
    geminiNote: "使用你自己的 Google AI Studio Key，按云端用量计费，自动模式不会扣费。",
    geminiKeyPh: "粘贴 GEMINI_API_KEY（仅保存在本地）",
    geminiStylePh: "可选风格指令，如：用温和舒缓的语气朗读",
    save: "保存",
    customPh: "输入或粘贴任意文本…",
    speakText: "朗读",
    clipboard: "剪贴板",
    noConversations: "暂无对话",
    noReplies: "当前对话暂无助手回复。",
    askPrefix: "问：",
    charsUnit: "字",
    repliesUnit: "条",
    read: "朗读",
    ready: "就绪",
    playing: "朗读中",
    keySet: "已配置",
    keyMissing: "未配置",
    systemDefault: "系统默认",
    saved: "已保存",
    stopped: "已停止",
    refreshed: "已刷新",
    emptyInput: "请先输入文本",
    sampleText: "你好，这是语音朗读试听，当前音色与语速设置已生效。",
    hintGemini: "尚未配置 GEMINI_API_KEY，运行时将自动回退。",
    hintKokoro: "未检测到本地 Kokoro 模型，运行时将自动回退。",
    hintEdge: "未安装 edge-tts，运行时将自动回退到 OneCore。",
    descAuto: "优先 Edge 神经，离线回退 OneCore",
    descEdge: "微软神经语音 · 免费自然",
    descOnecore: "Windows 常驻 WinRT · 纯离线",
    descKokoro: "本地 ONNX 神经模型 · 纯离线",
    descGemini: "云端按量计费 · Gemini 3.8 TTS",
    descGoogle: "零依赖在线语音",
    descSapi: "传统系统离线语音",
  },
  en: {
    title: "Read Aloud",
    playLatest: "Read latest reply",
    playClipboard: "Read clipboard",
    stop: "Stop",
    floatingWindow: "Floating window",
    refresh: "Refresh",
    tabReplies: "Replies",
    tabSettings: "Settings",
    tabSpeak: "Speak",
    engine: "Engine",
    voice: "Voice",
    googleLang: "Language",
    preview: "Preview voice",
    speed: "Speed",
    pitch: "Pitch",
    reset: "Click to reset",
    autoRead: "Auto-read replies",
    stopOnNewTurn: "Interrupt on send",
    skipSection: "Speech filters",
    skipCodeBlocks: "Skip code blocks",
    skipInlineTech: "Skip hashes & inline code",
    skipUrlsAndPaths: "Skip URLs & file paths",
    skipParentheticals: "Skip parenthetical remarks",
    skipTables: "Skip Markdown tables",
    maxChars: "Max chars (0 = unlimited)",
    uiLanguage: "Language",
    langAuto: "Auto",
    auto: "Auto",
    geminiSection: "Gemini API",
    geminiNote: "Uses your Google AI Studio API key (cloud billing). Auto mode never uses Gemini.",
    geminiKeyPh: "Paste GEMINI_API_KEY (stored locally)",
    geminiStylePh: "Optional style prompt, e.g. Read in a calm warm tone",
    save: "Save",
    customPh: "Type or paste text to read aloud…",
    speakText: "Speak",
    clipboard: "Clipboard",
    noConversations: "No conversations",
    noReplies: "No assistant replies in this conversation yet.",
    askPrefix: "Q: ",
    charsUnit: " chars",
    repliesUnit: "",
    read: "Read",
    ready: "Ready",
    playing: "Playing",
    keySet: "Configured",
    keyMissing: "Not set",
    systemDefault: "System default",
    saved: "Saved",
    stopped: "Stopped",
    refreshed: "Refreshed",
    emptyInput: "Enter some text first",
    sampleText: "Hello, this is a Read Aloud voice preview with your current settings.",
    hintGemini: "GEMINI_API_KEY is not set; will fall back automatically.",
    hintKokoro: "Local Kokoro model not found; will fall back automatically.",
    hintEdge: "edge-tts is not installed; will fall back to OneCore.",
    descAuto: "Edge Neural first, OneCore offline fallback",
    descEdge: "Microsoft Neural · Free & natural",
    descOnecore: "Persistent Windows WinRT · Offline",
    descKokoro: "Local ONNX neural model · Offline",
    descGemini: "Cloud pay-as-you-go · Gemini 3.8 TTS",
    descGoogle: "Zero-dependency online TTS",
    descSapi: "Classic Windows offline TTS",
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
const ENGINE_DESC_KEYS = {
  auto: "descAuto",
  edge: "descEdge",
  onecore: "descOnecore",
  kokoro: "descKokoro",
  gemini: "descGemini",
  google: "descGoogle",
  sapi: "descSapi",
};
const PITCH_ENGINES = new Set(["edge", "onecore", "sapi"]);

const MS_PATHS = {
  stop_circle: "M320-320h320v-320H320v320ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z",
  play_circle: "m380-300 280-180-280-180v360ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z",
};

function makeIconSvg(name, size = 15) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "ms-ico");
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", MS_PATHS[name] || MS_PATHS.play_circle);
  svg.appendChild(p);
  return svg;
}

const state = {
  hostLocale: "",
  resolvedLanguage: "",
  effectiveEngine: "edge",
  kokoroAvailable: false,
  edgeAvailable: true,
  geminiApiKeyConfigured: false,
  playback: { playing: false },
  config: {
    language: "auto",
    autoRead: true,
    stopOnNewTurn: true,
    engine: "auto",
    edgeVoice: "zh-CN-XiaoxiaoNeural",
    onecoreVoice: "Microsoft Yaoyao",
    kokoroVoice: "45",
    geminiVoice: "Kore",
    geminiStylePrompt: "",
    googleLang: "auto",
    sapiVoice: "",
    speed: 1.05,
    pitch: 0,
    skipCodeBlocks: true,
    skipInlineTech: true,
    skipUrlsAndPaths: true,
    skipParentheticals: false,
    skipTables: false,
    maxChars: 0,
  },
  voices: { edge: [], onecore: [], kokoro: [], gemini: [], google: [], sapi: [] },
  conversations: [],
  activeConversationId: "",
  replies: [],
  activeTab: "replies",
};

let toastTimer = null;
let pollTimer = null;
let saveDebounce = null;
let tipTimer = null;
let tipOwner = null;

function currentLang() {
  const cfgLang = String(state.config.language || "auto").toLowerCase();
  if (cfgLang.startsWith("zh")) return "zh-CN";
  if (cfgLang.startsWith("en")) return "en";
  const detected = String(state.hostLocale || state.resolvedLanguage || navigator.language || "en").toLowerCase();
  return detected.startsWith("zh") ? "zh-CN" : "en";
}

function t(key) {
  return I18N[currentLang()]?.[key] || I18N.en[key] || key;
}

function engineLabel(id) {
  return id === "auto" ? t("auto") : ENGINE_NAMES[id] || id;
}

function voiceDisplayLabel(v) {
  return currentLang() === "en" && v.labelEn ? v.labelEn : v.label || v.id;
}

function applyStaticI18n() {
  document.documentElement.lang = currentLang();
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-tip]").forEach((el) => {
    const label = t(el.dataset.i18nTip);
    el.dataset.tip = label;
    el.setAttribute("aria-label", label);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
}

function showToast(msg, isError = false) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.className = "toast show" + (isError ? " error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = "toast"; }, 2200);
}

function hideTooltip() {
  clearTimeout(tipTimer);
  tipTimer = null;
  tipOwner = null;
  document.getElementById("tooltip")?.classList.remove("show");
}

function showTooltip(target) {
  const tip = document.getElementById("tooltip");
  const text = target?.dataset?.tip;
  if (!tip || !text) return;
  tip.textContent = text;
  tip.classList.remove("show");
  tip.style.left = "-9999px";
  tip.style.top = "-9999px";
  const r = target.getBoundingClientRect();
  const tr = tip.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - tr.width - 8, r.left + r.width / 2 - tr.width / 2));
  let top = r.top - tr.height - 6;
  if (top < 8) top = r.bottom + 6;
  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
  requestAnimationFrame(() => { if (tipOwner === target) tip.classList.add("show"); });
}

function mergeState(payload) {
  if (!payload || typeof payload !== "object") return;
  if (payload.effectiveEngine) state.effectiveEngine = payload.effectiveEngine;
  if (payload.resolvedLanguage) state.resolvedLanguage = payload.resolvedLanguage;
  if (typeof payload.kokoroAvailable === "boolean") state.kokoroAvailable = payload.kokoroAvailable;
  if (typeof payload.edgeAvailable === "boolean") state.edgeAvailable = payload.edgeAvailable;
  if (typeof payload.geminiApiKeyConfigured === "boolean") state.geminiApiKeyConfigured = payload.geminiApiKeyConfigured;
  if (payload.playback) state.playback = payload.playback;
  if (payload.config) state.config = { ...state.config, ...payload.config };
  if (payload.voices) state.voices = { ...state.voices, ...payload.voices };
  if (Array.isArray(payload.conversations)) state.conversations = payload.conversations;
  if (typeof payload.activeConversationId === "string" && payload.activeConversationId) {
    state.activeConversationId = payload.activeConversationId;
  }
  if (Array.isArray(payload.replies)) state.replies = payload.replies;
}

async function callTool(name, args = {}) {
  const res = await app.callServerTool({ name, arguments: args });
  if (res?.isError) {
    const errText = res?.structuredContent?.error || res?.content?.[0]?.text || "Error";
    throw new Error(errText);
  }
  return res?.structuredContent || {};
}

async function refreshState(includeVoices = false, includeReplies = false) {
  try {
    const data = await callTool("app_get_state", {
      conversationId: state.activeConversationId || "",
      includeVoices,
      includeReplies,
    });
    mergeState(data);
    applyStaticI18n();
    renderHeader();
    if (includeReplies) renderRepliesTab();
    else syncReplyPlayingState();
    if (includeVoices) renderSettingsTab();
  } catch {}
}

async function patchConfig(patch, silent = false) {
  state.config = { ...state.config, ...patch };
  applyStaticI18n();
  renderHeader();
  try {
    const res = await callTool("app_update_config", { patch });
    mergeState(res);
    applyStaticI18n();
    renderHeader();
    renderSettingsTab();
    renderRepliesTab();
    if (!silent) showToast(t("saved"));
  } catch (err) {
    showToast(err.message, true);
  }
}

function debouncedPatch(patch) {
  state.config = { ...state.config, ...patch };
  clearTimeout(saveDebounce);
  saveDebounce = setTimeout(() => { patchConfig(patch, true); }, 220);
}

function schedulePolling() {
  clearTimeout(pollTimer);
  const interval = state.playback?.playing ? 1400 : 5000;
  pollTimer = setTimeout(async () => {
    await refreshState(false, false);
    schedulePolling();
  }, interval);
}

function renderHeader() {
  const badge = document.getElementById("status-badge");
  const stopBtn = document.getElementById("btn-stop-top");
  if (badge) {
    const playing = Boolean(state.playback?.playing);
    badge.className = playing ? "status-pill playing" : "status-pill";
    const spans = badge.querySelectorAll("span");
    const labelSpan = spans[1];
    if (labelSpan) {
      const eng = engineLabel(state.playback?.engine || state.effectiveEngine);
      labelSpan.textContent = playing ? `${t("playing")} · ${eng}` : eng;
    }
  }
  if (stopBtn) stopBtn.classList.toggle("danger-on", Boolean(state.playback?.playing));
}

function renderTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === state.activeTab);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${state.activeTab}`);
  });
}

function syncReplyPlayingState() {
  const playingConv = state.playback?.playing ? state.playback.convId : "";
  const playingStep = state.playback?.playing ? Number(state.playback.stepIndex) : -999;
  document.querySelectorAll("#replies-list .reply-card").forEach((card) => {
    const btn = card.querySelector("button[data-step]");
    if (!btn) return;
    const isThis = playingConv === state.activeConversationId && playingStep === Number(btn.dataset.step);
    card.classList.toggle("is-playing", isThis);
    const wanted = isThis ? "stop-reply" : "play-reply";
    if (btn.dataset.action !== wanted) {
      btn.dataset.action = wanted;
      btn.className = "btn btn-sm " + (isThis ? "btn-danger" : "btn-primary");
      btn.replaceChildren(makeIconSvg(isThis ? "stop_circle" : "play_circle", 14));
      const lbl = document.createElement("span");
      lbl.textContent = isThis ? t("stop") : t("read");
      btn.appendChild(lbl);
    }
  });
}

function renderRepliesTab() {
  const convSelect = document.getElementById("conv-select");
  const listEl = document.getElementById("replies-list");
  if (!convSelect || !listEl) return;

  convSelect.replaceChildren();
  if (state.conversations.length > 0) {
    for (const c of state.conversations) {
      const opt = document.createElement("option");
      opt.value = c.id;
      const suffix = t("repliesUnit") ? ` (${c.replyCount}${t("repliesUnit")})` : ` (${c.replyCount})`;
      opt.textContent = `[${c.updatedAt}] ${c.title}${suffix}`;
      if (c.id === state.activeConversationId) opt.selected = true;
      convSelect.appendChild(opt);
    }
  } else {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = t("noConversations");
    convSelect.appendChild(opt);
  }

  listEl.replaceChildren();
  if (!state.replies || state.replies.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-box";
    empty.textContent = t("noReplies");
    listEl.appendChild(empty);
    return;
  }

  const playingConv = state.playback?.playing ? state.playback.convId : "";
  const playingStep = state.playback?.playing ? Number(state.playback.stepIndex) : -999;

  for (const r of state.replies) {
    const isThis = playingConv === state.activeConversationId && playingStep === Number(r.stepIndex);
    const card = document.createElement("div");
    card.className = "reply-card" + (isThis ? " is-playing" : "");

    const head = document.createElement("div");
    head.className = "reply-head";
    const meta = document.createElement("div");
    meta.className = "reply-meta";
    const pill = document.createElement("span");
    pill.className = "turn-pill";
    pill.textContent = `#${r.turn}`;
    const tEl = document.createElement("span");
    tEl.textContent = r.time || "";
    const cEl = document.createElement("span");
    cEl.textContent = `${r.charCount}${t("charsUnit")}`;
    meta.append(pill, tEl, cEl);

    const actBtn = document.createElement("button");
    actBtn.type = "button";
    actBtn.className = "btn btn-sm " + (isThis ? "btn-danger" : "btn-primary");
    actBtn.dataset.action = isThis ? "stop-reply" : "play-reply";
    actBtn.dataset.step = String(r.stepIndex);
    actBtn.appendChild(makeIconSvg(isThis ? "stop_circle" : "play_circle", 14));
    const lbl = document.createElement("span");
    lbl.textContent = isThis ? t("stop") : t("read");
    actBtn.appendChild(lbl);

    head.append(meta, actBtn);
    card.appendChild(head);

    if (r.prompt) {
      const pEl = document.createElement("div");
      pEl.className = "reply-prompt";
      pEl.textContent = `${t("askPrefix")}${r.prompt}`;
      card.appendChild(pEl);
    }

    const prevEl = document.createElement("div");
    prevEl.className = "reply-preview";
    prevEl.textContent = r.preview || "";
    card.appendChild(prevEl);
    listEl.appendChild(card);
  }
}

function renderSettingsTab() {
  const engineGrid = document.getElementById("engine-grid");
  if (engineGrid) {
    engineGrid.replaceChildren();
    for (const id of ENGINES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip" + (state.config.engine === id ? " active" : "");
      btn.dataset.engine = id;
      btn.textContent = engineLabel(id);
      engineGrid.appendChild(btn);
    }
  }

  const noteEl = document.getElementById("engine-active-note");
  if (noteEl) {
    noteEl.textContent = t(ENGINE_DESC_KEYS[state.config.engine] || "descAuto");
  }

  const warnEl = document.getElementById("engine-warn");
  if (warnEl) {
    let msg = "";
    if (state.config.engine === "gemini" && !state.geminiApiKeyConfigured) msg = t("hintGemini");
    else if (state.config.engine === "kokoro" && !state.kokoroAvailable) msg = t("hintKokoro");
    else if (state.config.engine === "edge" && !state.edgeAvailable) msg = t("hintEdge");
    warnEl.textContent = msg;
    warnEl.style.display = msg ? "block" : "none";
  }

  const activeEng = state.config.engine === "auto" ? state.effectiveEngine : state.config.engine;
  const voiceLabel = document.getElementById("voice-label");
  const voiceSelect = document.getElementById("voice-select");
  if (voiceSelect && voiceLabel) {
    let options = [];
    let selectedVal = "";
    let configKey = "edgeVoice";
    voiceLabel.textContent = activeEng === "google" ? t("googleLang") : t("voice");

    if (activeEng === "edge") {
      options = state.voices.edge || [];
      selectedVal = state.config.edgeVoice || "zh-CN-XiaoxiaoNeural";
      configKey = "edgeVoice";
    } else if (activeEng === "onecore") {
      options = state.voices.onecore || [];
      selectedVal = String(state.config.onecoreVoice || "Microsoft Yaoyao");
      configKey = "onecoreVoice";
    } else if (activeEng === "kokoro") {
      options = state.voices.kokoro || [];
      selectedVal = String(state.config.kokoroVoice || "45");
      configKey = "kokoroVoice";
    } else if (activeEng === "gemini") {
      options = state.voices.gemini || [];
      selectedVal = state.config.geminiVoice || "Kore";
      configKey = "geminiVoice";
    } else if (activeEng === "google") {
      options = state.voices.google || [];
      selectedVal = state.config.googleLang || "auto";
      configKey = "googleLang";
    } else {
      options = [{ id: "", label: t("systemDefault") }, ...(state.voices.sapi || [])];
      selectedVal = state.config.sapiVoice || "";
      configKey = "sapiVoice";
    }

    voiceSelect.dataset.configKey = configKey;
    voiceSelect.replaceChildren();
    for (const o of options) {
      const opt = document.createElement("option");
      opt.value = o.id;
      opt.textContent = voiceDisplayLabel(o);
      if (o.id === selectedVal) opt.selected = true;
      voiceSelect.appendChild(opt);
    }
  }

  const speedSlider = document.getElementById("speed-slider");
  const speedVal = document.getElementById("speed-val");
  if (speedSlider && speedVal) {
    const sp = Number(state.config.speed ?? 1.05);
    speedSlider.value = String(sp);
    speedVal.textContent = `${sp.toFixed(2)}x`;
  }

  const pitchGroup = document.getElementById("pitch-group");
  if (pitchGroup) pitchGroup.style.display = PITCH_ENGINES.has(activeEng) ? "block" : "none";
  const pitchSlider = document.getElementById("pitch-slider");
  const pitchVal = document.getElementById("pitch-val");
  if (pitchSlider && pitchVal) {
    const pt = Number(state.config.pitch ?? 0);
    pitchSlider.value = String(pt);
    pitchVal.textContent = `${pt >= 0 ? "+" : ""}${pt} Hz`;
  }

  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
  setChk("chk-auto-read", state.config.autoRead);
  setChk("chk-stop-turn", state.config.stopOnNewTurn);
  setChk("chk-skip-code", state.config.skipCodeBlocks);
  setChk("chk-skip-inline", state.config.skipInlineTech !== false);
  setChk("chk-skip-urls", state.config.skipUrlsAndPaths !== false);
  setChk("chk-skip-parens", state.config.skipParentheticals);
  setChk("chk-skip-tables", state.config.skipTables);

  const maxCharsEl = document.getElementById("inp-max-chars");
  if (maxCharsEl) maxCharsEl.value = String(state.config.maxChars ?? 0);

  const langSeg = document.getElementById("lang-seg");
  if (langSeg) {
    langSeg.replaceChildren();
    const curLangCfg = state.config.language || "auto";
    for (const item of [
      { id: "auto", label: t("langAuto") },
      { id: "zh-CN", label: "中文" },
      { id: "en", label: "EN" },
    ]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "seg-btn" + (curLangCfg === item.id ? " active" : "");
      b.dataset.lang = item.id;
      b.textContent = item.label;
      langSeg.appendChild(b);
    }
  }

  const keyStatus = document.getElementById("gemini-key-status");
  if (keyStatus) {
    keyStatus.textContent = state.geminiApiKeyConfigured ? t("keySet") : t("keyMissing");
    keyStatus.className = "key-badge" + (state.geminiApiKeyConfigured ? " ok" : "");
  }

  const styleEl = document.getElementById("inp-gemini-style");
  if (styleEl && document.activeElement !== styleEl) {
    styleEl.value = state.config.geminiStylePrompt || "";
  }
}

function bindEvents() {
  document.addEventListener("pointerover", (e) => {
    const target = e.target?.closest?.("[data-tip]");
    if (!target || target === tipOwner) return;
    hideTooltip();
    tipOwner = target;
    tipTimer = setTimeout(() => showTooltip(target), 180);
  }, true);
  document.addEventListener("pointerout", (e) => {
    if (!tipOwner) return;
    if (e.relatedTarget?.closest?.("[data-tip]") !== tipOwner) hideTooltip();
  }, true);
  document.addEventListener("pointerdown", hideTooltip, true);

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeTab = btn.dataset.tab;
      renderTabs();
      if (state.activeTab === "settings") renderSettingsTab();
    });
  });

  document.getElementById("btn-play-latest")?.addEventListener("click", async () => {
    try {
      await callTool("app_speak_reply", { conversationId: state.activeConversationId });
      setTimeout(() => refreshState(false, false), 300);
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-play-clip")?.addEventListener("click", async () => {
    try {
      await callTool("app_speak_clipboard", {});
      setTimeout(() => refreshState(false, false), 300);
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-stop-top")?.addEventListener("click", async () => {
    try {
      await callTool("app_stop", {});
      state.playback = { playing: false };
      renderHeader();
      syncReplyPlayingState();
      showToast(t("stopped"));
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-desktop-gui")?.addEventListener("click", async () => {
    try { await callTool("app_open_desktop_gui", {}); } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("conv-select")?.addEventListener("change", async (e) => {
    state.activeConversationId = e.target.value;
    await refreshState(false, true);
  });

  document.getElementById("btn-refresh-replies")?.addEventListener("click", async () => {
    await refreshState(false, true);
    showToast(t("refreshed"));
  });

  document.getElementById("replies-list")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    try {
      if (btn.dataset.action === "play-reply") {
        await callTool("app_speak_reply", {
          conversationId: state.activeConversationId,
          stepIndex: Number(btn.dataset.step),
        });
        setTimeout(() => refreshState(false, false), 300);
      } else {
        await callTool("app_stop", {});
        state.playback = { playing: false };
        renderHeader();
        syncReplyPlayingState();
      }
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("engine-grid")?.addEventListener("click", (e) => {
    const chip = e.target.closest("button[data-engine]");
    if (chip) patchConfig({ engine: chip.dataset.engine }, true);
  });

  document.getElementById("voice-select")?.addEventListener("change", (e) => {
    const key = e.target.dataset.configKey || "edgeVoice";
    patchConfig({ [key]: e.target.value }, true);
  });

  document.getElementById("speed-slider")?.addEventListener("input", (e) => {
    const v = Number(e.target.value);
    document.getElementById("speed-val").textContent = `${v.toFixed(2)}x`;
    debouncedPatch({ speed: v });
  });
  document.getElementById("speed-val")?.addEventListener("click", () => patchConfig({ speed: 1.0 }, true));

  document.getElementById("pitch-slider")?.addEventListener("input", (e) => {
    const v = Number(e.target.value);
    document.getElementById("pitch-val").textContent = `${v >= 0 ? "+" : ""}${v} Hz`;
    debouncedPatch({ pitch: v });
  });
  document.getElementById("pitch-val")?.addEventListener("click", () => patchConfig({ pitch: 0 }, true));

  document.getElementById("chk-auto-read")?.addEventListener("change", (e) => patchConfig({ autoRead: e.target.checked }, true));
  document.getElementById("chk-stop-turn")?.addEventListener("change", (e) => patchConfig({ stopOnNewTurn: e.target.checked }, true));
  document.getElementById("chk-skip-code")?.addEventListener("change", (e) => patchConfig({ skipCodeBlocks: e.target.checked }, true));
  document.getElementById("chk-skip-inline")?.addEventListener("change", (e) => patchConfig({ skipInlineTech: e.target.checked }, true));
  document.getElementById("chk-skip-urls")?.addEventListener("change", (e) => patchConfig({ skipUrlsAndPaths: e.target.checked }, true));
  document.getElementById("chk-skip-parens")?.addEventListener("change", (e) => patchConfig({ skipParentheticals: e.target.checked }, true));
  document.getElementById("chk-skip-tables")?.addEventListener("change", (e) => patchConfig({ skipTables: e.target.checked }, true));
  document.getElementById("inp-max-chars")?.addEventListener("change", (e) => {
    const raw = Number(e.target.value);
    patchConfig({ maxChars: Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0 });
  });

  document.getElementById("lang-seg")?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-lang]");
    if (btn) patchConfig({ language: btn.dataset.lang }, true);
  });

  document.getElementById("btn-save-gemini")?.addEventListener("click", async () => {
    const keyInput = document.getElementById("inp-gemini-key");
    const styleInput = document.getElementById("inp-gemini-style");
    const patch = { geminiStylePrompt: styleInput?.value || "" };
    if (keyInput && keyInput.value.trim()) {
      patch.geminiApiKey = keyInput.value.trim();
      keyInput.value = "";
    }
    await patchConfig(patch);
  });

  document.getElementById("btn-preview-voice")?.addEventListener("click", async () => {
    try {
      await callTool("app_speak_text", { text: t("sampleText") });
      setTimeout(() => refreshState(false, false), 300);
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-speak-custom")?.addEventListener("click", async () => {
    const txt = document.getElementById("custom-text")?.value?.trim();
    if (!txt) { showToast(t("emptyInput"), true); return; }
    try {
      await callTool("app_speak_text", { text: txt });
      setTimeout(() => refreshState(false, false), 300);
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-speak-clip-tab")?.addEventListener("click", async () => {
    try {
      await callTool("app_speak_clipboard", {});
      setTimeout(() => refreshState(false, false), 300);
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-stop-custom")?.addEventListener("click", async () => {
    try {
      await callTool("app_stop", {});
      state.playback = { playing: false };
      renderHeader();
      syncReplyPlayingState();
      showToast(t("stopped"));
    } catch (err) { showToast(err.message, true); }
  });
}

function applyHostContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme);
    document.documentElement.dataset.theme = ctx.theme;
  }
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.locale) {
    state.hostLocale = ctx.locale;
    applyStaticI18n();
  }
}

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    mergeState(result.structuredContent);
    applyStaticI18n();
    renderHeader();
    renderRepliesTab();
    renderSettingsTab();
  }
};

app.onhostcontextchanged = applyHostContext;

async function init() {
  bindEvents();
  applyStaticI18n();
  renderTabs();
  try {
    await app.connect();
    applyHostContext(app.getHostContext());
    await refreshState(true, true);
    schedulePolling();
  } catch (err) {
    showToast(err.message, true);
  }
}

init();
