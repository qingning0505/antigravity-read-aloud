#!/usr/bin/env python3
"""
CLI & JSON bridge for Antigravity Read Aloud Studio (v2.0).
Supports 6 engines: kokoro, onecore, edge, gemini, google, sapi (+ auto).
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tts_engine  # noqa: E402

ENGINES = list(tts_engine.VALID_ENGINES)


def _print_json(data: dict) -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(data, ensure_ascii=False, indent=2))


def main() -> int:
    parser = argparse.ArgumentParser(description="Antigravity Read Aloud CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_speak = sub.add_parser("speak")
    p_speak.add_argument("text", nargs="*")
    p_speak.add_argument("--wait", action="store_true")
    p_speak.add_argument("--raw", action="store_true")
    p_speak.add_argument("--engine", choices=ENGINES, default=None)
    p_speak.add_argument("--voice", type=str, default=None)
    p_speak.add_argument("--speed", type=float, default=None)
    p_speak.add_argument("--pitch", type=int, default=None)

    p_file = sub.add_parser("file")
    p_file.add_argument("path", type=str)
    p_file.add_argument("--wait", action="store_true")
    p_file.add_argument("--engine", choices=ENGINES, default=None)
    p_file.add_argument("--voice", type=str, default=None)
    p_file.add_argument("--speed", type=float, default=None)
    p_file.add_argument("--pitch", type=int, default=None)

    p_clip = sub.add_parser("clipboard")
    p_clip.add_argument("--engine", choices=ENGINES, default=None)
    p_clip.add_argument("--voice", type=str, default=None)
    p_clip.add_argument("--speed", type=float, default=None)
    p_clip.add_argument("--pitch", type=int, default=None)

    p_reply = sub.add_parser("reply")
    p_reply.add_argument("--conv-id", type=str, default="")
    p_reply.add_argument("--step-index", type=int, default=-1)
    p_reply.add_argument("--engine", choices=ENGINES, default=None)
    p_reply.add_argument("--voice", type=str, default=None)
    p_reply.add_argument("--speed", type=float, default=None)
    p_reply.add_argument("--pitch", type=int, default=None)

    sub.add_parser("stop")
    sub.add_parser("status")
    sub.add_parser("voices")
    sub.add_parser("gui")

    p_state = sub.add_parser("state")
    p_state.add_argument("--conv-id", type=str, default="")
    p_state.add_argument("--include-voices", action="store_true")

    p_cfg = sub.add_parser("config")
    p_cfg.add_argument("--json-stdin", action="store_true")
    p_cfg.add_argument("--language", choices=list(tts_engine.VALID_LANGUAGES), default=None)
    p_cfg.add_argument("--auto-read", choices=["on", "off"], default=None)
    p_cfg.add_argument("--stop-on-new-turn", choices=["on", "off"], default=None)
    p_cfg.add_argument("--engine", choices=ENGINES, default=None)
    p_cfg.add_argument("--kokoro-voice", type=str, default=None)
    p_cfg.add_argument("--onecore-voice", type=str, default=None)
    p_cfg.add_argument("--edge-voice", type=str, default=None)
    p_cfg.add_argument("--gemini-voice", type=str, default=None)
    p_cfg.add_argument("--sapi-voice", type=str, default=None)
    p_cfg.add_argument("--voice", type=str, default=None)
    p_cfg.add_argument("--speed", type=float, default=None)
    p_cfg.add_argument("--pitch", type=int, default=None)
    p_cfg.add_argument("--max-chars", type=int, default=None)
    p_cfg.add_argument("--skip-code", choices=["on", "off"], default=None)
    p_cfg.add_argument("--skip-inline-tech", choices=["on", "off"], default=None)
    p_cfg.add_argument("--skip-urls", choices=["on", "off"], default=None)
    p_cfg.add_argument("--skip-parens", choices=["on", "off"], default=None)
    p_cfg.add_argument("--skip-tables", choices=["on", "off"], default=None)
    p_cfg.add_argument("--gemini-api-key", type=str, default=None)
    p_cfg.add_argument("--gemini-model", type=str, default=None)
    p_cfg.add_argument("--gemini-style", type=str, default=None)
    p_cfg.add_argument("--google-lang", type=str, default=None)

    args = parser.parse_args()

    if args.cmd == "stop":
        stopped = tts_engine.stop_playback()
        tts_engine.mark_manual_action()
        _print_json({"ok": True, "stopped": stopped})
        return 0

    if args.cmd == "gui":
        gui_script = Path(__file__).resolve().parent / "gui.py"
        pythonw = Path(sys.executable).with_name("pythonw.exe")
        exe = str(pythonw) if pythonw.exists() else sys.executable
        kwargs = {
            "stdin": subprocess.DEVNULL,
            "stdout": subprocess.DEVNULL,
            "stderr": subprocess.DEVNULL,
            "close_fds": True,
            "cwd": str(tts_engine.PLUGIN_ROOT),
        }
        if os.name == "nt":
            kwargs["creationflags"] = tts_engine.CREATE_NEW_PROCESS_GROUP | tts_engine.CREATE_NO_WINDOW
        subprocess.Popen([exe, str(gui_script)], **kwargs)
        _print_json({"ok": True, "launched": str(gui_script)})
        return 0

    if args.cmd == "voices":
        cfg = tts_engine.load_config()
        _print_json({
            "kokoroAvailable": tts_engine.has_kokoro_model(cfg),
            "edgeAvailable": tts_engine.has_edge_tts(),
            "kokoroVoices": tts_engine.KOKORO_VOICES,
            "onecoreVoices": tts_engine.list_onecore_voices(),
            "edgeVoices": tts_engine.EDGE_VOICES,
            "geminiVoices": tts_engine.GEMINI_PREBUILT_VOICES,
            "googleLangs": tts_engine.GOOGLE_LANGS,
            "sapiVoices": tts_engine.list_sapi_voices(),
        })
        return 0

    if args.cmd == "status":
        cfg = tts_engine.load_config()
        _print_json({
            "effectiveEngine": tts_engine.get_effective_engine(cfg),
            "resolvedLanguage": tts_engine.resolve_ui_lang(cfg),
            "daemonAlive": bool(tts_engine.get_daemon_info()),
            "kokoroAvailable": tts_engine.has_kokoro_model(cfg),
            "edgeAvailable": tts_engine.has_edge_tts(),
            "geminiApiKeyConfigured": bool(tts_engine.get_gemini_api_key(cfg)),
            "playback": tts_engine.get_playback_status(),
            "configPath": str(tts_engine.CONFIG_PATH),
            "config": tts_engine.safe_config(cfg),
        })
        return 0

    if args.cmd == "state":
        cfg = tts_engine.load_config()
        convs = tts_engine.list_conversations(limit=15)
        target_conv = args.conv_id or (convs[0]["id"] if convs else "")
        replies_data = tts_engine.get_conversation_replies(target_conv, limit=30)
        compact_replies = [
            {
                "turn": r["turn"],
                "stepIndex": r["stepIndex"],
                "time": r["time"],
                "prompt": r["prompt"],
                "charCount": r["charCount"],
                "preview": r["preview"],
            }
            for r in replies_data.get("replies", [])
        ]
        out = {
            "effectiveEngine": tts_engine.get_effective_engine(cfg),
            "resolvedLanguage": tts_engine.resolve_ui_lang(cfg),
            "daemonAlive": bool(tts_engine.get_daemon_info()),
            "kokoroAvailable": tts_engine.has_kokoro_model(cfg),
            "edgeAvailable": tts_engine.has_edge_tts(),
            "geminiApiKeyConfigured": bool(tts_engine.get_gemini_api_key(cfg)),
            "playback": tts_engine.get_playback_status(),
            "config": tts_engine.safe_config(cfg),
            "conversations": convs,
            "activeConversationId": replies_data.get("conversationId", ""),
            "replies": compact_replies,
        }
        if args.include_voices:
            out["voices"] = {
                "edge": tts_engine.EDGE_VOICES,
                "onecore": tts_engine.list_onecore_voices(),
                "kokoro": tts_engine.KOKORO_VOICES,
                "gemini": tts_engine.GEMINI_PREBUILT_VOICES,
                "google": tts_engine.GOOGLE_LANGS,
                "sapi": tts_engine.list_sapi_voices(),
            }
        _print_json(out)
        return 0

    if args.cmd == "config":
        try:
            if args.json_stdin:
                patch = json.loads(sys.stdin.read() or "{}")
                cfg = tts_engine.apply_config_patch(patch)
            else:
                patch: dict = {}
                if args.language is not None:
                    patch["language"] = args.language
                if args.auto_read is not None:
                    patch["autoRead"] = (args.auto_read == "on")
                if args.stop_on_new_turn is not None:
                    patch["stopOnNewTurn"] = (args.stop_on_new_turn == "on")
                if args.engine is not None:
                    patch["engine"] = args.engine
                if args.kokoro_voice is not None:
                    patch["kokoroVoice"] = args.kokoro_voice
                if args.onecore_voice is not None:
                    patch["onecoreVoice"] = args.onecore_voice
                if args.edge_voice is not None:
                    patch["edgeVoice"] = args.edge_voice
                if args.gemini_voice is not None:
                    patch["geminiVoice"] = args.gemini_voice
                if args.sapi_voice is not None:
                    patch["sapiVoice"] = args.sapi_voice
                if args.voice is not None:
                    cur = tts_engine.load_config()
                    if args.engine is not None:
                        cur["engine"] = args.engine
                    eff = tts_engine.get_effective_engine(cur)
                    key_map = {
                        "edge": "edgeVoice",
                        "onecore": "onecoreVoice",
                        "kokoro": "kokoroVoice",
                        "gemini": "geminiVoice",
                        "sapi": "sapiVoice",
                        "google": "googleLang",
                    }
                    patch[key_map.get(eff, "edgeVoice")] = args.voice
                if args.speed is not None:
                    patch["speed"] = args.speed
                if args.pitch is not None:
                    patch["pitch"] = args.pitch
                if args.max_chars is not None:
                    patch["maxChars"] = args.max_chars
                if args.skip_code is not None:
                    patch["skipCodeBlocks"] = (args.skip_code == "on")
                if args.skip_inline_tech is not None:
                    patch["skipInlineTech"] = (args.skip_inline_tech == "on")
                if args.skip_urls is not None:
                    patch["skipUrlsAndPaths"] = (args.skip_urls == "on")
                if args.skip_parens is not None:
                    patch["skipParentheticals"] = (args.skip_parens == "on")
                if args.skip_tables is not None:
                    patch["skipTables"] = (args.skip_tables == "on")
                if args.gemini_api_key is not None:
                    patch["geminiApiKey"] = args.gemini_api_key
                if args.gemini_model is not None:
                    cur = tts_engine.load_config()
                    models = [args.gemini_model.strip()]
                    for m in cur.get("geminiModels", []):
                        if m not in models:
                            models.append(m)
                    patch["geminiModels"] = models
                if args.gemini_style is not None:
                    patch["geminiStylePrompt"] = args.gemini_style
                if args.google_lang is not None:
                    patch["googleLang"] = args.google_lang
                cfg = tts_engine.apply_config_patch(patch)
        except (ValueError, TypeError) as e:
            _print_json({"ok": False, "error": str(e)})
            return 1

        _print_json({
            "ok": True,
            "effectiveEngine": tts_engine.get_effective_engine(cfg),
            "resolvedLanguage": tts_engine.resolve_ui_lang(cfg),
            "kokoroAvailable": tts_engine.has_kokoro_model(cfg),
            "edgeAvailable": tts_engine.has_edge_tts(),
            "geminiApiKeyConfigured": bool(tts_engine.get_gemini_api_key(cfg)),
            "config": tts_engine.safe_config(cfg),
        })
        return 0

    if args.cmd == "clipboard":
        text = tts_engine.get_clipboard_text().strip()
        if not text:
            _print_json({"ok": False, "error": "剪贴板为空，请先复制需要朗读的文字"})
            return 1
        cfg = tts_engine.load_config()
        cleaned = tts_engine.clean_with_config(text, cfg)
        tts_engine.mark_manual_action()
        tts_engine.spawn_detached_worker(
            cleaned,
            engine_override=args.engine,
            voice_override=args.voice,
            speed_override=args.speed,
            pitch_override=args.pitch,
            raw=True,
        )
        _print_json({"ok": True, "started": True, "source": "clipboard", "chars": len(cleaned)})
        return 0

    if args.cmd == "reply":
        conv_id = args.conv_id
        step_index = args.step_index
        if not conv_id or step_index < 0:
            data = tts_engine.get_conversation_replies(conv_id, limit=5)
            conv_id = data.get("conversationId", "")
            replies = data.get("replies", [])
            if not replies:
                _print_json({"ok": False, "error": "当前对话还没有可朗读的回复"})
                return 1
            if step_index < 0:
                step_index = replies[0]["stepIndex"]
            text = ""
            for r in replies:
                if r["stepIndex"] == step_index:
                    text = r["rawContent"]
                    break
            if not text:
                text = tts_engine.get_reply_text(conv_id, step_index)
        else:
            text = tts_engine.get_reply_text(conv_id, step_index)

        if not text.strip():
            _print_json({"ok": False, "error": "未找到对应的回复内容"})
            return 1

        cfg = tts_engine.load_config()
        cleaned = tts_engine.clean_with_config(text, cfg)
        tts_engine.mark_manual_action()
        tts_engine.spawn_detached_worker(
            cleaned,
            engine_override=args.engine,
            voice_override=args.voice,
            speed_override=args.speed,
            pitch_override=args.pitch,
            conv_id=conv_id,
            step_index=step_index,
            raw=True,
        )
        _print_json({
            "ok": True,
            "started": True,
            "conversationId": conv_id,
            "stepIndex": step_index,
            "chars": len(cleaned),
        })
        return 0

    if args.cmd in ("speak", "file"):
        if args.cmd == "file":
            p = Path(args.path)
            if not p.exists():
                _print_json({"ok": False, "error": f"File not found: {p}"})
                return 1
            text = p.read_text(encoding="utf-8", errors="ignore")
            raw_flag = False
        else:
            text = " ".join(args.text).strip() if args.text else sys.stdin.read().strip()
            raw_flag = args.raw

        if not text:
            _print_json({"ok": False, "error": "Empty text"})
            return 1

        cfg = tts_engine.load_config()
        cleaned = text if raw_flag else tts_engine.clean_with_config(text, cfg)

        if args.wait:
            res = tts_engine.speak_text_sync(
                cleaned,
                cfg=cfg,
                clean_markdown=False,
                engine_override=args.engine,
                voice_override=args.voice,
                speed_override=args.speed,
                pitch_override=args.pitch,
                register_pid=True,
            )
            _print_json(res)
            return 0 if res.get("ok") else 1
        else:
            tts_engine.mark_manual_action()
            tts_engine.spawn_detached_worker(
                cleaned,
                engine_override=args.engine,
                voice_override=args.voice,
                speed_override=args.speed,
                pitch_override=args.pitch,
                raw=True,
            )
            _print_json({
                "ok": True,
                "started": True,
                "engine": args.engine or tts_engine.get_effective_engine(cfg),
                "chars": len(cleaned),
            })
            return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
