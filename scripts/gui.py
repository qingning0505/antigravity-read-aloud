#!/usr/bin/env python3
"""
Standalone Desktop Floating GUI for Antigravity Read Aloud Studio (v2.1).
Pure Python Tkinter (zero extra GUI dependencies).
Features:
  - Always-on-top toggle & compact floating toolbar mode
  - All 6 TTS engines: Edge Neural, Windows OneCore, Kokoro Local, Gemini Studio, Google, SAPI
  - Dynamic voice picker per engine
  - Debounced live Speed (0.5x - 2.0x) and Pitch (-50Hz - +50Hz) sliders
  - Per-reply playback list from Antigravity's latest conversation
  - One-click Play Latest Reply, Play Clipboard, Stop, Preview Voice
"""

from __future__ import annotations

import sys
import threading
import tkinter as tk
from tkinter import ttk
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tts_engine  # noqa: E402

BG = "#14161a"
BG2 = "#1c1f26"
BG3 = "#252933"
FG = "#eceff4"
FG2 = "#9aa4b2"
ACCENT = "#4c8bf5"
OK = "#22c55e"
DANGER = "#ef4444"

ENGINE_LABELS = [
    ("auto", "Auto 智能"),
    ("edge", "Edge 神经"),
    ("onecore", "OneCore 极速"),
    ("kokoro", "Kokoro 本地"),
    ("gemini", "Gemini 云端"),
    ("google", "Google"),
    ("sapi", "SAPI"),
]


class ReadAloudApp(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title("Antigravity Read Aloud Studio")
        self.configure(bg=BG)
        self.geometry("490x710")
        self.minsize(370, 56)

        self.cfg = tts_engine.load_config()
        self.onecore_voices: list[dict[str, str]] = []
        self.sapi_voices: list[dict[str, str]] = []
        self.replies: list[dict] = []
        self.active_conv_id = ""
        self.compact_mode = False
        self.always_on_top = tk.BooleanVar(value=True)
        self.attributes("-topmost", True)

        self.engine_var = tk.StringVar(value=str(self.cfg.get("engine", "auto")))
        self.voice_var = tk.StringVar(value="")
        self.speed_var = tk.DoubleVar(value=float(self.cfg.get("speed", 1.0)))
        self.pitch_var = tk.IntVar(value=int(self.cfg.get("pitch", 0)))
        self.auto_read_var = tk.BooleanVar(value=bool(self.cfg.get("autoRead", True)))
        self.stop_turn_var = tk.BooleanVar(value=bool(self.cfg.get("stopOnNewTurn", True)))
        self.skip_code_var = tk.BooleanVar(value=bool(self.cfg.get("skipCodeBlocks", True)))
        self.gemini_key_var = tk.StringVar(value="")

        self._voice_id_map: dict[str, str] = {}
        self._speed_job: str | None = None
        self._pitch_job: str | None = None
        self._setup_style()
        self._build_ui()
        self._load_async_data()
        self._poll_status()

    def _setup_style(self) -> None:
        style = ttk.Style(self)
        try:
            style.theme_use("clam")
        except Exception:
            pass
        style.configure("TFrame", background=BG)
        style.configure("Card.TFrame", background=BG2)
        style.configure("TLabel", background=BG, foreground=FG, font=("Segoe UI", 9))
        style.configure("Card.TLabel", background=BG2, foreground=FG, font=("Segoe UI", 9))
        style.configure("Muted.TLabel", background=BG2, foreground=FG2, font=("Segoe UI", 8))
        style.configure("Title.TLabel", background=BG2, foreground=FG, font=("Segoe UI", 10, "bold"))
        style.configure(
            "TCombobox",
            fieldbackground=BG3,
            background=BG3,
            foreground=FG,
            arrowcolor=FG,
        )
        style.map("TCombobox", fieldbackground=[("readonly", BG3)], foreground=[("readonly", FG)])
        style.configure(
            "TCheckbutton",
            background=BG2,
            foreground=FG,
            font=("Segoe UI", 9),
        )
        style.map("TCheckbutton", background=[("active", BG2)])

    def _btn(self, parent, text, cmd, bg=BG3, fg=FG, padx=10, pady=5) -> tk.Button:
        return tk.Button(
            parent,
            text=text,
            command=cmd,
            bg=bg,
            fg=fg,
            activebackground=ACCENT,
            activeforeground="#ffffff",
            relief="flat",
            bd=0,
            padx=padx,
            pady=pady,
            cursor="hand2",
            font=("Segoe UI", 9),
        )

    def _build_ui(self) -> None:
        # Compact floating bar (always visible at top)
        self.bar = tk.Frame(self, bg=BG2, padx=8, pady=7, highlightbackground="#2d3340", highlightthickness=1)
        self.bar.pack(fill="x", padx=8, pady=(8, 4))

        top_row = tk.Frame(self.bar, bg=BG2)
        top_row.pack(fill="x")

        self.status_lbl = tk.Label(top_row, text="● 就绪", bg=BG2, fg=FG2, font=("Segoe UI", 9, "bold"))
        self.status_lbl.pack(side="left")

        self.compact_btn = self._btn(top_row, "⊟ 精简", self._toggle_compact, padx=7, pady=2)
        self.compact_btn.pack(side="right", padx=(4, 0))

        self.pin_btn = self._btn(top_row, "📌 置顶", self._toggle_topmost, bg="#20324d", fg=ACCENT, padx=7, pady=2)
        self.pin_btn.pack(side="right")

        btn_row = tk.Frame(self.bar, bg=BG2)
        btn_row.pack(fill="x", pady=(6, 0))

        self._btn(btn_row, "▶ 最新回复", self._play_latest, bg=ACCENT, fg="#ffffff", padx=10, pady=4).pack(side="left", padx=(0, 5))
        self._btn(btn_row, "📋 剪贴板", self._play_clipboard, padx=9, pady=4).pack(side="left", padx=(0, 5))
        self._btn(btn_row, "⏹ 停止", self._stop, bg="#3b1d22", fg=DANGER, padx=9, pady=4).pack(side="left", padx=(0, 5))
        self._btn(btn_row, "🔊 试听", self._preview, padx=9, pady=4).pack(side="left")

        # Expandable main body
        self.body = tk.Frame(self, bg=BG)
        self.body.pack(fill="both", expand=True, padx=8, pady=(2, 8))

        # --- Engine & Voice Card ---
        eng_card = tk.Frame(self.body, bg=BG2, padx=10, pady=9, highlightbackground="#2d3340", highlightthickness=1)
        eng_card.pack(fill="x", pady=(0, 6))

        tk.Label(eng_card, text="语音引擎与音色", bg=BG2, fg=FG, font=("Segoe UI", 9, "bold")).pack(anchor="w")

        eng_row = tk.Frame(eng_card, bg=BG2)
        eng_row.pack(fill="x", pady=(6, 6))
        for col in range(4):
            eng_row.columnconfigure(col, weight=1)
        self.engine_buttons: dict[str, tk.Button] = {}
        for idx, (eid, elabel) in enumerate(ENGINE_LABELS):
            r, c = divmod(idx, 4)
            b = self._btn(eng_row, elabel, lambda e=eid: self._select_engine(e), padx=6, pady=4)
            b.grid(row=r, column=c, sticky="ew", padx=(0, 4 if c < 3 else 0), pady=(0, 4 if r == 0 else 0))
            self.engine_buttons[eid] = b

        voice_row = tk.Frame(eng_card, bg=BG2)
        voice_row.pack(fill="x")
        self.voice_title_lbl = tk.Label(voice_row, text="音色：", bg=BG2, fg=FG2, font=("Segoe UI", 9))
        self.voice_title_lbl.pack(side="left")
        self.voice_combo = ttk.Combobox(voice_row, textvariable=self.voice_var, state="readonly")
        self.voice_combo.pack(side="left", fill="x", expand=True, padx=(4, 0))
        self.voice_combo.bind("<<ComboboxSelected>>", self._on_voice_change)

        # --- Speed & Pitch Sliders Card ---
        sl_card = tk.Frame(self.body, bg=BG2, padx=10, pady=9, highlightbackground="#2d3340", highlightthickness=1)
        sl_card.pack(fill="x", pady=(0, 6))

        sp_head = tk.Frame(sl_card, bg=BG2)
        sp_head.pack(fill="x")
        tk.Label(sp_head, text="语速 (Speed)", bg=BG2, fg=FG, font=("Segoe UI", 9, "bold")).pack(side="left")
        self.speed_lbl = tk.Label(sp_head, text=f"{self.speed_var.get():.2f}x", bg=BG2, fg=ACCENT, font=("Segoe UI", 9, "bold"))
        self.speed_lbl.pack(side="right")

        sp_scale = tk.Scale(
            sl_card,
            from_=0.5,
            to=2.0,
            resolution=0.05,
            orient="horizontal",
            variable=self.speed_var,
            command=self._on_speed_slide,
            bg=BG2,
            fg=FG,
            troughcolor=BG3,
            activebackground=ACCENT,
            highlightthickness=0,
            showvalue=False,
        )
        sp_scale.pack(fill="x", pady=(2, 6))

        pt_head = tk.Frame(sl_card, bg=BG2)
        pt_head.pack(fill="x")
        tk.Label(pt_head, text="音高 (Pitch · Edge / OneCore / SAPI)", bg=BG2, fg=FG, font=("Segoe UI", 9, "bold")).pack(side="left")
        self.pitch_lbl = tk.Label(pt_head, text=f"{self.pitch_var.get():+d} Hz", bg=BG2, fg=ACCENT, font=("Segoe UI", 9, "bold"))
        self.pitch_lbl.pack(side="right")

        pt_scale = tk.Scale(
            sl_card,
            from_=-50,
            to=50,
            resolution=1,
            orient="horizontal",
            variable=self.pitch_var,
            command=self._on_pitch_slide,
            bg=BG2,
            fg=FG,
            troughcolor=BG3,
            activebackground=ACCENT,
            highlightthickness=0,
            showvalue=False,
        )
        pt_scale.pack(fill="x", pady=(2, 4))

        # --- Toggles & Gemini Key Card ---
        opt_card = tk.Frame(self.body, bg=BG2, padx=10, pady=8, highlightbackground="#2d3340", highlightthickness=1)
        opt_card.pack(fill="x", pady=(0, 6))

        chk_row = tk.Frame(opt_card, bg=BG2)
        chk_row.pack(fill="x")
        ttk.Checkbutton(chk_row, text="自动朗读回复", variable=self.auto_read_var, command=self._save_toggles).pack(side="left", padx=(0, 10))
        ttk.Checkbutton(chk_row, text="新消息打断", variable=self.stop_turn_var, command=self._save_toggles).pack(side="left", padx=(0, 10))
        ttk.Checkbutton(chk_row, text="跳过代码块", variable=self.skip_code_var, command=self._save_toggles).pack(side="left")

        key_row = tk.Frame(opt_card, bg=BG2)
        key_row.pack(fill="x", pady=(7, 0))
        tk.Label(key_row, text="Gemini Key:", bg=BG2, fg=FG2, font=("Segoe UI", 9)).pack(side="left")
        key_entry = tk.Entry(key_row, textvariable=self.gemini_key_var, show="*", bg=BG3, fg=FG, insertbackground=FG, relief="flat")
        key_entry.pack(side="left", fill="x", expand=True, padx=6, ipady=3)
        self._btn(key_row, "保存 Key", self._save_gemini_key, padx=8, pady=2).pack(side="right")

        # --- Per-Reply List Card ---
        rep_card = tk.Frame(self.body, bg=BG2, padx=10, pady=8, highlightbackground="#2d3340", highlightthickness=1)
        rep_card.pack(fill="both", expand=True)

        rep_head = tk.Frame(rep_card, bg=BG2)
        rep_head.pack(fill="x", pady=(0, 5))
        tk.Label(rep_head, text="本对话每轮回复（双击或点击朗读）", bg=BG2, fg=FG, font=("Segoe UI", 9, "bold")).pack(side="left")
        self._btn(rep_head, "🔄 刷新", self._refresh_replies, padx=7, pady=2).pack(side="right")
        self._btn(rep_head, "▶ 朗读选中", self._play_selected_reply, bg=ACCENT, fg="#ffffff", padx=8, pady=2).pack(side="right", padx=(0, 5))

        list_wrap = tk.Frame(rep_card, bg=BG2)
        list_wrap.pack(fill="both", expand=True)

        scrollbar = tk.Scrollbar(list_wrap, bg=BG3)
        scrollbar.pack(side="right", fill="y")

        self.reply_listbox = tk.Listbox(
            list_wrap,
            bg=BG3,
            fg=FG,
            selectbackground=ACCENT,
            selectforeground="#ffffff",
            relief="flat",
            bd=0,
            highlightthickness=0,
            font=("Segoe UI", 9),
            yscrollcommand=scrollbar.set,
        )
        self.reply_listbox.pack(side="left", fill="both", expand=True)
        scrollbar.config(command=self.reply_listbox.yview)
        self.reply_listbox.bind("<Double-Button-1>", lambda _e: self._play_selected_reply())

        self._refresh_engine_buttons()

    def _load_async_data(self) -> None:
        def _bg():
            oc = tts_engine.list_onecore_voices()
            sapi = tts_engine.list_sapi_voices()
            data = tts_engine.get_conversation_replies("", limit=30)
            self.after(0, lambda: self._apply_loaded_data(oc, sapi, data))

        threading.Thread(target=_bg, daemon=True).start()

    def _apply_loaded_data(self, oc: list[dict], sapi: list[dict], replies_data: dict) -> None:
        self.onecore_voices = oc
        self.sapi_voices = sapi
        self._populate_voices()
        self._render_replies(replies_data)

    def _refresh_replies(self) -> None:
        def _bg():
            data = tts_engine.get_conversation_replies("", limit=30)
            self.after(0, lambda: self._render_replies(data))

        threading.Thread(target=_bg, daemon=True).start()

    def _render_replies(self, data: dict) -> None:
        self.active_conv_id = data.get("conversationId", "")
        self.replies = data.get("replies", [])
        self.reply_listbox.delete(0, "end")
        for r in self.replies:
            snippet = r.get("preview", "").replace("\n", " ")[:70]
            self.reply_listbox.insert("end", f" #{r['turn']} [{r.get('time', '')}] ({r['charCount']}字)  {snippet}")

    def _refresh_engine_buttons(self) -> None:
        cur = self.engine_var.get()
        for eid, btn in self.engine_buttons.items():
            if eid == cur:
                btn.configure(bg=ACCENT, fg="#ffffff")
            else:
                btn.configure(bg=BG3, fg=FG)

    def _apply_patch(self, patch: dict) -> None:
        try:
            self.cfg = tts_engine.apply_config_patch(patch)
        except Exception as e:
            self.status_lbl.configure(text=f"保存失败: {e}", fg=DANGER)

    def _select_engine(self, engine_id: str) -> None:
        self.engine_var.set(engine_id)
        self._apply_patch({"engine": engine_id})
        self._refresh_engine_buttons()
        self._populate_voices()

    def _populate_voices(self) -> None:
        eff = tts_engine.get_effective_engine(self.cfg)
        self._voice_id_map.clear()

        if eff == "edge":
            self.voice_title_lbl.configure(text="Edge 音色：")
            items = tts_engine.EDGE_VOICES
            cur_id = str(self.cfg.get("edgeVoice") or "zh-CN-XiaoxiaoNeural")
        elif eff == "onecore":
            self.voice_title_lbl.configure(text="OneCore 音色：")
            items = self.onecore_voices or [{"id": "Microsoft Yaoyao", "label": "Microsoft Yaoyao (zh-CN)"}]
            cur_id = str(self.cfg.get("onecoreVoice") or "Microsoft Yaoyao")
        elif eff == "kokoro":
            self.voice_title_lbl.configure(text="Kokoro 音色：")
            items = tts_engine.KOKORO_VOICES
            cur_id = str(self.cfg.get("kokoroVoice") or "45")
        elif eff == "gemini":
            self.voice_title_lbl.configure(text="Gemini 音色：")
            items = tts_engine.GEMINI_PREBUILT_VOICES
            cur_id = str(self.cfg.get("geminiVoice") or "Kore")
        elif eff == "google":
            self.voice_title_lbl.configure(text="Google 语言：")
            items = tts_engine.GOOGLE_LANGS
            cur_id = str(self.cfg.get("googleLang") or "auto")
        else:
            self.voice_title_lbl.configure(text="SAPI 音色：")
            items = [{"id": "", "label": "系统默认语音"}] + self.sapi_voices
            cur_id = str(self.cfg.get("sapiVoice") or "")

        labels = []
        selected_label = ""
        for item in items:
            lbl = item.get("label") or item["id"]
            self._voice_id_map[lbl] = item["id"]
            labels.append(lbl)
            if item["id"] == cur_id:
                selected_label = lbl

        self.voice_combo["values"] = labels
        if selected_label:
            self.voice_var.set(selected_label)
        elif labels:
            self.voice_var.set(labels[0])

    def _on_voice_change(self, _event=None) -> None:
        lbl = self.voice_var.get()
        vid = self._voice_id_map.get(lbl, lbl)
        eff = tts_engine.get_effective_engine(self.cfg)
        key_map = {
            "edge": "edgeVoice",
            "onecore": "onecoreVoice",
            "kokoro": "kokoroVoice",
            "gemini": "geminiVoice",
            "google": "googleLang",
        }
        self._apply_patch({key_map.get(eff, "sapiVoice"): vid})

    def _on_speed_slide(self, val: str) -> None:
        sp = round(float(val), 2)
        self.speed_lbl.configure(text=f"{sp:.2f}x")
        if self._speed_job is not None:
            self.after_cancel(self._speed_job)
        self._speed_job = self.after(200, lambda v=sp: self._apply_patch({"speed": v}))

    def _on_pitch_slide(self, val: str) -> None:
        pt = int(float(val))
        self.pitch_lbl.configure(text=f"{pt:+d} Hz")
        if self._pitch_job is not None:
            self.after_cancel(self._pitch_job)
        self._pitch_job = self.after(200, lambda v=pt: self._apply_patch({"pitch": v}))

    def _save_toggles(self) -> None:
        self._apply_patch({
            "autoRead": bool(self.auto_read_var.get()),
            "stopOnNewTurn": bool(self.stop_turn_var.get()),
            "skipCodeBlocks": bool(self.skip_code_var.get()),
        })

    def _save_gemini_key(self) -> None:
        key = self.gemini_key_var.get().strip()
        if not key:
            return
        self._apply_patch({"geminiApiKey": key})
        self.gemini_key_var.set("")
        self.status_lbl.configure(text="✓ Gemini Key 已保存", fg=OK)

    def _toggle_topmost(self) -> None:
        val = not self.always_on_top.get()
        self.always_on_top.set(val)
        self.attributes("-topmost", val)
        self.pin_btn.configure(bg="#20324d" if val else BG3, fg=ACCENT if val else FG2)

    def _toggle_compact(self) -> None:
        self.compact_mode = not self.compact_mode
        if self.compact_mode:
            self.body.pack_forget()
            self.geometry("390x92")
            self.compact_btn.configure(text="⊞ 展开")
        else:
            self.body.pack(fill="both", expand=True, padx=8, pady=(2, 8))
            self.geometry("490x710")
            self.compact_btn.configure(text="⊟ 精简")

    def _play_latest(self) -> None:
        self._refresh_replies()
        data = tts_engine.get_conversation_replies(self.active_conv_id, limit=1)
        reps = data.get("replies", [])
        if not reps:
            self.status_lbl.configure(text="暂无可朗读回复", fg=DANGER)
            return
        r = reps[0]
        self.cfg = tts_engine.load_config()
        cleaned = tts_engine.clean_markdown_for_speech(
            r["rawContent"],
            skip_code_blocks=bool(self.cfg.get("skipCodeBlocks", True)),
            max_chars=int(self.cfg.get("maxChars", 0)),
        )
        tts_engine.mark_manual_action()
        tts_engine.spawn_detached_worker(cleaned, conv_id=data.get("conversationId", ""), step_index=r["stepIndex"], raw=True)

    def _play_selected_reply(self) -> None:
        sel = self.reply_listbox.curselection()
        if not sel:
            self._play_latest()
            return
        idx = sel[0]
        if idx >= len(self.replies):
            return
        r = self.replies[idx]
        self.cfg = tts_engine.load_config()
        cleaned = tts_engine.clean_markdown_for_speech(
            r["rawContent"],
            skip_code_blocks=bool(self.cfg.get("skipCodeBlocks", True)),
            max_chars=int(self.cfg.get("maxChars", 0)),
        )
        tts_engine.mark_manual_action()
        tts_engine.spawn_detached_worker(cleaned, conv_id=self.active_conv_id, step_index=r["stepIndex"], raw=True)

    def _play_clipboard(self) -> None:
        txt = tts_engine.get_clipboard_text().strip()
        if not txt:
            self.status_lbl.configure(text="剪贴板为空", fg=DANGER)
            return
        self.cfg = tts_engine.load_config()
        cleaned = tts_engine.clean_markdown_for_speech(
            txt,
            skip_code_blocks=bool(self.cfg.get("skipCodeBlocks", True)),
            max_chars=int(self.cfg.get("maxChars", 0)),
        )
        tts_engine.mark_manual_action()
        tts_engine.spawn_detached_worker(cleaned, raw=True)

    def _preview(self) -> None:
        tts_engine.mark_manual_action()
        tts_engine.spawn_detached_worker(
            "你好，这是 Antigravity 朗读控制台的试听语音，当前语速与音高设置已生效。",
            raw=True,
        )

    def _stop(self) -> None:
        tts_engine.mark_manual_action()
        tts_engine.stop_playback()
        self.status_lbl.configure(text="● 已停止", fg=FG2)

    def _poll_status(self) -> None:
        st = tts_engine.get_playback_status()
        if st.get("playing"):
            eng = st.get("engine", "")
            v = st.get("voice", "")
            self.status_lbl.configure(text=f"🔊 朗读中 ({eng} · {v})", fg=OK)
        else:
            self.cfg = tts_engine.load_config()
            eff = tts_engine.get_effective_engine(self.cfg)
            self.status_lbl.configure(text=f"● 就绪 · {eff}", fg=FG2)
        self.after(900, self._poll_status)


def main() -> int:
    app = ReadAloudApp()
    app.mainloop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
