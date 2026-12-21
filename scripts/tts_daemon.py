#!/usr/bin/env python3
"""
Warm Persistent Local TTS Daemon for Antigravity Read Aloud Studio.
Keeps Python, voice caches, OneCore worker, and optional Kokoro model warm in memory
so playback starts instantaneously with zero Python cold-start latency.

Binds ONLY to 127.0.0.1 on an ephemeral port with a per-session random X-RA-Token.
Writes connection info to .state/daemon.json for hooks, CLI, MCP server, and Sidecar.
"""

from __future__ import annotations

import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import secrets
import signal
import sys
import threading
import time
import urllib.parse
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tts_engine  # noqa: E402


class PlaybackController:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._gen = 0
        self._thread: threading.Thread | None = None

    def stop(self, manual: bool = True) -> bool:
        with self._lock:
            was_alive = bool(self._thread and self._thread.is_alive())
            self._gen += 1
            tts_engine.ensure_state_dir()
            tts_engine._atomic_write_text(tts_engine.TOKEN_FILE, "STOP")
            tts_engine.write_status({"playing": False, "stoppedAt": time.time()})
        if manual:
            tts_engine.mark_manual_action()
        return was_alive

    def speak(self, params: dict[str, Any]) -> dict[str, Any]:
        text = str(params.get("text") or "").strip()
        if not text:
            return {"ok": False, "error": "Empty text"}

        manual = bool(params.get("manual", True))
        if manual:
            tts_engine.mark_manual_action()

        with self._lock:
            self._gen += 1
            my_gen = self._gen
            token = f"daemon-{my_gen}-{secrets.token_hex(4)}"
            tts_engine.ensure_state_dir()
            tts_engine._atomic_write_text(tts_engine.TOKEN_FILE, token)

            def stop_check() -> bool:
                return self._gen != my_gen

            def worker() -> None:
                try:
                    tts_engine.speak_text_sync(
                        raw_text=text,
                        clean_markdown=not bool(params.get("raw", False)),
                        engine_override=params.get("engine") or None,
                        voice_override=params.get("voice") or None,
                        speed_override=params.get("speed"),
                        pitch_override=params.get("pitch"),
                        register_pid=False,
                        conv_id=str(params.get("convId") or ""),
                        step_index=int(params.get("stepIndex") if params.get("stepIndex") is not None else -1),
                        reply_key=str(params.get("replyKey") or ""),
                        stop_check=stop_check,
                        token_override=token,
                    )
                except Exception as e:
                    tts_engine.log(f"daemon worker error: {e}")

            t = threading.Thread(target=worker, daemon=True)
            self._thread = t
            t.start()

        cfg = tts_engine.load_config()
        return {
            "ok": True,
            "started": True,
            "engine": params.get("engine") or tts_engine.get_effective_engine(cfg),
        }


def run_daemon(prewarm: bool = True) -> int:
    tts_engine.ensure_state_dir()
    token = secrets.token_hex(24)
    ctrl = PlaybackController()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt: str, *args: Any) -> None:
            return  # Keep stderr clean

        def _auth(self) -> bool:
            got = self.headers.get("X-RA-Token", "")
            return bool(got) and hmac.compare_digest(got, token)

        def _send_json(self, code: int, data: dict[str, Any]) -> None:
            body = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self) -> dict[str, Any]:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0:
                return {}
            raw = self.rfile.read(min(length, 2_000_000))
            return json.loads(raw.decode("utf-8", errors="ignore") or "{}")

        def do_GET(self) -> None:
            if not self._auth():
                self._send_json(403, {"ok": False, "error": "forbidden"})
                return
            parsed = urllib.parse.urlsplit(self.path)
            route = parsed.path
            qs = urllib.parse.parse_qs(parsed.query)

            if route == "/health":
                self._send_json(200, {"ok": True, "pid": os.getpid()})
                return
            if route == "/state":
                cfg = tts_engine.load_config()
                include_voices = "1" in qs.get("voices", [])
                include_replies = "1" in qs.get("replies", [])
                conv_id = (qs.get("convId") or [""])[0]
                out: dict[str, Any] = {
                    "ok": True,
                    "effectiveEngine": tts_engine.get_effective_engine(cfg),
                    "resolvedLanguage": tts_engine.resolve_ui_lang(cfg),
                    "daemonAlive": True,
                    "kokoroAvailable": tts_engine.has_kokoro_model(cfg),
                    "edgeAvailable": tts_engine.has_edge_tts(),
                    "geminiApiKeyConfigured": bool(tts_engine.get_gemini_api_key(cfg)),
                    "playback": tts_engine.get_playback_status(),
                    "config": tts_engine.safe_config(cfg),
                }
                if include_voices:
                    out["voices"] = {
                        "edge": tts_engine.EDGE_VOICES,
                        "onecore": tts_engine.list_onecore_voices(),
                        "kokoro": tts_engine.KOKORO_VOICES,
                        "gemini": tts_engine.GEMINI_PREBUILT_VOICES,
                        "google": tts_engine.GOOGLE_LANGS,
                        "sapi": tts_engine.list_sapi_voices(),
                    }
                if include_replies:
                    convs = tts_engine.list_conversations(limit=15)
                    target_conv = conv_id or (convs[0]["id"] if convs else "")
                    replies_data = tts_engine.get_conversation_replies(target_conv, limit=30)
                    out["conversations"] = convs
                    out["activeConversationId"] = replies_data.get("conversationId", "")
                    out["replies"] = [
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
                self._send_json(200, out)
                return
            self._send_json(404, {"ok": False, "error": "not_found"})

        def do_POST(self) -> None:
            if not self._auth():
                self._send_json(403, {"ok": False, "error": "forbidden"})
                return
            try:
                body = self._read_json()
            except Exception as e:
                self._send_json(400, {"ok": False, "error": str(e)})
                return

            if self.path == "/speak":
                self._send_json(200, ctrl.speak(body))
                return
            if self.path == "/stop":
                stopped = ctrl.stop(manual=bool(body.get("manual", True)))
                self._send_json(200, {"ok": True, "stopped": stopped})
                return
            if self.path == "/clipboard":
                txt = tts_engine.get_clipboard_text().strip()
                if not txt:
                    self._send_json(200, {"ok": False, "error": "剪贴板为空"})
                    return
                body["text"] = txt
                body["manual"] = True
                self._send_json(200, ctrl.speak(body))
                return
            if self.path == "/latest":
                conv_id = str(body.get("convId") or "")
                data = tts_engine.get_conversation_replies(conv_id, limit=1)
                reps = data.get("replies") or []
                if not reps:
                    self._send_json(200, {"ok": False, "error": "暂无可朗读回复"})
                    return
                r = reps[0]
                body["text"] = r["rawContent"]
                body["convId"] = data.get("conversationId", "")
                body["stepIndex"] = r["stepIndex"]
                body["manual"] = True
                self._send_json(200, ctrl.speak(body))
                return
            if self.path == "/reply":
                conv_id = str(body.get("convId") or "")
                step_index = int(body.get("stepIndex") if body.get("stepIndex") is not None else -1)
                if not conv_id or step_index < 0:
                    data = tts_engine.get_conversation_replies(conv_id, limit=5)
                    conv_id = data.get("conversationId", "")
                    reps = data.get("replies") or []
                    if not reps:
                        self._send_json(200, {"ok": False, "error": "当前对话还没有可朗读的回复"})
                        return
                    if step_index < 0:
                        step_index = reps[0]["stepIndex"]
                    text = next((r["rawContent"] for r in reps if r["stepIndex"] == step_index), "")
                    if not text:
                        text = tts_engine.get_reply_text(conv_id, step_index)
                else:
                    text = tts_engine.get_reply_text(conv_id, step_index)
                if not text.strip():
                    self._send_json(200, {"ok": False, "error": "未找到对应的回复内容"})
                    return
                body["text"] = text
                body["convId"] = conv_id
                body["stepIndex"] = step_index
                body["manual"] = True
                self._send_json(200, ctrl.speak(body))
                return
            if self.path == "/config":
                patch = body.get("patch") if isinstance(body.get("patch"), dict) else body
                try:
                    cfg = tts_engine.apply_config_patch(patch)
                except (ValueError, TypeError) as e:
                    self._send_json(400, {"ok": False, "error": str(e)})
                    return
                self._send_json(200, {
                    "ok": True,
                    "effectiveEngine": tts_engine.get_effective_engine(cfg),
                    "resolvedLanguage": tts_engine.resolve_ui_lang(cfg),
                    "kokoroAvailable": tts_engine.has_kokoro_model(cfg),
                    "edgeAvailable": tts_engine.has_edge_tts(),
                    "geminiApiKeyConfigured": bool(tts_engine.get_gemini_api_key(cfg)),
                    "config": tts_engine.safe_config(cfg),
                })
                return
            if self.path == "/shutdown":
                ctrl.stop(manual=False)
                self._send_json(200, {"ok": True})
                threading.Thread(target=server.shutdown, daemon=True).start()
                return

            self._send_json(404, {"ok": False, "error": "not_found"})

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    script_mtime_ms = int(
        max(
            Path(__file__).resolve().stat().st_mtime,
            Path(tts_engine.__file__).resolve().stat().st_mtime,
        )
        * 1000
    )
    tts_engine._atomic_write_text(
        tts_engine.DAEMON_INFO_FILE,
        json.dumps({
            "pid": os.getpid(),
            "port": port,
            "token": token,
            "scriptMtimeMs": script_mtime_ms,
            "startedAt": time.time(),
        }),
    )
    tts_engine.log(f"Warm TTS daemon listening on 127.0.0.1:{port} (pid={os.getpid()})")

    # Background prewarm of voice caches (and Kokoro only if actively selected)
    if prewarm:
        def _warm() -> None:
            try:
                tts_engine.list_onecore_voices()
                tts_engine.list_sapi_voices()
                cfg = tts_engine.load_config()
                if tts_engine.get_effective_engine(cfg) == "kokoro":
                    model_dir = tts_engine.resolve_kokoro_dir(cfg)
                    if model_dir and tts_engine.has_sherpa_onnx():
                        tts_engine.get_kokoro_engine(model_dir)
            except Exception as e:
                tts_engine.log(f"daemon prewarm note: {e}")
        threading.Thread(target=_warm, daemon=True).start()

    def _cleanup(*_args: Any) -> None:
        ctrl.stop(manual=False)
        tts_engine._shutdown_onecore_worker()
        try:
            if tts_engine.DAEMON_INFO_FILE.exists():
                cur = json.loads(tts_engine.DAEMON_INFO_FILE.read_text(encoding="utf-8"))
                if int(cur.get("pid") or 0) == os.getpid():
                    tts_engine.DAEMON_INFO_FILE.unlink(missing_ok=True)
        except Exception:
            pass
        os._exit(0)

    signal.signal(signal.SIGTERM, _cleanup)
    signal.signal(signal.SIGINT, _cleanup)

    try:
        server.serve_forever()
    finally:
        _cleanup()
    return 0


if __name__ == "__main__":
    raise SystemExit(run_daemon(prewarm="--no-prewarm" not in sys.argv))
