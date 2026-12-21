#!/usr/bin/env python3
"""Standalone desktop floating window for Antigravity Read Aloud Studio (Tkinter)."""

from __future__ import annotations

import sys
import threading
import tkinter as tk
from tkinter import ttk
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tts_engine  # noqa: E402

# Antigravity / Google Material Dark palette
BG = "#131314"
SURFACE = "#1e1f20"
SURFACE2 = "#282a2c"
BORDER = "#333537"
FG = "#e3e3e3"
FG2 = "#9aa0a6"
ACCENT = "#8ab4f8"
ACCENT_FG = "#131314"
OK = "#81c995"
DANGER = "#f28b82"

PITCH_ENGINES = {"edge", "onecore", "sapi"}

I18N = {
    "zh-CN": {
        "title": "Read Aloud · 语音朗读",
        "ready": "就绪",
        "playing": "朗读中",
        "stopped": "已停止",
        "compact": "精简",
        "expand": "展开",
        "pin": "置顶",
        "latest": "最新回复",
        "clipboard": "剪贴板",
        "stop": "停止",
        "preview": "试听",
        "engine": "引擎",
        "voice": "音色",
        "googleLang": "语言",
        "speed": "语速",
        "pitch": "音高",
        "autoRead": "自动朗读",
        "interrupt": "新消息打断",
        "skipCode": "跳过代码块",
        "skipInline": "跳过哈希代码",
        "skipParens": "跳过括号",
        "skipTables": "跳过表格",
        "saveKey": "保存",
        "keySaved": "Gemini Key 已保存",
        "replies": "本对话回复",
        "readSelected": "朗读选中",
        "refresh": "刷新",
        "noReplies": "暂无可朗读回复",
        "emptyClip": "剪贴板为空",
        "systemDefault": "系统默认",
        "auto": "自动",
        "charsUnit": "字",
        "sample": "你好，这是语音朗读试听，当前音色与语速设置已生效。",
    },
    "en": {
        "title": "Read Aloud",
        "ready": "Ready",
        "playing": "Playing",
        "stopped": "Stopped",
        "compact": "Compact",
        "expand": "Expand",
        "pin": "Pin",
        "latest": "Latest",
        "clipboard": "Clipboard",
        "stop": "Stop",
        "preview": "Preview",
        "engine": "Engine",
        "voice": "Voice",
        "googleLang": "Language",
        "speed": "Speed",
        "pitch": "Pitch",
        "autoRead": "Auto-read",
        "interrupt": "Interrupt",
        "skipCode": "Skip code",
        "skipInline": "Skip hashes",
        "skipParens": "Skip parens",
        "skipTables": "Skip tables",
        "saveKey": "Save",
        "keySaved": "Gemini Key saved",
        "replies": "Replies",
        "readSelected": "Read",
        "refresh": "Refresh",
        "noReplies": "No replies available",
        "emptyClip": "Clipboard is empty",
        "systemDefault": "System default",
        "auto": "Auto",
        "charsUnit": " chars",
        "sample": "Hello, this is a Read Aloud voice preview with your current settings.",
    },
}

ENGINE_IDS = ["auto", "edge", "onecore", "kokoro", "gemini", "google", "sapi"]
ENGINE_NAMES = {
    "edge": "Edge",
    "onecore": "OneCore",
    "kokoro": "Kokoro",
    "gemini": "Gemini",
    "google": "Google",
    "sapi": "SAPI",
}


class ReadAloudApp(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.cfg = tts_engine.load_config()
        self.lang = tts_engine.resolve_ui_lang(self.cfg)
        self.title(self._t("title"))
        self.configure(bg=BG)
        self.geometry("460x680")
        self.minsize(360, 56)

        self.onecore_voices: list[dict[str, str]] = []
        self.sapi_voices: list[dict[str, str]] = []
        self.replies: list[dict] = []
        self.active_conv_id = ""
        self.compact_mode = False
        self.always_on_top = tk.BooleanVar(value=True)
        self.attributes("-topmost", True)

        self.engine_var = tk.StringVar(value=str(self.cfg.get("engine", "auto")))
        self.voice_var = tk.StringVar(value="")
        self.speed_var = tk.DoubleVar(value=float(self.cfg.get("speed", 1.05)))
        self.pitch_var = tk.IntVar(value=int(self.cfg.get("pitch", 0)))
        self.auto_read_var = tk.BooleanVar(value=bool(self.cfg.get("autoRead", True)))
        self.stop_turn_var = tk.BooleanVar(value=bool(self.cfg.get("stopOnNewTurn", True)))
        self.skip_code_var = tk.BooleanVar(value=bool(self.cfg.get("skipCodeBlocks", True)))
        self.skip_inline_var = tk.BooleanVar(value=bool(self.cfg.get("skipInlineTech", True)))
        self.skip_parens_var = tk.BooleanVar(value=bool(self.cfg.get("skipParentheticals", False)))
        self.skip_tables_var = tk.BooleanVar(value=bool(self.cfg.get("skipTables", False)))
        self.gemini_key_var = tk.StringVar(value="")

        self._voice_id_map: dict[str, str] = {}
        self._speed_job: str | None = None
        self._pitch_job: str | None = None
        self._setup_style()
        self._build_ui()
        self._load_async_data()
        self._poll_status()

    def _t(self, key: str) -> str:
        return I18N.get(self.lang, I18N["en"]).get(key, key)

    def _eng_label(self, eid: str) -> str:
        return self._t("auto") if eid == "auto" else ENGINE_NAMES.get(eid, eid)

    def _voice_label(self, item: dict[str, str]) -> str:
        if self.lang == "en" and item.get("labelEn"):
            return item["labelEn"]
        return item.get("label") or item["id"]

    def _setup_style(self) -> None:
        style = ttk.Style(self)
        try:
            style.theme_use("clam")
        except Exception:
            pass
        style.configure("TCombobox", fieldbackground=SURFACE2, background=SURFACE2, foreground=FG, arrowcolor=FG)
        style.map("TCombobox", fieldbackground=[("readonly", SURFACE2)], foreground=[("readonly", FG)])
        style.configure("TCheckbutton", background=SURFACE, foreground=FG, font=("Segoe UI", 9))
        style.map("TCheckbutton", background=[("active", SURFACE)])

    def _btn(self, parent, text, cmd, bg=SURFACE2, fg=FG, padx=10, pady=4) -> tk.Button:
        return tk.Button(
            parent,
            text=text,
            command=cmd,
            bg=bg,
            fg=fg,
            activebackground=ACCENT,
            activeforeground=ACCENT_FG,
            relief="flat",
            bd=0,
            padx=padx,
            pady=pady,
            cursor="hand2",
            font=("Segoe UI", 9),
        )

    def _build_ui(self) -> None:
        self.bar = tk.Frame(self, bg=SURFACE, padx=10, pady=8, highlightbackground=BORDER, highlightthickness=1)
        self.bar.pack(fill="x", padx=10, pady=(10, 6))

        top_row = tk.Frame(self.bar, bg=SURFACE)
        top_row.pack(fill="x")

        self.status_lbl = tk.Label(top_row, text=self._t("ready"), bg=SURFACE, fg=FG2, font=("Segoe UI", 9, "bold"))
        self.status_lbl.pack(side="left")

        self.compact_btn = self._btn(top_row, self._t("compact"), self._toggle_compact, padx=8, pady=2)
        self.compact_btn.pack(side="right", padx=(4, 0))

        self.pin_btn = self._btn(top_row, self._t("pin"), self._toggle_topmost, bg="#243447", fg=ACCENT, padx=8, pady=2)
        self.pin_btn.pack(side="right")

        btn_row = tk.Frame(self.bar, bg=SURFACE)
        btn_row.pack(fill="x", pady=(8, 0))

        self._btn(btn_row, f"▶ {self._t('latest')}", self._play_latest, bg=ACCENT, fg=ACCENT_FG).pack(side="left", padx=(0, 5))
        self._btn(btn_row, self._t("clipboard"), self._play_clipboard).pack(side="left", padx=(0, 5))
        self._btn(btn_row, f"■ {self._t('stop')}", self._stop, bg="#362223", fg=DANGER).pack(side="left", padx=(0, 5))
        self._btn(btn_row, self._t("preview"), self._preview).pack(side="left")

        self.body = tk.Frame(self, bg=BG)
        self.body.pack(fill="both", expand=True, padx=10, pady=(0, 10))

        eng_card = tk.Frame(self.body, bg=SURFACE, padx=10, pady=9, highlightbackground=BORDER, highlightthickness=1)
        eng_card.pack(fill="x", pady=(0, 6))

        tk.Label(eng_card, text=self._t("engine"), bg=SURFACE, fg=FG2, font=("Segoe UI", 8, "bold")).pack(anchor="w")

        eng_row = tk.Frame(eng_card, bg=SURFACE)
        eng_row.pack(fill="x", pady=(6, 8))
        for col in range(4):
            eng_row.columnconfigure(col, weight=1)
        self.engine_buttons: dict[str, tk.Button] = {}
        for idx, eid in enumerate(ENGINE_IDS):
            r, c = divmod(idx, 4)
            b = self._btn(eng_row, self._eng_label(eid), lambda e=eid: self._select_engine(e), padx=6, pady=4)
            b.grid(row=r, column=c, sticky="ew", padx=(0, 4 if c < 3 else 0), pady=(0, 4 if r == 0 else 0))
            self.engine_buttons[eid] = b

        voice_row = tk.Frame(eng_card, bg=SURFACE)
        voice_row.pack(fill="x")
        self.voice_title_lbl = tk.Label(voice_row, text=self._t("voice"), bg=SURFACE, fg=FG2, font=("Segoe UI", 9))
        self.voice_title_lbl.pack(side="left")
        self.voice_combo = ttk.Combobox(voice_row, textvariable=self.voice_var, state="readonly")
        self.voice_combo.pack(side="left", fill="x", expand=True, padx=(8, 0))
        self.voice_combo.bind("<<ComboboxSelected>>", self._on_voice_change)

        sl_card = tk.Frame(self.body, bg=SURFACE, padx=10, pady=9, highlightbackground=BORDER, highlightthickness=1)
        sl_card.pack(fill="x", pady=(0, 6))

        sp_head = tk.Frame(sl_card, bg=SURFACE)
        sp_head.pack(fill="x")
        tk.Label(sp_head, text=self._t("speed"), bg=SURFACE, fg=FG2, font=("Segoe UI", 9)).pack(side="left")
        self.speed_lbl = tk.Label(sp_head, text=f"{self.speed_var.get():.2f}x", bg=SURFACE, fg=FG, font=("Segoe UI", 9, "bold"))
        self.speed_lbl.pack(side="right")

        tk.Scale(
            sl_card, from_=0.5, to=2.0, resolution=0.05, orient="horizontal",
            variable=self.speed_var, command=self._on_speed_slide,
            bg=SURFACE, fg=FG, troughcolor=SURFACE2, activebackground=ACCENT,
            highlightthickness=0, showvalue=False,
        ).pack(fill="x", pady=(2, 4))

        self.pitch_frame = tk.Frame(sl_card, bg=SURFACE)
        pt_head = tk.Frame(self.pitch_frame, bg=SURFACE)
        pt_head.pack(fill="x", pady=(4, 0))
        tk.Label(pt_head, text=self._t("pitch"), bg=SURFACE, fg=FG2, font=("Segoe UI", 9)).pack(side="left")
        self.pitch_lbl = tk.Label(pt_head, text=f"{self.pitch_var.get():+d} Hz", bg=SURFACE, fg=FG, font=("Segoe UI", 9, "bold"))
        self.pitch_lbl.pack(side="right")
        tk.Scale(
            self.pitch_frame, from_=-50, to=50, resolution=1, orient="horizontal",
            variable=self.pitch_var, command=self._on_pitch_slide,
            bg=SURFACE, fg=FG, troughcolor=SURFACE2, activebackground=ACCENT,
            highlightthickness=0, showvalue=False,
        ).pack(fill="x", pady=(2, 2))

        opt_card = tk.Frame(self.body, bg=SURFACE, padx=10, pady=8, highlightbackground=BORDER, highlightthickness=1)
        opt_card.pack(fill="x", pady=(0, 6))

        chk_row = tk.Frame(opt_card, bg=SURFACE)
        chk_row.pack(fill="x")
        ttk.Checkbutton(chk_row, text=self._t("autoRead"), variable=self.auto_read_var, command=self._save_toggles).pack(side="left", padx=(0, 10))
        ttk.Checkbutton(chk_row, text=self._t("interrupt"), variable=self.stop_turn_var, command=self._save_toggles).pack(side="left", padx=(0, 10))
        ttk.Checkbutton(chk_row, text=self._t("skipCode"), variable=self.skip_code_var, command=self._save_toggles).pack(side="left")

        chk_row2 = tk.Frame(opt_card, bg=SURFACE)
        chk_row2.pack(fill="x", pady=(4, 0))
        ttk.Checkbutton(chk_row2, text=self._t("skipInline"), variable=self.skip_inline_var, command=self._save_toggles).pack(side="left", padx=(0, 10))
        ttk.Checkbutton(chk_row2, text=self._t("skipParens"), variable=self.skip_parens_var, command=self._save_toggles).pack(side="left", padx=(0, 10))
        ttk.Checkbutton(chk_row2, text=self._t("skipTables"), variable=self.skip_tables_var, command=self._save_toggles).pack(side="left")

        key_row = tk.Frame(opt_card, bg=SURFACE)
        key_row.pack(fill="x", pady=(8, 0))
        tk.Label(key_row, text="Gemini Key", bg=SURFACE, fg=FG2, font=("Segoe UI", 9)).pack(side="left")
        tk.Entry(
            key_row, textvariable=self.gemini_key_var, show="*",
            bg=SURFACE2, fg=FG, insertbackground=FG, relief="flat",
        ).pack(side="left", fill="x", expand=True, padx=8, ipady=3)
        self._btn(key_row, self._t("saveKey"), self._save_gemini_key, padx=8, pady=2).pack(side="right")

        rep_card = tk.Frame(self.body, bg=SURFACE, padx=10, pady=8, highlightbackground=BORDER, highlightthickness=1)
        rep_card.pack(fill="both", expand=True)

        rep_head = tk.Frame(rep_card, bg=SURFACE)
        rep_head.pack(fill="x", pady=(0, 6))
        tk.Label(rep_head, text=self._t("replies"), bg=SURFACE, fg=FG2, font=("Segoe UI", 9, "bold")).pack(side="left")
        self._btn(rep_head, self._t("refresh"), self._refresh_replies, padx=8, pady=2).pack(side="right")
        self._btn(rep_head, f"▶ {self._t('readSelected')}", self._play_selected_reply, bg=ACCENT, fg=ACCENT_FG, padx=8, pady=2).pack(side="right", padx=(0, 5))

        list_wrap = tk.Frame(rep_card, bg=SURFACE)
        list_wrap.pack(fill="both", expand=True)

        scrollbar = tk.Scrollbar(list_wrap, bg=SURFACE2)
        scrollbar.pack(side="right", fill="y")

        self.reply_listbox = tk.Listbox(
            list_wrap, bg=SURFACE2, fg=FG, selectbackground=ACCENT, selectforeground=ACCENT_FG,
            relief="flat", bd=0, highlightthickness=0, font=("Segoe UI", 9),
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
            snippet = r.get("preview", "").replace("\n", " ")[:68]
            self.reply_listbox.insert("end", f" #{r['turn']} [{r.get('time', '')}] ({r['charCount']}{self._t('charsUnit')})  {snippet}")

    def _refresh_engine_buttons(self) -> None:
        cur = self.engine_var.get()
        for eid, btn in self.engine_buttons.items():
            if eid == cur:
                btn.configure(bg=ACCENT, fg=ACCENT_FG)
            else:
                btn.configure(bg=SURFACE2, fg=FG)

    def _apply_patch(self, patch: dict) -> None:
        try:
            self.cfg = tts_engine.apply_config_patch(patch)
        except Exception as e:
            self.status_lbl.configure(text=str(e), fg=DANGER)

    def _select_engine(self, engine_id: str) -> None:
        self.engine_var.set(engine_id)
        self._apply_patch({"engine": engine_id})
        self._refresh_engine_buttons()
        self._populate_voices()

    def _populate_voices(self) -> None:
        eff = tts_engine.get_effective_engine(self.cfg)
        self._voice_id_map.clear()

        if eff in PITCH_ENGINES:
            self.pitch_frame.pack(fill="x")
        else:
            self.pitch_frame.pack_forget()

        if eff == "edge":
            self.voice_title_lbl.configure(text=self._t("voice"))
            items = tts_engine.EDGE_VOICES
            cur_id = str(self.cfg.get("edgeVoice") or "zh-CN-XiaoxiaoNeural")
        elif eff == "onecore":
            self.voice_title_lbl.configure(text=self._t("voice"))
            items = self.onecore_voices or [{"id": "Microsoft Yaoyao", "label": "Microsoft Yaoyao (zh-CN)"}]
            cur_id = str(self.cfg.get("onecoreVoice") or "Microsoft Yaoyao")
        elif eff == "kokoro":
            self.voice_title_lbl.configure(text=self._t("voice"))
            items = tts_engine.KOKORO_VOICES
            cur_id = str(self.cfg.get("kokoroVoice") or "45")
        elif eff == "gemini":
            self.voice_title_lbl.configure(text=self._t("voice"))
            items = tts_engine.GEMINI_PREBUILT_VOICES
            cur_id = str(self.cfg.get("geminiVoice") or "Kore")
        elif eff == "google":
            self.voice_title_lbl.configure(text=self._t("googleLang"))
            items = tts_engine.GOOGLE_LANGS
            cur_id = str(self.cfg.get("googleLang") or "auto")
        else:
            self.voice_title_lbl.configure(text=self._t("voice"))
            items = [{"id": "", "label": self._t("systemDefault")}] + self.sapi_voices
            cur_id = str(self.cfg.get("sapiVoice") or "")

        labels = []
        selected_label = ""
        for item in items:
            lbl = self._voice_label(item)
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
            "skipInlineTech": bool(self.skip_inline_var.get()),
            "skipParentheticals": bool(self.skip_parens_var.get()),
            "skipTables": bool(self.skip_tables_var.get()),
        })

    def _save_gemini_key(self) -> None:
        key = self.gemini_key_var.get().strip()
        if not key:
            return
        self._apply_patch({"geminiApiKey": key})
        self.gemini_key_var.set("")
        self.status_lbl.configure(text=self._t("keySaved"), fg=OK)

    def _toggle_topmost(self) -> None:
        val = not self.always_on_top.get()
        self.always_on_top.set(val)
        self.attributes("-topmost", val)
        self.pin_btn.configure(bg="#243447" if val else SURFACE2, fg=ACCENT if val else FG2)

    def _toggle_compact(self) -> None:
        self.compact_mode = not self.compact_mode
        if self.compact_mode:
            self.body.pack_forget()
            self.geometry("380x90")
            self.compact_btn.configure(text=self._t("expand"))
        else:
            self.body.pack(fill="both", expand=True, padx=10, pady=(0, 10))
            self.geometry("460x680")
            self.compact_btn.configure(text=self._t("compact"))

    def _play_latest(self) -> None:
        self._refresh_replies()
        data = tts_engine.get_conversation_replies(self.active_conv_id, limit=1)
        reps = data.get("replies", [])
        if not reps:
            self.status_lbl.configure(text=self._t("noReplies"), fg=DANGER)
            return
        r = reps[0]
        self.cfg = tts_engine.load_config()
        cleaned = tts_engine.clean_with_config(r["rawContent"], self.cfg)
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
        cleaned = tts_engine.clean_with_config(r["rawContent"], self.cfg)
        tts_engine.mark_manual_action()
        tts_engine.spawn_detached_worker(cleaned, conv_id=self.active_conv_id, step_index=r["stepIndex"], raw=True)

    def _play_clipboard(self) -> None:
        txt = tts_engine.get_clipboard_text().strip()
        if not txt:
            self.status_lbl.configure(text=self._t("emptyClip"), fg=DANGER)
            return
        self.cfg = tts_engine.load_config()
        cleaned = tts_engine.clean_with_config(txt, self.cfg)
        tts_engine.mark_manual_action()
        tts_engine.spawn_detached_worker(cleaned, raw=True)

    def _preview(self) -> None:
        tts_engine.mark_manual_action()
        tts_engine.spawn_detached_worker(self._t("sample"), raw=True)

    def _stop(self) -> None:
        tts_engine.mark_manual_action()
        tts_engine.stop_playback()
        self.status_lbl.configure(text=self._t("stopped"), fg=FG2)

    def _poll_status(self) -> None:
        st = tts_engine.get_playback_status()
        if st.get("playing"):
            eng = self._eng_label(st.get("engine", ""))
            self.status_lbl.configure(text=f"● {self._t('playing')} · {eng}", fg=ACCENT)
        else:
            self.cfg = tts_engine.load_config()
            eff = self._eng_label(tts_engine.get_effective_engine(self.cfg))
            self.status_lbl.configure(text=f"● {self._t('ready')} · {eff}", fg=FG2)
        self.after(900, self._poll_status)


def main() -> int:
    app = ReadAloudApp()
    app.mainloop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
