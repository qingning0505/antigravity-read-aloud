#!/usr/bin/env python3
"""
Antigravity PreInvocation Hook for Read Aloud plugin.
Stops any ongoing read-aloud playback when a new user turn begins (invocationNum == 0),
so old audio doesn't talk over the user's new request.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tts_engine  # noqa: E402


def _emit_ok() -> None:
    sys.stdout.write(json.dumps({"injectSteps": [], "terminationBehavior": ""}) + "\n")
    sys.stdout.flush()


def main() -> int:
    try:
        raw_stdin = sys.stdin.read()
        payload = json.loads(raw_stdin) if raw_stdin.strip() else {}
    except Exception:
        payload = {}

    try:
        inv_num = int(payload.get("invocationNum", 0))
        if inv_num == 0 and (tts_engine.PID_FILE.exists() or tts_engine.get_playback_status().get("playing")):
            cfg = tts_engine.load_config()
            if cfg.get("stopOnNewTurn", True):
                tts_engine.stop_playback()
                tts_engine.log("hook_pre_invocation stopped previous playback on new turn")
    except Exception as e:
        tts_engine.log(f"hook_pre_invocation error: {e}")

    _emit_ok()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
