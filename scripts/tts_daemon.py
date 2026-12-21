#!/usr/bin/env python3
"""
Warm Persistent Local TTS Daemon for Antigravity Read Aloud Studio.
Keeps Python, Kokoro INT8 ONNX model, voice lists, and TTS modules warm in memory
so playback starts instantaneously with ZERO Python cold-start latency.

Binds ONLY to 127.0.0.1 on an ephemeral port with a per-session random X-RA-Token.
Writes connection info to .state/daemon.json for hooks, CLI, MCP server, and Sidecar.
"""

from __future__ import annotations

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import secrets
import signal
import sys
import threading
import time
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tts_engine  # noqa: E402


class PlaybackController:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._gen = 0
        self._thread: threading.Thread | None = None

    def stop(self) -> bool:
        with self._lock:
            was_alive = bool(self._thread and self._thread.is_alive())
            self._gen += 1
            tts_engine.TOKEN_FILE.write_text("STOP", encoding="utf-8")
            tts_engine.write_status({"playing": False, "stoppedAt": time.time()})
            return was_alive

    def speak(self, params: dict[str, Any]) -> dict[str, Any]:
        text = str(params.get("text") or "").strip()
        if not text:
            return {"ok": False, "error": "Empty text"}

        with self._lock:
            self._gen += 1
            my_gen = self._gen
            token = f"daemon-{my_gen}-{secrets.token_hex(4)}"
            tts_engine.ensure_state_dir()
            tts_engine.TOKEN_FILE.write_text(token, encoding="utf-8")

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


def _safe_cfg(cfg: dict[str, Any]) -> dict[str, Any]:
    s = dict(cfg)
    if s.get("geminiApiKey"):
        s["geminiApiKey"] = "***SET***"
    return s


def run_daemon(prewarm: bool = True) -> int:
    tts_engine.ensure_state_dir()
    token = secrets.token_hex(24)
    ctrl = PlaybackController()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt: str, *args: Any) -> None:
            return  # Keep stderr clean

        def _auth(self) -> bool:
            return self.headers.get("X-RA-Token", "") == token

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
            if self.path == "/health":
                self._send_json(200, {"ok": True, "pid": os.getpid()})
                return
            if self.path.startswith("/state"):
                cfg = tts_engine.load_config()
                include_voices = "voices=1" in self.path
                out: dict[str, Any] = {
                    "ok": True,
                    "effectiveEngine": tts_engine.get_effective_engine(cfg),
                    "kokoroAvailable": tts_engine.has_kokoro_model(cfg),
                    "edgeAvailable": tts_engine.has_edge_tts(),
                    "geminiApiKeyConfigured": bool(tts_engine.get_gemini_api_key(cfg)),
                    "playback": tts_engine.get_playback_status(),
                    "config": _safe_cfg(cfg),
                }
                if include_voices:
                    out["voices"] = {
                        "kokoro": tts_engine.KOKORO_VOICES,
                        "onecore": tts_engine.list_onecore_voices(),
                        "edge": tts_engine.EDGE_VOICES,
                        "gemini": tts_engine.GEMINI_PREBUILT_VOICES,
                        "google": tts_engine.GOOGLE_LANGS,
                        "sapi": tts_engine.list_sapi_voices(),
                    }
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
                stopped = ctrl.stop()
                self._send_json(200, {"ok": True, "stopped": stopped})
                return
            if self.path == "/clipboard":
                txt = tts_engine.get_clipboard_text().strip()
                if not txt:
                    self._send_json(200, {"ok": False, "error": "剪贴板为空"})
                    return
                body["text"] = txt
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
                self._send_json(200, ctrl.speak(body))
                return
            if self.path == "/config":
                cfg = tts_engine.load_config()
                patch = body.get("patch") if isinstance(body.get("patch"), dict) else body
                allowed = {
                    "autoRead", "stopOnNewTurn", "engine", "fallbackOnError",
                    "kokoroModelDir", "kokoroVoice", "onecoreVoice",
                    "edgeVoice", "geminiApiKey", "geminiModels", "geminiVoice",
                    "geminiStylePrompt", "googleLang", "sapiVoice", "speed",
                    "pitch", "skipCodeBlocks", "maxChars", "minChars",
                }
                for k, v in patch.items():
                    if k not in allowed:
                        continue
                    if k == "geminiApiKey" and v == "***SET***":
                        continue
                    if k == "speed":
                        cfg[k] = max(0.5, min(2.0, float(v)))
                    elif k == "pitch":
                        cfg[k] = max(-50, min(50, int(round(float(v)))))
                    elif k == "maxChars":
                        cfg[k] = max(100, min(20000, int(v)))
                    else:
                        cfg[k] = v
                tts_engine.save_config(cfg)
                self._send_json(200, {
                    "ok": True,
                    "effectiveEngine": tts_engine.get_effective_engine(cfg),
                    "kokoroAvailable": tts_engine.has_kokoro_model(cfg),
                    "edgeAvailable": tts_engine.has_edge_tts(),
                    "geminiApiKeyConfigured": bool(tts_engine.get_gemini_api_key(cfg)),
                    "config": _safe_cfg(cfg),
                })
                return
            if self.path == "/shutdown":
                ctrl.stop()
                self._send_json(200, {"ok": True})
                threading.Thread(target=server.shutdown, daemon=True).start()
                return

            self._send_json(404, {"ok": False, "error": "not_found"})

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    tts_engine.DAEMON_INFO_FILE.write_text(
        json.dumps({"pid": os.getpid(), "port": port, "token": token, "startedAt": time.time()}),
        encoding="utf-8",
    )
    tts_engine.log(f"Warm TTS daemon listening on 127.0.0.1:{port} (pid={os.getpid()})")

    # Background prewarm of voice caches & Kokoro model (if active/available) so first click is instant!
    if prewarm:
        def _warm() -> None:
            try:
                tts_engine.list_onecore_voices()
                tts_engine.list_sapi_voices()
                cfg = tts_engine.load_config()
                model_dir = tts_engine.resolve_kokoro_dir(cfg)
                if model_dir and tts_engine.has_sherpa_onnx() and tts_engine.get_effective_engine(cfg) == "kokoro":
                    tts_engine.get_kokoro_engine(model_dir)
            except Exception as e:
                tts_engine.log(f"daemon prewarm note: {e}")
        threading.Thread(target=_warm, daemon=True).start()

    def _cleanup(*_args: Any) -> None:
        ctrl.stop()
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
