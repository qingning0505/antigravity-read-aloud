#!/usr/bin/env python3
"""
Antigravity Stop Hook for Read Aloud plugin.
Extracts the latest assistant response from transcript_full.jsonl / transcript.jsonl
and spawns a detached background TTS worker immediately so the hook never blocks.
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from typing import Any, Optional

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tts_engine  # noqa: E402

LAST_SPOKEN_FILE = tts_engine.STATE_DIR / "last_spoken.json"
MANUAL_ACTION_FILE = tts_engine.MANUAL_ACTION_FILE


def _emit_allow() -> None:
    sys.stdout.write(json.dumps({"decision": "allow"}) + "\n")
    sys.stdout.flush()


def _read_tail_lines(path: Path, max_bytes: int) -> tuple[list[str], bool]:
    """Read up to max_bytes from the tail of a file; returns (lines, reached_start)."""
    size = path.stat().st_size
    if size <= max_bytes:
        return path.read_text(encoding="utf-8", errors="ignore").splitlines(), True
    with open(path, "rb") as f:
        f.seek(size - max_bytes)
        raw = f.read(max_bytes)
    text = raw.decode("utf-8", errors="ignore")
    lines = text.splitlines()
    # Drop first partial line when starting mid-file
    return lines[1:] if len(lines) > 1 else lines, False


def _extract_latest_reply_from_file(path: Path) -> Optional[tuple[int, str]]:
    if not path.exists():
        return None
    try:
        for window in (65_536, 524_288, 2_097_152, 1 << 30):
            lines, reached_start = _read_tail_lines(path, window)
            for raw in reversed(lines):
                if '"USER_INPUT"' not in raw and '"PLANNER_RESPONSE"' not in raw:
                    continue
                try:
                    rec = json.loads(raw)
                except Exception:
                    continue

                rec_type = rec.get("type")
                if rec_type == "USER_INPUT":
                    return None

                if rec.get("source") == "MODEL" and rec_type == "PLANNER_RESPONSE":
                    content = rec.get("content")
                    if isinstance(content, str) and content.strip():
                        step_idx = int(rec.get("step_index", -1))
                        return step_idx, content
            if reached_start:
                break
    except Exception as e:
        tts_engine.log(f"hook_stop failed reading {path}: {e}")
    return None


def _find_latest_reply(payload: dict[str, Any]) -> Optional[tuple[int, str]]:
    candidates: list[Path] = []

    tp_raw = payload.get("transcriptPath")
    if isinstance(tp_raw, str) and tp_raw.strip():
        tp = Path(tp_raw)
        # Prefer untruncated transcript_full.jsonl alongside transcript.jsonl
        if tp.name == "transcript.jsonl":
            candidates.append(tp.parent / "transcript_full.jsonl")
        candidates.append(tp)

    ad_raw = payload.get("artifactDirectoryPath")
    if isinstance(ad_raw, str) and ad_raw.strip():
        logs_dir = Path(ad_raw) / ".system_generated" / "logs"
        for name in ("transcript_full.jsonl", "transcript.jsonl"):
            p = logs_dir / name
            if p not in candidates:
                candidates.append(p)

    best: Optional[tuple[int, str]] = None
    for path in candidates:
        found = _extract_latest_reply_from_file(path)
        if not found:
            continue
        if best is None or found[0] > best[0]:
            best = found
        # If transcript_full already matched at highest index, use it immediately
        if path.name == "transcript_full.jsonl" and best is found:
            return best

    return best


def _already_spoken(conv_id: str, step_idx: int) -> bool:
    try:
        if not LAST_SPOKEN_FILE.exists():
            return False
        data = json.loads(LAST_SPOKEN_FILE.read_text(encoding="utf-8"))
        return data.get("conversationId") == conv_id and data.get("stepIndex") == step_idx
    except Exception:
        return False


def _mark_spoken(conv_id: str, step_idx: int) -> None:
    try:
        tts_engine.ensure_state_dir()
        LAST_SPOKEN_FILE.write_text(
            json.dumps({"conversationId": conv_id, "stepIndex": step_idx, "ts": time.time()}),
            encoding="utf-8",
        )
    except Exception:
        pass


def _recent_manual_action(window_seconds: float = 8.0) -> bool:
    try:
        if not MANUAL_ACTION_FILE.exists():
            return False
        ts = float(MANUAL_ACTION_FILE.read_text(encoding="utf-8").strip())
        return (time.time() - ts) < window_seconds
    except Exception:
        return False


def main() -> int:
    try:
        raw_stdin = sys.stdin.read()
        payload = json.loads(raw_stdin) if raw_stdin.strip() else {}
    except Exception:
        payload = {}

    try:
        cfg = tts_engine.load_config()
        if not cfg.get("autoRead", True):
            _emit_allow()
            return 0

        reason = str(payload.get("terminationReason") or "")
        if reason and reason not in ("NO_TOOL_CALL", "INJECTED_RESPONSE"):
            _emit_allow()
            return 0

        # Don't clobber audio if the user just triggered a manual speak/stop command in this turn
        if _recent_manual_action(8.0):
            tts_engine.log("hook_stop skipped due to recent manual speak/stop action")
            _emit_allow()
            return 0

        found = _find_latest_reply(payload)
        if not found:
            _emit_allow()
            return 0

        step_idx, content = found
        conv_id = str(payload.get("conversationId") or "")
        if conv_id and step_idx >= 0 and _already_spoken(conv_id, step_idx):
            _emit_allow()
            return 0

        cleaned = tts_engine.clean_markdown_for_speech(
            content,
            skip_code_blocks=bool(cfg.get("skipCodeBlocks", True)),
            max_chars=int(cfg.get("maxChars", 0)),
        )
        if len(cleaned) < int(cfg.get("minChars", 2)):
            _emit_allow()
            return 0

        if conv_id and step_idx >= 0:
            _mark_spoken(conv_id, step_idx)

        tts_engine.spawn_detached_worker(cleaned, conv_id=conv_id, step_index=step_idx, raw=True, manual=False)
        tts_engine.log(f"hook_stop spawned worker (step={step_idx}, chars={len(cleaned)})")
    except Exception as e:
        tts_engine.log(f"hook_stop error: {e}")

    _emit_allow()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
