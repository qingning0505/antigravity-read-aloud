import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Read Aloud Studio", version: "2.1.0" }, {});

// Official Google Material Symbols SVG paths (viewBox="0 -960 960 960")
const MS_PATHS = {
  volume_up: "M560-131v-82q90-26 145-100t55-168q0-94-55-168T560-749v-82q124 28 202 125.5T840-481q0 127-78 224.5T560-131ZM120-360v-240h160l200-200v640L280-360H120Zm440 40v-322q47 22 73.5 66t26.5 96q0 51-26.5 94.5T560-320ZM400-606l-86 86H200v80h114l86 86v-252Z",
  stop_circle: "M320-320h320v-320H320v320ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z",
  play_arrow: "M320-200v-560l440 280-440 280Zm80-280Zm0 134 210-134-210-134v268Z",
  graphic_eq: "M280-240v-480h80v480h-80Zm160 160v-800h80v800h-80ZM120-400v-160h80v160h-80Zm480 160v-480h80v480h-80Zm160-160v-160h80v160h-80Z",
};

function makeIconSvg(name, size = 16) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  svg.style.flexShrink = "0";
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", MS_PATHS[name] || MS_PATHS.volume_up);
  svg.appendChild(path);
  return svg;
}

const state = {
  effectiveEngine: "edge",
  kokoroAvailable: false,
  edgeAvailable: true,
  geminiApiKeyConfigured: false,
  playback: { playing: false },
  config: {
    autoRead: true,
    stopOnNewTurn: true,
    engine: "auto",
    edgeVoice: "zh-CN-XiaoxiaoNeural",
    onecoreVoice: "Microsoft Yaoyao",
    kokoroVoice: "45",
    geminiVoice: "Kore",
    geminiModels: ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts", "gemini-2.5-flash-preview-tts"],
    geminiStylePrompt: "",
    googleLang: "auto",
    sapiVoice: "",
    speed: 1.05,
    pitch: 0,
    skipCodeBlocks: true,
    maxChars: 0,
  },
  voices: { edge: [], onecore: [], kokoro: [], gemini: [], google: [], sapi: [] },
  conversations: [],
  activeConversationId: "",
  replies: [],
  activeTab: "replies",
};

const ENGINE_META = [
  { id: "auto", name: "Auto 智能", desc: "默认 Edge 神经（最自然） → OneCore 离线兜底" },
  { id: "edge", name: "Edge 神经语音", desc: "微软晓晓/晓臻/云希 · 最自然免费 · 原生语速/音高" },
  { id: "onecore", name: "OneCore 极速", desc: "常驻 WinRT 离线 · 微软瑶瑶/康康 · 原生音高" },
  { id: "kokoro", name: "Kokoro 本地神经", desc: "离线中英双语 · 推荐 FP32 模型无电流声" },
  { id: "gemini", name: "Gemini Studio", desc: "云端按量付费 · Gemini 3.8 Flash TTS · 需填 Key" },
  { id: "google", name: "Google 免Key", desc: "Google 语音 · 零依赖自动识别中英日" },
  { id: "sapi", name: "Windows SAPI", desc: "传统系统离线语音 · 支持 SSML 音高" },
];

let toastTimer = null;
let pollTimer = null;
let saveDebounce = null;

function showToast(msg, isError = false) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.className = "toast show" + (isError ? " error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = "toast"; }, 2600);
}

function mergeState(payload) {
  if (!payload || typeof payload !== "object") return;
  if (payload.effectiveEngine) state.effectiveEngine = payload.effectiveEngine;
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
    const errText = res?.structuredContent?.error || res?.content?.[0]?.text || "操作失败";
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
    renderHeader();
    if (includeReplies) {
      renderRepliesTab();
    } else {
      syncReplyPlayingState();
    }
    if (includeVoices) renderSettingsTab();
  } catch {}
}

function syncReplyPlayingState() {
  const playingConv = state.playback?.playing ? state.playback.convId : "";
  const playingStep = state.playback?.playing ? Number(state.playback.stepIndex) : -999;
  document.querySelectorAll("#replies-list .reply-card").forEach((card) => {
    const btn = card.querySelector("button[data-step]");
    if (!btn) return;
    const isThisPlaying =
      playingConv === state.activeConversationId && playingStep === Number(btn.dataset.step);
    card.classList.toggle("is-playing", isThisPlaying);
    const wantedAction = isThisPlaying ? "stop-reply" : "play-reply";
    if (btn.dataset.action !== wantedAction) {
      btn.dataset.action = wantedAction;
      btn.className = "btn btn-sm " + (isThisPlaying ? "btn-danger" : "btn-primary");
      btn.replaceChildren(makeIconSvg(isThisPlaying ? "stop_circle" : "play_arrow", 15));
      const lbl = document.createElement("span");
      lbl.textContent = isThisPlaying ? "停止" : "朗读";
      btn.appendChild(lbl);
    }
  });
}

async function patchConfig(patch, silent = false) {
  state.config = { ...state.config, ...patch };
  renderHeader();
  try {
    const res = await callTool("app_update_config", { patch });
    mergeState(res);
    renderHeader();
    renderSettingsTab();
    if (!silent) showToast("设置已保存");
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
  const autoDot = document.getElementById("auto-indicator");

  if (badge) {
    badge.replaceChildren();
    const dot = document.createElement("span");
    const txt = document.createElement("span");
    if (state.playback?.playing) {
      const eng = state.playback.engine || state.effectiveEngine;
      const v = state.playback.voice ? ` · ${state.playback.voice}` : "";
      badge.className = "status-badge playing";
      dot.className = "pulse-dot";
      txt.textContent = `朗读中 (${eng + v})`;
    } else {
      badge.className = "status-badge idle";
      dot.className = "idle-dot";
      txt.textContent = `就绪 · ${state.effectiveEngine}`;
    }
    badge.append(dot, txt);
  }
  if (stopBtn) stopBtn.classList.toggle("danger-active", !!state.playback?.playing);
  if (autoDot) {
    autoDot.textContent = state.config.autoRead ? "自动朗读: 开" : "自动朗读: 关";
    autoDot.className = "chip-btn " + (state.config.autoRead ? "chip-on" : "chip-off");
  }
}

function renderTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === state.activeTab);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${state.activeTab}`);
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
      opt.textContent = `[${c.updatedAt}] ${c.title} (${c.replyCount}条)`;
      if (c.id === state.activeConversationId) opt.selected = true;
      convSelect.appendChild(opt);
    }
  } else {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "暂无对话记录";
    convSelect.appendChild(opt);
  }

  listEl.replaceChildren();
  if (!state.replies || state.replies.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-box";
    empty.textContent = "当前对话还没有助手回复，发送消息后会自动显示在这里。";
    listEl.appendChild(empty);
    return;
  }

  const playingConv = state.playback?.playing ? state.playback.convId : "";
  const playingStep = state.playback?.playing ? Number(state.playback.stepIndex) : -999;

  for (const r of state.replies) {
    const isThisPlaying = playingConv === state.activeConversationId && playingStep === Number(r.stepIndex);
    const card = document.createElement("div");
    card.className = "reply-card" + (isThisPlaying ? " is-playing" : "");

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
    cEl.textContent = `${r.charCount} 字`;
    meta.append(pill, tEl, cEl);

    const actBtn = document.createElement("button");
    actBtn.type = "button";
    actBtn.className = "btn btn-sm " + (isThisPlaying ? "btn-danger" : "btn-primary");
    actBtn.dataset.action = isThisPlaying ? "stop-reply" : "play-reply";
    actBtn.dataset.step = String(r.stepIndex);
    actBtn.appendChild(makeIconSvg(isThisPlaying ? "stop_circle" : "play_arrow", 15));
    const lbl = document.createElement("span");
    lbl.textContent = isThisPlaying ? "停止" : "朗读";
    actBtn.appendChild(lbl);

    head.append(meta, actBtn);
    card.appendChild(head);

    if (r.prompt) {
      const pEl = document.createElement("div");
      pEl.className = "reply-prompt";
      pEl.textContent = `问：${r.prompt}`;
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
    for (const e of ENGINE_META) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "engine-card" + (state.config.engine === e.id ? " active" : "");
      btn.dataset.engine = e.id;

      const tRow = document.createElement("div");
      tRow.className = "engine-title";
      const nameSpan = document.createElement("span");
      nameSpan.textContent = e.name;
      tRow.appendChild(nameSpan);

      let badgeText = "";
      if (e.id === "kokoro" && !state.kokoroAvailable) badgeText = "未下载模型";
      else if (e.id === "edge" && !state.edgeAvailable) badgeText = "未安装";
      else if (e.id === "gemini" && !state.geminiApiKeyConfigured) badgeText = "需 Key";
      if (badgeText) {
        const w = document.createElement("span");
        w.className = "mini-warn";
        w.textContent = badgeText;
        tRow.appendChild(w);
      }

      const dEl = document.createElement("div");
      dEl.className = "engine-desc";
      dEl.textContent = e.desc;

      btn.append(tRow, dEl);
      engineGrid.appendChild(btn);
    }
  }

  const voiceLabel = document.getElementById("voice-label");
  const voiceSelect = document.getElementById("voice-select");
  const activeEng = state.config.engine === "auto" ? state.effectiveEngine : state.config.engine;

  if (voiceSelect && voiceLabel) {
    let options = [];
    let selectedVal = "";
    let configKey = "kokoroVoice";

    if (activeEng === "edge") {
      voiceLabel.textContent = "Edge 神经语音音色（免费自然）";
      options = state.voices.edge || [];
      selectedVal = state.config.edgeVoice || "zh-CN-XiaoxiaoNeural";
      configKey = "edgeVoice";
    } else if (activeEng === "onecore") {
      voiceLabel.textContent = "Windows OneCore 离线音色";
      options = state.voices.onecore || [];
      selectedVal = String(state.config.onecoreVoice || "Microsoft Yaoyao");
      configKey = "onecoreVoice";
    } else if (activeEng === "kokoro") {
      voiceLabel.textContent = "Kokoro 本地神经音色 (中英双语)";
      options = state.voices.kokoro || [];
      selectedVal = String(state.config.kokoroVoice || "45");
      configKey = "kokoroVoice";
    } else if (activeEng === "gemini") {
      voiceLabel.textContent = "Gemini Studio 音色 (30种 · 云端按量计费)";
      options = state.voices.gemini || [];
      selectedVal = state.config.geminiVoice || "Kore";
      configKey = "geminiVoice";
    } else if (activeEng === "google") {
      voiceLabel.textContent = "Google 语音语言";
      options = state.voices.google || [];
      selectedVal = state.config.googleLang || "auto";
      configKey = "googleLang";
    } else {
      voiceLabel.textContent = "Windows 系统 SAPI 音色";
      options = [{ id: "", label: "系统默认语音" }, ...(state.voices.sapi || [])];
      selectedVal = state.config.sapiVoice || "";
      configKey = "sapiVoice";
    }

    voiceSelect.dataset.configKey = configKey;
    voiceSelect.replaceChildren();
    for (const o of options) {
      const opt = document.createElement("option");
      opt.value = o.id;
      opt.textContent = o.label || o.id;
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

  const pitchSlider = document.getElementById("pitch-slider");
  const pitchVal = document.getElementById("pitch-val");
  if (pitchSlider && pitchVal) {
    const pt = Number(state.config.pitch ?? 0);
    pitchSlider.value = String(pt);
    pitchVal.textContent = `${pt >= 0 ? "+" : ""}${pt} Hz`;
  }

  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };
  setChk("chk-auto-read", state.config.autoRead);
  setChk("chk-stop-turn", state.config.stopOnNewTurn);
  setChk("chk-skip-code", state.config.skipCodeBlocks);

  const maxCharsEl = document.getElementById("inp-max-chars");
  if (maxCharsEl) maxCharsEl.value = String(state.config.maxChars ?? 0);

  const keyStatus = document.getElementById("gemini-key-status");
  if (keyStatus) {
    keyStatus.textContent = state.geminiApiKeyConfigured ? "已配置 Key" : "未配置";
    keyStatus.className = "key-badge " + (state.geminiApiKeyConfigured ? "ok" : "missing");
  }

  const styleEl = document.getElementById("inp-gemini-style");
  if (styleEl && document.activeElement !== styleEl) {
    styleEl.value = state.config.geminiStylePrompt || "";
  }
}

function bindEvents() {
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
      showToast("开始朗读最新回复");
      setTimeout(() => refreshState(false), 300);
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-play-clip")?.addEventListener("click", async () => {
    try {
      await callTool("app_speak_clipboard", {});
      showToast("开始朗读剪贴板");
      setTimeout(() => refreshState(false), 300);
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-stop-top")?.addEventListener("click", async () => {
    try {
      await callTool("app_stop", {});
      state.playback = { playing: false };
      renderHeader();
      renderRepliesTab();
      showToast("已停止朗读");
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-desktop-gui")?.addEventListener("click", async () => {
    try {
      await callTool("app_open_desktop_gui", {});
      showToast("已打开独立桌面悬浮窗");
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("auto-indicator")?.addEventListener("click", () => {
    patchConfig({ autoRead: !state.config.autoRead });
  });

  document.getElementById("conv-select")?.addEventListener("change", async (e) => {
    state.activeConversationId = e.target.value;
    await refreshState(false, true);
  });

  document.getElementById("btn-refresh-replies")?.addEventListener("click", async () => {
    await refreshState(false, true);
    showToast("已刷新回复列表");
  });

  document.getElementById("replies-list")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    try {
      if (action === "play-reply") {
        await callTool("app_speak_reply", {
          conversationId: state.activeConversationId,
          stepIndex: Number(btn.dataset.step),
        });
        showToast("正在朗读本条回复…");
        setTimeout(() => refreshState(false), 300);
      } else if (action === "stop-reply") {
        await callTool("app_stop", {});
        state.playback = { playing: false };
        renderHeader();
        renderRepliesTab();
      }
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("engine-grid")?.addEventListener("click", (e) => {
    const card = e.target.closest("button[data-engine]");
    if (!card) return;
    patchConfig({ engine: card.dataset.engine });
  });

  document.getElementById("voice-select")?.addEventListener("change", (e) => {
    const key = e.target.dataset.configKey || "edgeVoice";
    patchConfig({ [key]: e.target.value });
  });

  document.getElementById("speed-slider")?.addEventListener("input", (e) => {
    const v = Number(e.target.value);
    document.getElementById("speed-val").textContent = `${v.toFixed(2)}x`;
    debouncedPatch({ speed: v });
  });
  document.querySelectorAll("[data-speed-preset]").forEach((btn) => {
    btn.addEventListener("click", () => patchConfig({ speed: Number(btn.dataset.speedPreset) }));
  });

  document.getElementById("pitch-slider")?.addEventListener("input", (e) => {
    const v = Number(e.target.value);
    document.getElementById("pitch-val").textContent = `${v >= 0 ? "+" : ""}${v} Hz`;
    debouncedPatch({ pitch: v });
  });
  document.querySelectorAll("[data-pitch-preset]").forEach((btn) => {
    btn.addEventListener("click", () => patchConfig({ pitch: Number(btn.dataset.pitchPreset) }));
  });

  document.getElementById("chk-auto-read")?.addEventListener("change", (e) => patchConfig({ autoRead: e.target.checked }));
  document.getElementById("chk-stop-turn")?.addEventListener("change", (e) => patchConfig({ stopOnNewTurn: e.target.checked }));
  document.getElementById("chk-skip-code")?.addEventListener("change", (e) => patchConfig({ skipCodeBlocks: e.target.checked }));
  document.getElementById("inp-max-chars")?.addEventListener("change", (e) => {
    const raw = Number(e.target.value);
    patchConfig({ maxChars: Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0 });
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
      await callTool("app_speak_text", {
        text: "你好，这是 Antigravity 极速朗读插件试听，当前语速与音高设置已生效。",
      });
      showToast("正在试听当前音色…");
      setTimeout(() => refreshState(false), 300);
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-speak-custom")?.addEventListener("click", async () => {
    const txt = document.getElementById("custom-text")?.value?.trim();
    if (!txt) { showToast("请先输入或粘贴文字", true); return; }
    try {
      await callTool("app_speak_text", { text: txt });
      showToast("开始朗读输入文本");
      setTimeout(() => refreshState(false), 300);
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-speak-clip-tab")?.addEventListener("click", async () => {
    try {
      await callTool("app_speak_clipboard", {});
      showToast("开始朗读剪贴板内容");
      setTimeout(() => refreshState(false), 300);
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("btn-stop-custom")?.addEventListener("click", async () => {
    await callTool("app_stop", {});
    state.playback = { playing: false };
    renderHeader();
    showToast("已停止朗读");
  });
}

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    mergeState(result.structuredContent);
    renderHeader();
    renderRepliesTab();
    renderSettingsTab();
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init() {
  bindEvents();
  renderTabs();
  try {
    await app.connect();
    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    await refreshState(true, true);
    schedulePolling();
  } catch (err) {
    showToast("连接 MCP App 失败: " + err.message, true);
  }
}

init();
