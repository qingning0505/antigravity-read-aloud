(() => {
  // Cleanly dispose any previous hot-reloaded instance first
  try {
    globalThis.__raUiInject?.dispose?.();
  } catch {}

  const BRIDGE_NAME = "__raHostBridge";
  const BRIDGE_NONCE = "__RA_BRIDGE_NONCE__";
  const STYLE_ID = "ra-ui-inject-style";

  // Capture binding privately and remove global reference so arbitrary page scripts cannot invoke it
  const hostBridge = typeof globalThis[BRIDGE_NAME] === "function" ? globalThis[BRIDGE_NAME] : null;
  try {
    if (hostBridge) delete globalThis[BRIDGE_NAME];
  } catch {}

  const ENGINE_OPTIONS = [
    { id: "auto", label: "Auto" },
    { id: "kokoro", label: "Kokoro 本地" },
    { id: "onecore", label: "OneCore 极速" },
    { id: "edge", label: "Edge 神经" },
    { id: "gemini", label: "Gemini" },
    { id: "google", label: "Google" },
    { id: "sapi", label: "SAPI" },
  ];

  let reqSeq = 1;
  const pending = new Map();
  let disposed = false;
  let scanTimer = null;
  let popoverEl = null;
  let popoverAnchor = null;

  const state = {
    playing: false,
    replyKey: "",
    effectiveEngine: "kokoro",
    kokoroAvailable: true,
    edgeAvailable: true,
    geminiApiKeyConfigured: false,
    config: {
      autoRead: true,
      stopOnNewTurn: true,
      skipCodeBlocks: true,
      engine: "auto",
      kokoroVoice: "45",
      onecoreVoice: "Microsoft Yaoyao",
      edgeVoice: "zh-CN-XiaoxiaoNeural",
      geminiVoice: "Kore",
      googleLang: "auto",
      sapiVoice: "",
      speed: 1.05,
      pitch: 0,
    },
    voices: { kokoro: [], onecore: [], edge: [], gemini: [], google: [], sapi: [] },
  };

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
      else if (k === "title") node.title = v;
      else node.setAttribute(k, String(v));
    }
    return node;
  }

  // Native Google Material Symbols icon span (exact same font used by Antigravity)
  function gIcon(name, extraClass = "") {
    return el("span", `google-symbols ra-gsym ${extraClass}`.trim(), {
      text: name,
      "aria-hidden": "true",
    });
  }

  function injectStyles() {
    document.getElementById(STYLE_ID)?.remove();
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .ra-gsym {
        font-family: "Google Symbols", "Material Symbols Rounded", "Material Symbols Outlined", sans-serif;
        font-size: 16px;
        line-height: 1;
        font-weight: 400;
        font-style: normal;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        user-select: none;
        font-variation-settings: "FILL" 0, "wght" 400, "GRAD" 0, "opsz" 20;
      }
      .ra-reply-btn, .ra-comp-btn {
        appearance: none;
        border: none;
        background: transparent;
        color: var(--muted-foreground, rgba(160, 168, 180, 0.85));
        width: 26px;
        height: 26px;
        padding: 0;
        border-radius: 6px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background-color 0.14s ease, color 0.14s ease;
        flex-shrink: 0;
      }
      .ra-reply-btn:hover, .ra-comp-btn:hover {
        color: var(--foreground, #eef1f6);
        background: color-mix(in srgb, currentColor 11%, transparent);
      }
      .ra-reply-btn.ra-playing, .ra-comp-btn.ra-playing {
        color: var(--primary, #4c8bf5);
        background: color-mix(in srgb, var(--primary, #4c8bf5) 16%, transparent);
      }
      .ra-reply-btn.ra-playing .ra-gsym, .ra-comp-btn.ra-playing .ra-gsym {
        animation: raPulse 1.25s ease-in-out infinite;
      }
      @keyframes raPulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.65; transform: scale(1.1); }
      }
      .ra-composer-wrap {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        margin-left: 2px;
        padding: 1px 2px;
        border-radius: 8px;
      }
      .ra-comp-btn {
        width: 28px;
        height: 28px;
        border-radius: 7px;
      }
      .ra-popover {
        position: fixed;
        z-index: 2147483000;
        width: 320px;
        background: var(--card, var(--background, #1b1e24));
        color: var(--foreground, #eceff4);
        border: 1px solid var(--border, rgba(148, 163, 184, 0.24));
        border-radius: 12px;
        box-shadow: 0 12px 36px rgba(0, 0, 0, 0.38);
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        font-family: inherit;
        font-size: 12.5px;
      }
      .ra-pop-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .ra-pop-title {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
        font-size: 13px;
      }
      .ra-pop-actions {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .ra-pill-btn {
        appearance: none;
        border: 1px solid var(--border, rgba(148, 163, 184, 0.25));
        background: color-mix(in srgb, var(--foreground, #fff) 6%, transparent);
        color: var(--foreground, #eceff4);
        border-radius: 8px;
        padding: 5px 8px;
        font-size: 11.5px;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;
      }
      .ra-pill-btn:hover {
        border-color: var(--primary, #4c8bf5);
        background: color-mix(in srgb, var(--primary, #4c8bf5) 14%, transparent);
      }
      .ra-pill-btn.ra-active {
        background: var(--primary, #4c8bf5);
        border-color: var(--primary, #4c8bf5);
        color: #fff;
      }
      .ra-pill-btn.ra-danger {
        border-color: rgba(239, 68, 68, 0.45);
        color: #ef4444;
      }
      .ra-chip-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .ra-field-label {
        font-size: 11px;
        color: var(--muted-foreground, #9aa4b2);
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 3px;
      }
      .ra-select {
        width: 100%;
        background: var(--background, #14161a);
        color: var(--foreground, #eceff4);
        border: 1px solid var(--border, rgba(148, 163, 184, 0.25));
        border-radius: 7px;
        padding: 5px 8px;
        font-size: 12px;
        outline: none;
      }
      .ra-range {
        width: 100%;
        accent-color: var(--primary, #4c8bf5);
        cursor: pointer;
      }
      .ra-toggles {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-top: 2px;
      }
      .ra-toggle-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 12px;
        cursor: pointer;
      }
      .ra-toggle-row input {
        accent-color: var(--primary, #4c8bf5);
        cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  // -------------------------------------------------------------------------
  // Reply Copy-Button Discovery & Clean Text Extraction
  // -------------------------------------------------------------------------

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
      if (/^(?:Copy|复制|複製)$/i.test(s)) return 3; // Direct Copy button (highest priority!)
      if (/^(?:Good response|Bad response|有帮助|无帮助|有幫助|無幫助)$/i.test(s)) return 2;
    }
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
        if (r === 3) return b; // Exact Copy button!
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
      ".google-symbols",
      "button",
      "svg",
      ...(state.config.skipCodeBlocks ? ["pre"] : []),
    ].join(",");
    for (const n of clone.querySelectorAll(removeSel)) {
      if (n.tagName === "PRE") {
        const note = document.createTextNode(" （此处省略一段代码） ");
        n.replaceWith(note);
      } else {
        n.remove();
      }
    }
    return (clone.innerText || clone.textContent || "").replace(/\s+\n/g, "\n").trim();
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
      const copyBtn = findCopyAnchorForResponse(response);
      if (!copyBtn || !copyBtn.parentElement) continue;
      const row = copyBtn.parentElement;

      let btn = row.querySelector("button[data-ra-root='reply-btn']");
      if (!btn) {
        btn = el("button", "ra-reply-btn", {
          type: "button",
          "data-ra-root": "reply-btn",
          "aria-label": "朗读本条回复",
          title: "朗读本条回复 (Read Aloud)",
        });
        btn.appendChild(gIcon("volume_up"));
        btn.addEventListener("click", async (evt) => {
          evt.preventDefault();
          evt.stopPropagation();
          const txt = extractReplyText(response);
          if (!txt) return;
          const rk = makeReplyKey(txt);
          btn.dataset.raReplyKey = rk;
          if (state.playing && state.replyKey === rk) {
            await rpc("stop");
            state.playing = false;
            state.replyKey = "";
            updatePlayingIndicators();
            return;
          }
          state.playing = true;
          state.replyKey = rk;
          updatePlayingIndicators();
          await rpc("speak", { text: txt, replyKey: rk });
        });

        // Insert right beside the Copy button!
        copyBtn.insertAdjacentElement("afterend", btn);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Composer Toolbar Row (Underneath the Input Box)
  // -------------------------------------------------------------------------

  function syncComposerButtons() {
    for (const modelBtn of document.querySelectorAll("[data-testid='model-selector-trigger']")) {
      const card = modelBtn.closest(".surface-composer-card");
      if (!card) continue;

      let anchor = modelBtn;
      while (anchor.parentElement && anchor.parentElement !== card && getComputedStyle(anchor.parentElement).display !== "flex") {
        anchor = anchor.parentElement;
      }
      const row = anchor.parentElement;
      if (!row) continue;

      if (row.querySelector("[data-ra-root='composer-wrap']")) continue;

      const wrap = el("div", "ra-composer-wrap", { "data-ra-root": "composer-wrap" });

      const playBtn = el("button", "ra-comp-btn", {
        type: "button",
        "data-ra-role": "comp-play",
        "aria-label": "朗读最新回复 / 停止",
        title: "朗读最新回复 / 点击停止 (Read Aloud)",
      });
      playBtn.appendChild(gIcon("volume_up"));
      playBtn.addEventListener("click", async (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        if (state.playing) {
          await rpc("stop");
          state.playing = false;
          state.replyKey = "";
          updatePlayingIndicators();
        } else {
          await rpc("latest");
        }
      });

      const tuneBtn = el("button", "ra-comp-btn", {
        type: "button",
        "data-ra-role": "comp-tune",
        "aria-label": "语音设置 (引擎 / 语速 / 音高)",
        title: "语音朗读设置 (Kokoro / OneCore / Edge / Gemini / SAPI)",
      });
      tuneBtn.appendChild(gIcon("tune"));
      tuneBtn.addEventListener("click", (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        togglePopover(tuneBtn);
      });

      wrap.appendChild(playBtn);
      wrap.appendChild(tuneBtn);
      anchor.insertAdjacentElement("afterend", wrap);
    }
  }

  // -------------------------------------------------------------------------
  // Floating Quick Studio Popover (Above Composer Row)
  // -------------------------------------------------------------------------

  function closePopover() {
    if (popoverEl) {
      popoverEl.remove();
      popoverEl = null;
      popoverAnchor = null;
    }
  }

  function applyStatePayload(data) {
    if (!data || typeof data !== "object") return;
    if (data.effectiveEngine) state.effectiveEngine = data.effectiveEngine;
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

  function currentVoiceMeta() {
    const activeEng = state.config.engine === "auto" ? state.effectiveEngine : state.config.engine;
    if (activeEng === "kokoro") {
      return { label: "Kokoro 本地神经音色", key: "kokoroVoice", list: state.voices.kokoro || [], val: String(state.config.kokoroVoice || "45") };
    }
    if (activeEng === "onecore") {
      return { label: "Windows OneCore 极速音色", key: "onecoreVoice", list: state.voices.onecore || [], val: String(state.config.onecoreVoice || "Microsoft Yaoyao") };
    }
    if (activeEng === "edge") {
      return { label: "Edge 神经语音音色", key: "edgeVoice", list: state.voices.edge || [], val: String(state.config.edgeVoice || "zh-CN-XiaoxiaoNeural") };
    }
    if (activeEng === "gemini") {
      return { label: "Gemini Studio 音色", key: "geminiVoice", list: state.voices.gemini || [], val: String(state.config.geminiVoice || "Kore") };
    }
    if (activeEng === "google") {
      return { label: "Google 语言", key: "googleLang", list: state.voices.google || [], val: String(state.config.googleLang || "auto") };
    }
    return {
      label: "Windows SAPI 音色",
      key: "sapiVoice",
      list: [{ id: "", label: "系统默认语音" }, ...(state.voices.sapi || [])],
      val: String(state.config.sapiVoice || ""),
    };
  }

  async function savePatch(patch) {
    state.config = { ...state.config, ...patch };
    const res = await rpc("updateConfig", { patch }).catch(() => null);
    if (res) applyStatePayload(res);
    if (popoverEl && popoverAnchor) renderPopoverContents();
  }

  function renderPopoverContents() {
    if (!popoverEl) return;
    while (popoverEl.firstChild) popoverEl.firstChild.remove();

    // Header
    const head = el("div", "ra-pop-head");
    const title = el("div", "ra-pop-title");
    title.appendChild(gIcon("graphic_eq"));
    title.appendChild(el("span", "", { text: `Read Aloud · ${state.effectiveEngine}` }));
    const closeBtn = el("button", "ra-comp-btn", { type: "button", title: "关闭" });
    closeBtn.appendChild(gIcon("close"));
    closeBtn.addEventListener("click", closePopover);
    head.appendChild(title);
    head.appendChild(closeBtn);
    popoverEl.appendChild(head);

    // Quick actions
    const actRow = el("div", "ra-pop-actions");
    const mkAct = (icon, label, cls, onClick) => {
      const b = el("button", `ra-pill-btn ${cls}`.trim(), { type: "button" });
      b.appendChild(gIcon(icon));
      b.appendChild(el("span", "", { text: label }));
      b.addEventListener("click", onClick);
      return b;
    };
    actRow.appendChild(mkAct("play_arrow", "最新回复", "", () => void rpc("latest")));
    actRow.appendChild(mkAct("content_paste", "剪贴板", "", () => void rpc("clipboard")));
    actRow.appendChild(mkAct("stop_circle", "停止", "ra-danger", () => void rpc("stop")));
    actRow.appendChild(mkAct("open_in_new", "悬浮窗", "", () => void rpc("openGui")));
    popoverEl.appendChild(actRow);

    // Engine selector chips
    const engBlock = el("div");
    engBlock.appendChild(el("div", "ra-field-label", { text: "语音引擎（Kokoro / OneCore 零等待离线）" }));
    const chips = el("div", "ra-chip-grid");
    for (const opt of ENGINE_OPTIONS) {
      const b = el("button", `ra-pill-btn ${state.config.engine === opt.id ? "ra-active" : ""}`, {
        type: "button",
        text: opt.label,
      });
      b.addEventListener("click", () => void savePatch({ engine: opt.id }));
      chips.appendChild(b);
    }
    engBlock.appendChild(chips);
    popoverEl.appendChild(engBlock);

    // Voice selector
    const vm = currentVoiceMeta();
    const voiceBlock = el("div");
    voiceBlock.appendChild(el("div", "ra-field-label", { text: vm.label }));
    const sel = el("select", "ra-select");
    for (const v of vm.list) {
      const o = document.createElement("option");
      o.value = v.id;
      o.textContent = v.label || v.id;
      if (v.id === vm.val) o.selected = true;
      sel.appendChild(o);
    }
    sel.addEventListener("change", () => void savePatch({ [vm.key]: sel.value }));
    voiceBlock.appendChild(sel);
    popoverEl.appendChild(voiceBlock);

    // Speed slider
    const spBlock = el("div");
    const spHead = el("div", "ra-field-label");
    spHead.appendChild(el("span", "", { text: "语速 (Speed)" }));
    const spVal = el("span", "", { text: `${Number(state.config.speed || 1).toFixed(2)}x` });
    spHead.appendChild(spVal);
    const spRange = el("input", "ra-range", {
      type: "range", min: "0.5", max: "2.0", step: "0.05", value: String(state.config.speed || 1),
    });
    spRange.addEventListener("input", () => { spVal.textContent = `${Number(spRange.value).toFixed(2)}x`; });
    spRange.addEventListener("change", () => void savePatch({ speed: Number(spRange.value) }));
    spBlock.appendChild(spHead);
    spBlock.appendChild(spRange);
    popoverEl.appendChild(spBlock);

    // Pitch slider
    const ptBlock = el("div");
    const ptHead = el("div", "ra-field-label");
    ptHead.appendChild(el("span", "", { text: "音高 (Pitch)" }));
    const ptVal = el("span", "", { text: `${Number(state.config.pitch || 0) >= 0 ? "+" : ""}${Number(state.config.pitch || 0)} Hz` });
    ptHead.appendChild(ptVal);
    const ptRange = el("input", "ra-range", {
      type: "range", min: "-50", max: "50", step: "1", value: String(state.config.pitch || 0),
    });
    ptRange.addEventListener("input", () => {
      const v = Number(ptRange.value);
      ptVal.textContent = `${v >= 0 ? "+" : ""}${v} Hz`;
    });
    ptRange.addEventListener("change", () => void savePatch({ pitch: Number(ptRange.value) }));
    ptBlock.appendChild(ptHead);
    ptBlock.appendChild(ptRange);
    popoverEl.appendChild(ptBlock);

    // Toggles
    const toggles = el("div", "ra-toggles");
    const mkToggle = (label, key) => {
      const row = el("label", "ra-toggle-row");
      row.appendChild(el("span", "", { text: label }));
      const chk = el("input", "", { type: "checkbox" });
      chk.checked = Boolean(state.config[key]);
      chk.addEventListener("change", () => void savePatch({ [key]: chk.checked }));
      row.appendChild(chk);
      return row;
    };
    toggles.appendChild(mkToggle("每轮回复结束后自动朗读", "autoRead"));
    toggles.appendChild(mkToggle("发送新消息自动打断朗读", "stopOnNewTurn"));
    toggles.appendChild(mkToggle("自动跳过大段代码块", "skipCodeBlocks"));
    popoverEl.appendChild(toggles);

    // Preview button
    const foot = el("div", "ra-pop-actions");
    const prevBtn = mkAct("volume_up", "试听当前音色", "ra-active", () => {
      void rpc("speak", { text: "你好，这是 Antigravity 极速朗读试听，当前语速与音高已生效。" });
    });
    prevBtn.style.width = "100%";
    prevBtn.style.justifyContent = "center";
    foot.appendChild(prevBtn);
    popoverEl.appendChild(foot);
  }

  async function togglePopover(anchorBtn) {
    if (popoverEl && popoverAnchor === anchorBtn) {
      closePopover();
      return;
    }
    closePopover();
    popoverAnchor = anchorBtn;

    const data = await rpc("getState", { includeVoices: true }).catch(() => null);
    if (data) applyStatePayload(data);

    popoverEl = el("div", "ra-popover", { "data-ra-root": "popover" });
    renderPopoverContents();
    document.body.appendChild(popoverEl);

    const rect = anchorBtn.getBoundingClientRect();
    const popRect = popoverEl.getBoundingClientRect();
    const left = Math.max(12, Math.min(window.innerWidth - popRect.width - 12, rect.left - popRect.width / 2 + rect.width / 2));
    const top = Math.max(12, rect.top - popRect.height - 10);
    popoverEl.style.left = `${left}px`;
    popoverEl.style.top = `${top}px`;
  }

  function updatePlayingIndicators() {
    for (const btn of document.querySelectorAll("button[data-ra-root='reply-btn']")) {
      const isThis = state.playing && state.replyKey && btn.dataset.raReplyKey === state.replyKey;
      btn.classList.toggle("ra-playing", Boolean(isThis));
      const icon = btn.querySelector(".ra-gsym");
      if (icon) icon.textContent = isThis ? "stop_circle" : "volume_up";
      btn.title = isThis ? "点击停止朗读" : "朗读本条回复 (Read Aloud)";
    }
    for (const btn of document.querySelectorAll("button[data-ra-role='comp-play']")) {
      btn.classList.toggle("ra-playing", Boolean(state.playing));
      const icon = btn.querySelector(".ra-gsym");
      if (icon) icon.textContent = state.playing ? "graphic_eq" : "volume_up";
      btn.title = state.playing ? "正在朗读 · 点击停止" : "朗读最新回复 (Read Aloud)";
    }
  }

  function onStatus(st) {
    if (!st) return;
    state.playing = Boolean(st.playing);
    state.replyKey = st.replyKey || "";
    if (st.effectiveEngine) state.effectiveEngine = st.effectiveEngine;
    if (typeof st.autoRead === "boolean") state.config.autoRead = st.autoRead;
    updatePlayingIndicators();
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
    if (evt.key === "Escape" && popoverEl) closePopover();
  }

  injectStyles();
  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement || document.body, { childList: true, subtree: true });
  document.addEventListener("click", onDocClick, true);
  document.addEventListener("keydown", onKeyDown, true);
  scheduleScan();

  // Initial lightweight state fetch
  void rpc("getState", { includeVoices: false }).then((d) => {
    if (d) { applyStatePayload(d); updatePlayingIndicators(); }
  }).catch(() => {});

  globalThis.__raUiInject = {
    version: "2.0.0",
    onReply,
    onStatus,
    rescan: scheduleScan,
    dispose() {
      disposed = true;
      clearTimeout(scanTimer);
      observer.disconnect();
      document.removeEventListener("click", onDocClick, true);
      document.removeEventListener("keydown", onKeyDown, true);
      closePopover();
      document.getElementById(STYLE_ID)?.remove();
      for (const n of document.querySelectorAll("[data-ra-root]")) n.remove();
    },
  };
})();
