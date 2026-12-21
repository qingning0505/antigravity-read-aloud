import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Read Aloud Studio", version: "1.1.0" }, {});

const state = {
  effectiveEngine: "edge",
  edgeAvailable: true,
  geminiApiKeyConfigured: false,
  playback: { playing: false },
  config: {
    autoRead: true,
    stopOnNewTurn: true,
    engine: "auto",
    edgeVoice: "zh-CN-XiaoxiaoNeural",
    geminiVoice: "Kore",
    geminiModels: ["gemini-3.8-flash-tts", "gemini-2.5-flash-preview-tts"],
    geminiStylePrompt: "",
    googleLang: "auto",
    sapiVoice: "",
    speed: 1.0,
    pitch: 0,
    skipCodeBlocks: true,
    maxChars: 1500,
  },
  voices: { edge: [], gemini: [], google: [], sapi: [] },
  conversations: [],
  activeConversationId: "",
  replies: [],
  activeTab: "replies",
  toast: "",
};

const ENGINE_META = [
  { id: "auto", name: "Auto 智能", desc: "有 Gemini Key 用 Gemini，否则 Edge → Google → SAPI" },
  { id: "edge", name: "Edge 神经语音", desc: "微软神经语音 · 免费免Key · 原生语速/音高" },
  { id: "gemini", name: "Gemini Studio", desc: "官方 Gemini 3.8/2.5 TTS · 30种演播室音色" },
  { id: "google", name: "Google 免Key", desc: "Google 语音 · 零依赖开箱即用" },
  { id: "sapi", name: "Windows SAPI", desc: "系统自带离线语音 · 断网可用 · 支持音高" },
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
  toastTimer = setTimeout(() => {
    el.className = "toast";
  }, 2600);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function mergeState(payload) {
  if (!payload || typeof payload !== "object") return;
  if (payload.effectiveEngine) state.effectiveEngine = payload.effectiveEngine;
  if (typeof payload.edgeAvailable === "boolean") state.edgeAvailable = payload.edgeAvailable;
  if (typeof payload.geminiApiKeyConfigured === "boolean") {
    state.geminiApiKeyConfigured = payload.geminiApiKeyConfigured;
  }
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

async function refreshState(includeVoices = false) {
  try {
    const data = await callTool("app_get_state", {
      conversationId: state.activeConversationId || "",
      includeVoices,
    });
    mergeState(data);
    renderHeader();
    renderRepliesTab();
    if (includeVoices) renderSettingsTab();
  } catch (err) {
    // Quietly ignore transient poll errors
  }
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
  saveDebounce = setTimeout(() => {
    patchConfig(patch, true);
  }, 220);
}

function schedulePolling() {
  clearTimeout(pollTimer);
  const interval = state.playback?.playing ? 1500 : 5000;
  pollTimer = setTimeout(async () => {
    await refreshState(false);
    schedulePolling();
  }, interval);
}

function renderHeader() {
  const badge = document.getElementById("status-badge");
  const stopBtn = document.getElementById("btn-stop-top");
  const autoDot = document.getElementById("auto-indicator");

  if (badge) {
    if (state.playback?.playing) {
      const eng = state.playback.engine || state.effectiveEngine;
      const v = state.playback.voice ? ` · ${state.playback.voice}` : "";
      badge.className = "status-badge playing";
      badge.innerHTML = `<span class="pulse-dot"></span><span>朗读中 (${escapeHtml(eng + v)})</span>`;
    } else {
      badge.className = "status-badge idle";
      badge.innerHTML = `<span class="idle-dot"></span><span>就绪 · ${escapeHtml(state.effectiveEngine)}</span>`;
    }
  }
  if (stopBtn) {
    stopBtn.disabled = false;
    stopBtn.classList.toggle("danger-active", !!state.playback?.playing);
  }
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

  if (state.conversations.length > 0) {
    const prevVal = state.activeConversationId;
    convSelect.innerHTML = state.conversations
      .map(
        (c) =>
          `<option value="${escapeHtml(c.id)}" ${c.id === prevVal ? "selected" : ""}>[${escapeHtml(c.updatedAt)}] ${escapeHtml(c.title)} (${c.replyCount}条)</option>`,
      )
      .join("");
  } else {
    convSelect.innerHTML = `<option value="">暂无对话记录</option>`;
  }

  if (!state.replies || state.replies.length === 0) {
    listEl.innerHTML = `<div class="empty-box">当前对话还没有助手回复，发送消息后会自动显示在这里。</div>`;
    return;
  }

  const playingConv = state.playback?.playing ? state.playback.convId : "";
  const playingStep = state.playback?.playing ? Number(state.playback.stepIndex) : -999;

  listEl.innerHTML = state.replies
    .map((r) => {
      const isThisPlaying =
        playingConv === state.activeConversationId && playingStep === Number(r.stepIndex);
      return `
        <div class="reply-card ${isThisPlaying ? "is-playing" : ""}">
          <div class="reply-head">
            <div class="reply-meta">
              <span class="turn-pill">#${r.turn}</span>
              <span class="meta-time">${escapeHtml(r.time || "")}</span>
              <span class="meta-chars">${r.charCount} 字</span>
            </div>
            <div class="reply-actions">
              ${
                isThisPlaying
                  ? `<button class="btn btn-sm btn-danger" data-action="stop-reply">⏹ 停止</button>`
                  : `<button class="btn btn-sm btn-primary" data-action="play-reply" data-step="${r.stepIndex}">▶ 朗读</button>`
              }
            </div>
          </div>
          ${r.prompt ? `<div class="reply-prompt">问：${escapeHtml(r.prompt)}</div>` : ""}
          <div class="reply-preview">${escapeHtml(r.preview)}</div>
        </div>
      `;
    })
    .join("");
}

function renderSettingsTab() {
  const engineGrid = document.getElementById("engine-grid");
  if (engineGrid) {
    engineGrid.innerHTML = ENGINE_META.map((e) => {
      const active = state.config.engine === e.id;
      const badge =
        e.id === "edge" && !state.edgeAvailable
          ? `<span class="mini-warn">未安装</span>`
          : e.id === "gemini" && !state.geminiApiKeyConfigured
            ? `<span class="mini-warn">需 Key</span>`
            : "";
      return `
        <button class="engine-card ${active ? "active" : ""}" data-engine="${e.id}">
          <div class="engine-title">${escapeHtml(e.name)} ${badge}</div>
          <div class="engine-desc">${escapeHtml(e.desc)}</div>
        </button>
      `;
    }).join("");
  }

  // Voice picker based on selected (or effective) engine
  const voiceLabel = document.getElementById("voice-label");
  const voiceSelect = document.getElementById("voice-select");
  const activeEng = state.config.engine === "auto" ? state.effectiveEngine : state.config.engine;

  if (voiceSelect && voiceLabel) {
    let options = [];
    let selectedVal = "";
    let configKey = "edgeVoice";

    if (activeEng === "edge") {
      voiceLabel.textContent = "Edge 神经语音音色";
      options = state.voices.edge || [];
      selectedVal = state.config.edgeVoice || "zh-CN-XiaoxiaoNeural";
      configKey = "edgeVoice";
    } else if (activeEng === "gemini") {
      voiceLabel.textContent = "Gemini Studio 音色 (30种)";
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
    voiceSelect.innerHTML = options
      .map(
        (o) =>
          `<option value="${escapeHtml(o.id)}" ${o.id === selectedVal ? "selected" : ""}>${escapeHtml(o.label || o.id)}</option>`,
      )
      .join("");
  }

  // Sliders
  const speedSlider = document.getElementById("speed-slider");
  const speedVal = document.getElementById("speed-val");
  if (speedSlider && speedVal) {
    const sp = Number(state.config.speed ?? 1.0);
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

  // Toggles & inputs
  const setChk = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.checked = !!v;
  };
  setChk("chk-auto-read", state.config.autoRead);
  setChk("chk-stop-turn", state.config.stopOnNewTurn);
  setChk("chk-skip-code", state.config.skipCodeBlocks);

  const maxCharsEl = document.getElementById("inp-max-chars");
  if (maxCharsEl) maxCharsEl.value = String(state.config.maxChars ?? 1500);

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
  // Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeTab = btn.dataset.tab;
      renderTabs();
      if (state.activeTab === "settings") renderSettingsTab();
    });
  });

  // Top quick bar
  document.getElementById("btn-play-latest")?.addEventListener("click", async () => {
    try {
      await callTool("app_speak_reply", { conversationId: state.activeConversationId });
      showToast("开始朗读最新回复");
      setTimeout(() => refreshState(false), 350);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("btn-play-clip")?.addEventListener("click", async () => {
    try {
      await callTool("app_speak_clipboard", {});
      showToast("开始朗读剪贴板");
      setTimeout(() => refreshState(false), 350);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("btn-stop-top")?.addEventListener("click", async () => {
    try {
      await callTool("app_stop", {});
      state.playback = { playing: false };
      renderHeader();
      renderRepliesTab();
      showToast("已停止朗读");
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("btn-desktop-gui")?.addEventListener("click", async () => {
    try {
      await callTool("app_open_desktop_gui", {});
      showToast("已打开独立桌面悬浮窗");
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("auto-indicator")?.addEventListener("click", () => {
    patchConfig({ autoRead: !state.config.autoRead });
  });

  // Conversation switcher & refresh
  document.getElementById("conv-select")?.addEventListener("change", async (e) => {
    state.activeConversationId = e.target.value;
    await refreshState(false);
  });

  document.getElementById("btn-refresh-replies")?.addEventListener("click", async () => {
    await refreshState(false);
    showToast("已刷新回复列表");
  });

  // Reply list delegated clicks
  document.getElementById("replies-list")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    try {
      if (action === "play-reply") {
        const stepIndex = Number(btn.dataset.step);
        await callTool("app_speak_reply", {
          conversationId: state.activeConversationId,
          stepIndex,
        });
        showToast("正在朗读本条回复…");
        setTimeout(() => refreshState(false), 350);
      } else if (action === "stop-reply") {
        await callTool("app_stop", {});
        state.playback = { playing: false };
        renderHeader();
        renderRepliesTab();
      }
    } catch (err) {
      showToast(err.message, true);
    }
  });

  // Engine selector
  document.getElementById("engine-grid")?.addEventListener("click", (e) => {
    const card = e.target.closest("button[data-engine]");
    if (!card) return;
    patchConfig({ engine: card.dataset.engine });
  });

  // Voice selector
  document.getElementById("voice-select")?.addEventListener("change", (e) => {
    const key = e.target.dataset.configKey || "edgeVoice";
    patchConfig({ [key]: e.target.value });
  });

  // Speed slider + presets
  const speedSlider = document.getElementById("speed-slider");
  speedSlider?.addEventListener("input", (e) => {
    const v = Number(e.target.value);
    document.getElementById("speed-val").textContent = `${v.toFixed(2)}x`;
    debouncedPatch({ speed: v });
  });

  document.querySelectorAll("[data-speed-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const v = Number(btn.dataset.speedPreset);
      patchConfig({ speed: v });
    });
  });

  // Pitch slider + presets
  const pitchSlider = document.getElementById("pitch-slider");
  pitchSlider?.addEventListener("input", (e) => {
    const v = Number(e.target.value);
    document.getElementById("pitch-val").textContent = `${v >= 0 ? "+" : ""}${v} Hz`;
    debouncedPatch({ pitch: v });
  });

  document.querySelectorAll("[data-pitch-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const v = Number(btn.dataset.pitchPreset);
      patchConfig({ pitch: v });
    });
  });

  // Checkboxes
  document.getElementById("chk-auto-read")?.addEventListener("change", (e) => {
    patchConfig({ autoRead: e.target.checked });
  });
  document.getElementById("chk-stop-turn")?.addEventListener("change", (e) => {
    patchConfig({ stopOnNewTurn: e.target.checked });
  });
  document.getElementById("chk-skip-code")?.addEventListener("change", (e) => {
    patchConfig({ skipCodeBlocks: e.target.checked });
  });

  document.getElementById("inp-max-chars")?.addEventListener("change", (e) => {
    const n = Number(e.target.value) || 1500;
    patchConfig({ maxChars: n });
  });

  // Gemini key save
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

  // Preview sample
  document.getElementById("btn-preview-voice")?.addEventListener("click", async () => {
    try {
      await callTool("app_speak_text", {
        text: "你好，这是 Antigravity 朗读插件的试听语音，当前语速与音高调节已生效。",
      });
      showToast("正在试听当前音色…");
      setTimeout(() => refreshState(false), 350);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  // Custom speak tab
  document.getElementById("btn-speak-custom")?.addEventListener("click", async () => {
    const txt = document.getElementById("custom-text")?.value?.trim();
    if (!txt) {
      showToast("请先输入或粘贴文字", true);
      return;
    }
    try {
      await callTool("app_speak_text", { text: txt });
      showToast("开始朗读输入文本");
      setTimeout(() => refreshState(false), 350);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("btn-speak-clip-tab")?.addEventListener("click", async () => {
    try {
      await callTool("app_speak_clipboard", {});
      showToast("开始朗读剪贴板内容");
      setTimeout(() => refreshState(false), 350);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("btn-stop-custom")?.addEventListener("click", async () => {
    await callTool("app_stop", {});
    state.playback = { playing: false };
    renderHeader();
    showToast("已停止朗读");
  });
}

// Register MCP App handlers BEFORE connect()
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
    await refreshState(true);
    schedulePolling();
  } catch (err) {
    showToast("连接 MCP App 失败: " + err.message, true);
  }
}

init();
