#!/usr/bin/env python3
"""
Antigravity Read Aloud TTS Engine (Multi-Engine)
Supports 4 engines:
  1. Official Gemini TTS API (gemini-3.8-flash-tts / gemini-2.5-flash-preview-tts via v1beta REST)
  2. Microsoft Edge Neural TTS (edge-tts, free neural voices with native rate & pitch)
  3. Google Translate TTS (zero-key, zero pip dependency Google voice)
  4. Windows System SAPI (offline local voices with SSML rate & pitch)

Also provides:
  - Markdown-to-speech cleaner & sentence-boundary chunker
  - Live Antigravity conversation/reply browser (transcript_full.jsonl)
  - Windows native MCI player + single-instance instant stop
  - Native Windows Unicode clipboard reader
"""

from __future__ import annotations

import argparse
import asyncio
import base64
from concurrent.futures import ThreadPoolExecutor
import ctypes
import datetime
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import wave
from pathlib import Path
from typing import Any, Optional
from xml.sax.saxutils import escape as xml_escape

PLUGIN_ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = PLUGIN_ROOT / "tts_config.json"
STATE_DIR = PLUGIN_ROOT / ".state"
TOKEN_FILE = STATE_DIR / "token.txt"
PID_FILE = STATE_DIR / "player.pid"
STATUS_FILE = STATE_DIR / "status.json"
LOG_FILE = STATE_DIR / "read_aloud.log"

DEFAULT_CONFIG: dict[str, Any] = {
    "autoRead": True,
    "stopOnNewTurn": True,
    "engine": "auto",  # auto | edge | gemini | google | sapi
    "fallbackOnError": True,
    "edgeVoice": "zh-CN-XiaoxiaoNeural",
    "geminiApiKey": "",
    "geminiModels": [
        "gemini-3.8-flash-tts",
        "gemini-2.5-flash-preview-tts",
    ],
    "geminiVoice": "Kore",
    "geminiStylePrompt": "",
    "googleLang": "auto",  # auto | zh-CN | zh-TW | en | ja | ko
    "sapiVoice": "",
    "speed": 1.0,  # 0.5 .. 2.0
    "pitch": 0,    # -50 .. +50 (Hz)
    "skipCodeBlocks": True,
    "maxChars": 1500,
    "minChars": 2,
    "requestTimeoutSeconds": 25,
}

EDGE_VOICES: list[dict[str, str]] = [
    {"id": "zh-CN-XiaoxiaoNeural", "label": "晓晓 · 温暖自然女声 (中文)", "locale": "zh-CN"},
    {"id": "zh-CN-YunxiNeural", "label": "云希 · 阳光青年男声 (中文)", "locale": "zh-CN"},
    {"id": "zh-CN-YunjianNeural", "label": "云健 · 沉稳播音男声 (中文)", "locale": "zh-CN"},
    {"id": "zh-CN-XiaoyiNeural", "label": "晓伊 · 活泼可爱女声 (中文)", "locale": "zh-CN"},
    {"id": "zh-CN-YunyangNeural", "label": "云扬 · 新闻专业男声 (中文)", "locale": "zh-CN"},
    {"id": "zh-CN-liaoning-XiaobeiNeural", "label": "晓北 · 东北方言女声 (中文)", "locale": "zh-CN"},
    {"id": "zh-CN-shaanxi-XiaoniNeural", "label": "晓妮 · 陕西风味女声 (中文)", "locale": "zh-CN"},
    {"id": "zh-TW-HsiaoChenNeural", "label": "曉臻 · 台湾国语女声 (繁中)", "locale": "zh-TW"},
    {"id": "zh-TW-YunJheNeural", "label": "雲哲 · 台湾国语男声 (繁中)", "locale": "zh-TW"},
    {"id": "zh-HK-HiuGaaiNeural", "label": "曉佳 · 粤语女声 (粤语)", "locale": "zh-HK"},
    {"id": "en-US-AriaNeural", "label": "Aria · Natural Female (English)", "locale": "en-US"},
    {"id": "en-US-GuyNeural", "label": "Guy · Natural Male (English)", "locale": "en-US"},
    {"id": "en-US-JennyNeural", "label": "Jenny · Friendly Female (English)", "locale": "en-US"},
    {"id": "ja-JP-NanamiNeural", "label": "Nanami · 自然女声 (日本語)", "locale": "ja-JP"},
    {"id": "ja-JP-KeitaNeural", "label": "Keita · 自然男声 (日本語)", "locale": "ja-JP"},
]

GEMINI_PREBUILT_VOICES: list[dict[str, str]] = [
    {"id": "Kore", "label": "Kore · 沉稳清晰 (Firm)"},
    {"id": "Aoede", "label": "Aoede · 柔和自然 (Breezy)"},
    {"id": "Puck", "label": "Puck · 轻快活泼 (Upbeat)"},
    {"id": "Charon", "label": "Charon · 播音资讯 (Informative)"},
    {"id": "Zephyr", "label": "Zephyr · 明亮轻盈 (Bright)"},
    {"id": "Fenrir", "label": "Fenrir · 稳重磁性 (Excitable)"},
    {"id": "Leda", "label": "Leda · 年轻清澈 (Youthful)"},
    {"id": "Orus", "label": "Orus · 沉稳男声 (Firm)"},
    {"id": "Sulafat", "label": "Sulafat · 温暖亲和 (Warm)"},
    {"id": "Achernar", "label": "Achernar · 柔和低语 (Soft)"},
    {"id": "Achird", "label": "Achird · 友好亲切 (Friendly)"},
    {"id": "Algenib", "label": "Algenib · 沙哑质感 (Gravelly)"},
    {"id": "Algieba", "label": "Algieba · 顺滑舒缓 (Smooth)"},
    {"id": "Alnilam", "label": "Alnilam · 坚定清晰 (Firm)"},
    {"id": "Autonoe", "label": "Autonoe · 明快 (Bright)"},
    {"id": "Callirrhoe", "label": "Callirrhoe · 随和放松 (Easy-going)"},
    {"id": "Despina", "label": "Despina · 柔顺 (Smooth)"},
    {"id": "Enceladus", "label": "Enceladus · 轻柔气息 (Breathy)"},
    {"id": "Erinome", "label": "Erinome · 清晰明朗 (Clear)"},
    {"id": "Gacrux", "label": "Gacrux · 成熟稳健 (Mature)"},
    {"id": "Iapetus", "label": "Iapetus · 清晰 (Clear)"},
    {"id": "Laomedeia", "label": "Laomedeia · 轻快 (Upbeat)"},
    {"id": "Pulcherrima", "label": "Pulcherrima · 干练直接 (Forward)"},
    {"id": "Rasalgethi", "label": "Rasalgethi · 讲解风格 (Informative)"},
    {"id": "Sadachbia", "label": "Sadachbia · 生动 (Lively)"},
    {"id": "Sadaltager", "label": "Sadaltager · 博学沉稳 (Knowledgeable)"},
    {"id": "Schedar", "label": "Schedar · 平稳均匀 (Even)"},
    {"id": "Umbriel", "label": "Umbriel · 轻松 (Easy-going)"},
    {"id": "Vindemiatrix", "label": "Vindemiatrix · 温柔 (Gentle)"},
    {"id": "Zubenelgenubi", "label": "Zubenelgenubi · 随意自然 (Casual)"},
]

GOOGLE_LANGS: list[dict[str, str]] = [
    {"id": "auto", "label": "自动检测 (中/英/日)"},
    {"id": "zh-CN", "label": "简体中文 (zh-CN)"},
    {"id": "zh-TW", "label": "繁體中文 (zh-TW)"},
    {"id": "en", "label": "English (en)"},
    {"id": "ja", "label": "日本語 (ja)"},
    {"id": "ko", "label": "한국어 (ko)"},
]

CREATE_NO_WINDOW = 0x08000000
CREATE_NEW_PROCESS_GROUP = 0x00000200


def ensure_state_dir() -> None:
    STATE_DIR.mkdir(parents=True, exist_ok=True)


def log(msg: str) -> None:
    try:
        ensure_state_dir()
        ts = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(f"[{ts}] {msg}\n")
        if LOG_FILE.exists() and LOG_FILE.stat().st_size > 200_000:
            lines = LOG_FILE.read_text(encoding="utf-8", errors="ignore").splitlines()
            LOG_FILE.write_text("\n".join(lines[-300:]) + "\n", encoding="utf-8")
    except Exception:
        pass


def has_edge_tts() -> bool:
    try:
        import edge_tts  # noqa: F401
        return True
    except Exception:
        return False


def load_config() -> dict[str, Any]:
    cfg = dict(DEFAULT_CONFIG)
    if CONFIG_PATH.exists():
        try:
            raw = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                cfg.update(raw)
        except Exception as e:
            log(f"Failed to parse config: {e}")
    return cfg


def save_config(cfg: dict[str, Any]) -> None:
    CONFIG_PATH.write_text(
        json.dumps(cfg, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def get_gemini_api_key(cfg: dict[str, Any]) -> str:
    key = str(cfg.get("geminiApiKey") or "").strip()
    if key:
        return key
    for env_name in ("GEMINI_API_KEY", "GOOGLE_API_KEY"):
        val = os.environ.get(env_name, "").strip()
        if val:
            return val
    return ""


def get_effective_engine(cfg: dict[str, Any]) -> str:
    eng = str(cfg.get("engine") or "auto").lower().strip()
    if eng == "auto":
        if get_gemini_api_key(cfg):
            return "gemini"
        if has_edge_tts():
            return "edge"
        return "google"
    if eng in ("edge", "gemini", "google", "sapi"):
        return eng
    return "google"


def list_sapi_voices() -> list[dict[str, str]]:
    """Query installed Windows SAPI voices."""
    if os.name != "nt":
        return []
    ps = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$s.GetInstalledVoices() | ForEach-Object { "
        "  $v = $_.VoiceInfo; "
        "  [pscustomobject]@{ id = $v.Name; label = ($v.Name + ' (' + $v.Culture.Name + ')'); locale = $v.Culture.Name } "
        "} | ConvertTo-Json -Compress"
    )
    try:
        res = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="ignore",
            creationflags=CREATE_NO_WINDOW,
            timeout=5,
        )
        out = res.stdout.strip()
        if not out:
            return []
        parsed = json.loads(out)
        if isinstance(parsed, dict):
            return [parsed]
        if isinstance(parsed, list):
            return parsed
    except Exception as e:
        log(f"list_sapi_voices error: {e}")
    return []


def get_clipboard_text() -> str:
    """Read Unicode text from Windows clipboard (zero subprocess overhead)."""
    if os.name != "nt":
        return ""
    CF_UNICODETEXT = 13
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    user32.OpenClipboard.argtypes = [ctypes.c_void_p]
    user32.OpenClipboard.restype = ctypes.c_bool
    user32.GetClipboardData.argtypes = [ctypes.c_uint]
    user32.GetClipboardData.restype = ctypes.c_void_p
    user32.CloseClipboard.argtypes = []
    kernel32.GlobalLock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalLock.restype = ctypes.c_void_p
    kernel32.GlobalUnlock.argtypes = [ctypes.c_void_p]

    if not user32.OpenClipboard(None):
        return ""
    try:
        handle = user32.GetClipboardData(CF_UNICODETEXT)
        if not handle:
            return ""
        ptr = kernel32.GlobalLock(handle)
        if not ptr:
            return ""
        try:
            return ctypes.wstring_at(ptr)
        finally:
            kernel32.GlobalUnlock(handle)
    finally:
        user32.CloseClipboard()


# ---------------------------------------------------------------------------
# Process & Playback Status
# ---------------------------------------------------------------------------

def _is_pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    if os.name == "nt":
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        STILL_ACTIVE = 259
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
        if not handle:
            return False
        try:
            code = ctypes.c_ulong(0)
            if kernel32.GetExitCodeProcess(handle, ctypes.byref(code)):
                return code.value == STILL_ACTIVE
            return False
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def _write_status(data: dict[str, Any]) -> None:
    try:
        ensure_state_dir()
        STATUS_FILE.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass


def get_playback_status() -> dict[str, Any]:
    if not STATUS_FILE.exists():
        return {"playing": False}
    try:
        st = json.loads(STATUS_FILE.read_text(encoding="utf-8"))
        if st.get("playing"):
            pid = int(st.get("pid") or 0)
            if not _is_pid_alive(pid):
                st["playing"] = False
                _write_status(st)
        return st
    except Exception:
        return {"playing": False}


def read_token() -> str:
    try:
        return TOKEN_FILE.read_text(encoding="utf-8").strip()
    except Exception:
        return ""


def stop_playback() -> bool:
    """Immediately stop any currently running read-aloud player process."""
    ensure_state_dir()
    stopped = False
    try:
        TOKEN_FILE.write_text("STOP", encoding="utf-8")
    except Exception:
        pass

    if PID_FILE.exists():
        try:
            pid_str = PID_FILE.read_text(encoding="utf-8").strip()
            PID_FILE.unlink(missing_ok=True)
            if pid_str.isdigit():
                pid = int(pid_str)
                if pid != os.getpid():
                    if os.name == "nt":
                        res = subprocess.run(
                            ["taskkill", "/PID", str(pid), "/T", "/F"],
                            stdin=subprocess.DEVNULL,
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL,
                            creationflags=CREATE_NO_WINDOW,
                            timeout=3,
                        )
                        stopped = (res.returncode == 0)
                    else:
                        try:
                            os.kill(pid, 15)
                            stopped = True
                        except ProcessLookupError:
                            pass
        except Exception as e:
            log(f"stop_playback error: {e}")

    _write_status({"playing": False, "stoppedAt": time.time()})
    return stopped


def spawn_detached_worker(
    text: str,
    engine_override: Optional[str] = None,
    voice_override: Optional[str] = None,
    speed_override: Optional[float] = None,
    pitch_override: Optional[int] = None,
    conv_id: str = "",
    step_index: int = -1,
    raw: bool = False,
) -> Path:
    """Write text to a temp file and launch a detached worker process immediately."""
    ensure_state_dir()
    stop_playback()

    txt_file = STATE_DIR / f"speak_{uuid.uuid4().hex[:10]}.txt"
    txt_file.write_text(text, encoding="utf-8")

    cmd = [sys.executable, str(Path(__file__).resolve()), "--worker", "--text-file", str(txt_file)]
    if raw:
        cmd.append("--raw")
    if engine_override:
        cmd.extend(["--engine", engine_override])
    if voice_override:
        cmd.extend(["--voice", voice_override])
    if speed_override is not None:
        cmd.extend(["--speed", str(speed_override)])
    if pitch_override is not None:
        cmd.extend(["--pitch", str(pitch_override)])
    if conv_id:
        cmd.extend(["--conv-id", conv_id])
    if step_index >= 0:
        cmd.extend(["--step-index", str(step_index)])

    popen_kwargs: dict[str, Any] = {
        "stdin": subprocess.DEVNULL,
        "stdout": subprocess.DEVNULL,
        "stderr": subprocess.DEVNULL,
        "close_fds": True,
        "cwd": str(PLUGIN_ROOT),
    }
    if os.name == "nt":
        popen_kwargs["creationflags"] = CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
    else:
        popen_kwargs["start_new_session"] = True

    subprocess.Popen(cmd, **popen_kwargs)
    return txt_file


# ---------------------------------------------------------------------------
# Antigravity Conversation & Per-Reply Transcript Reader
# ---------------------------------------------------------------------------

def get_brain_dir() -> Path:
    override = os.environ.get("ANTIGRAVITY_BRAIN_DIR", "").strip()
    if override:
        return Path(override)
    return Path.home() / ".gemini" / "antigravity" / "brain"


def _extract_user_title(raw_content: str) -> str:
    m = re.search(r"<USER_REQUEST>\s*([\s\S]*?)\s*</USER_REQUEST>", raw_content)
    txt = m.group(1) if m else raw_content
    txt = re.sub(r"\s+", " ", txt).strip()
    return (txt[:48] + "…") if len(txt) > 48 else (txt or "未命名对话")


def _find_transcript_file(conv_dir: Path) -> Optional[Path]:
    logs_dir = conv_dir / ".system_generated" / "logs"
    for name in ("transcript_full.jsonl", "transcript.jsonl"):
        p = logs_dir / name
        if p.exists():
            return p
    return None


def list_conversations(limit: int = 15) -> list[dict[str, Any]]:
    brain = get_brain_dir()
    if not brain.exists():
        return []

    entries: list[tuple[float, Path, Path]] = []
    for child in brain.iterdir():
        if not child.is_dir():
            continue
        tf = _find_transcript_file(child)
        if tf:
            try:
                mtime = tf.stat().st_mtime
                entries.append((mtime, child, tf))
            except Exception:
                pass

    entries.sort(key=lambda x: x[0], reverse=True)
    result: list[dict[str, Any]] = []

    for mtime, conv_dir, tf in entries[:limit]:
        title = conv_dir.name[:8]
        reply_count = 0
        try:
            with open(tf, "r", encoding="utf-8", errors="ignore") as f:
                for line in f:
                    if not line.strip():
                        continue
                    try:
                        rec = json.loads(line)
                    except Exception:
                        continue
                    rtype = rec.get("type")
                    if rtype == "USER_INPUT" and title == conv_dir.name[:8]:
                        c = rec.get("content")
                        if isinstance(c, str) and c.strip():
                            title = _extract_user_title(c)
                    elif rec.get("source") == "MODEL" and rtype == "PLANNER_RESPONSE":
                        c = rec.get("content")
                        if isinstance(c, str) and c.strip():
                            reply_count += 1
        except Exception:
            pass

        result.append({
            "id": conv_dir.name,
            "title": title,
            "replyCount": reply_count,
            "updatedAt": datetime.datetime.fromtimestamp(mtime).strftime("%m-%d %H:%M"),
        })

    return result


def get_conversation_replies(conv_id: str = "", limit: int = 40) -> dict[str, Any]:
    """Return all assistant replies for a conversation (newest first)."""
    brain = get_brain_dir()
    if not conv_id:
        convs = list_conversations(limit=1)
        if not convs:
            return {"conversationId": "", "title": "", "replies": []}
        conv_id = convs[0]["id"]

    conv_dir = brain / conv_id
    tf = _find_transcript_file(conv_dir)
    if not tf:
        return {"conversationId": conv_id, "title": conv_id[:8], "replies": []}

    title = conv_id[:8]
    replies: list[dict[str, Any]] = []
    last_user_prompt = ""

    try:
        with open(tf, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                if not line.strip():
                    continue
                try:
                    rec = json.loads(line)
                except Exception:
                    continue
                rtype = rec.get("type")
                if rtype == "USER_INPUT":
                    c = rec.get("content")
                    if isinstance(c, str) and c.strip():
                        extracted = _extract_user_title(c)
                        if title == conv_id[:8]:
                            title = extracted
                        last_user_prompt = extracted
                elif rec.get("source") == "MODEL" and rtype == "PLANNER_RESPONSE":
                    c = rec.get("content")
                    if isinstance(c, str) and c.strip():
                        step_idx = int(rec.get("step_index", len(replies)))
                        cleaned = clean_markdown_for_speech(c, skip_code_blocks=True, max_chars=0)
                        created = str(rec.get("created_at") or "")
                        time_label = ""
                        if created:
                            try:
                                dt = datetime.datetime.fromisoformat(created.replace("Z", "+00:00")).astimezone()
                                time_label = dt.strftime("%H:%M:%S")
                            except Exception:
                                time_label = created[11:19]
                        replies.append({
                            "turn": len(replies) + 1,
                            "stepIndex": step_idx,
                            "time": time_label,
                            "prompt": last_user_prompt,
                            "charCount": len(cleaned),
                            "preview": (cleaned[:160] + "…") if len(cleaned) > 160 else cleaned,
                            "rawContent": c,
                        })
    except Exception as e:
        log(f"get_conversation_replies error: {e}")

    replies.reverse()  # newest on top
    return {
        "conversationId": conv_id,
        "title": title,
        "replies": replies[:limit],
    }


def get_reply_text(conv_id: str, step_index: int) -> str:
    data = get_conversation_replies(conv_id, limit=200)
    for r in data.get("replies", []):
        if r.get("stepIndex") == step_index:
            return str(r.get("rawContent") or "")
    return ""


# ---------------------------------------------------------------------------
# Markdown -> Natural Speech Text Cleaning & Chunking
# ---------------------------------------------------------------------------

def _shorten_path_match(m: re.Match[str]) -> str:
    path_str = m.group(0)
    parts = re.split(r"[\\/]", path_str.rstrip("\\/"))
    last = parts[-1] if parts else path_str
    return last or path_str


def clean_markdown_for_speech(text: str, skip_code_blocks: bool = True, max_chars: int = 1500) -> str:
    if not text:
        return ""

    s = text.replace("\r\n", "\n").replace("\r", "\n")

    s = re.sub(r"<plugin-card[^>]*>.*?</plugin-card>", "", s, flags=re.DOTALL | re.IGNORECASE)
    s = re.sub(r"</?(?:br|hr|div|span|p|details|summary|sup|sub|img|a)[^>]*>", " ", s, flags=re.IGNORECASE)

    if skip_code_blocks:
        def _code_repl(match: re.Match[str]) -> str:
            block = match.group(0)
            if block.count("\n") >= 2:
                return "\n（此处省略一段代码）\n"
            inner = re.sub(r"^```[^\n]*\n?|\n?```$", "", block).strip()
            return f" {inner} " if len(inner) <= 40 else "\n（此处省略一段代码）\n"

        s = re.sub(r"```[\s\S]*?```", _code_repl, s)
    else:
        s = re.sub(r"```[^\n]*\n?", "", s)
        s = s.replace("```", "")

    s = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", s)
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
    s = re.sub(r"\(\s*(?:https?|file|customization|sidecar)://[^\s)]+\s*\)", "", s)
    s = re.sub(r"(?:https?|file|customization|sidecar)://\S+", "", s)
    s = re.sub(r"[A-Za-z]:\\(?:[^\\\s`\"'<>|()]+\\)+[^\\\s`\"'<>|()]*", _shorten_path_match, s)
    s = re.sub(r"`([^`]+)`", r"\1", s)
    s = re.sub(r"^\s*[-*_]{3,}\s*$", "", s, flags=re.MULTILINE)
    s = re.sub(r"^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$", "", s, flags=re.MULTILINE)
    s = re.sub(
        r"^\s*\|(.+)\|\s*$",
        lambda m: "，".join(c.strip() for c in m.group(1).split("|") if c.strip()),
        s,
        flags=re.MULTILINE,
    )
    s = re.sub(r"^\s{0,3}#{1,6}\s+(.+?)\s*#*$", r"\1。", s, flags=re.MULTILINE)
    s = re.sub(r"^\s*>\s?", "", s, flags=re.MULTILINE)
    s = re.sub(r"^\s*[-*+]\s+", "", s, flags=re.MULTILINE)
    s = re.sub(r"^\s*\d+\.\s+", "", s, flags=re.MULTILINE)
    s = re.sub(r"\*\*(.+?)\*\*", r"\1", s)
    s = re.sub(r"__(.+?)__", r"\1", s)
    s = re.sub(r"~~(.+?)~~", r"\1", s)
    s = re.sub(r"(?<!\w)\*([^*\n]+)\*(?!\w)", r"\1", s)
    s = re.sub(r"(?:（此处省略一段代码）\s*){2,}", "（此处省略多段代码）\n", s)

    lines = [ln.strip() for ln in s.split("\n")]
    cleaned_lines: list[str] = []
    for ln in lines:
        if not ln:
            continue
        if ln[-1] not in "。！？；.!?;：:）)】」\"'":
            ln += "。"
        cleaned_lines.append(ln)

    result = "\n".join(cleaned_lines)
    result = re.sub(r"[ \t]{2,}", " ", result)
    result = re.sub(r"。{2,}", "。", result)
    result = result.strip()

    if max_chars > 0 and len(result) > max_chars:
        cut = result[:max_chars]
        last_break = max(
            cut.rfind("。"),
            cut.rfind("！"),
            cut.rfind("？"),
            cut.rfind("\n"),
            cut.rfind(". "),
        )
        if last_break > max_chars * 0.5:
            cut = cut[: last_break + 1]
        result = cut.rstrip() + " 后续内容较长，已自动省略。"

    return result


def detect_chunk_lang(text: str, configured_lang: str = "auto") -> str:
    if configured_lang and configured_lang.lower() != "auto":
        return configured_lang
    if re.search(r"[\u3040-\u30ff]", text):
        return "ja"
    if re.search(r"[\u4e00-\u9fff]", text):
        return "zh-CN"
    return "en"


def split_into_chunks(text: str, max_len: int) -> list[str]:
    if not text:
        return []

    parts = re.split(r"(?<=[。！？；\n!?])|(?<=\.)\s+", text)
    sentences = [p.strip() for p in parts if p and p.strip()]

    chunks: list[str] = []
    buf = ""

    def flush_buf() -> None:
        nonlocal buf
        if buf.strip():
            chunks.append(buf.strip())
        buf = ""

    for sent in sentences:
        if len(sent) > max_len:
            flush_buf()
            sub_parts = re.split(r"(?<=[，、,;：:])|(?<=,)\s+", sent)
            sub_buf = ""
            for sp in sub_parts:
                sp = sp.strip()
                if not sp:
                    continue
                if len(sp) > max_len:
                    if sub_buf:
                        chunks.append(sub_buf.strip())
                        sub_buf = ""
                    for i in range(0, len(sp), max_len):
                        piece = sp[i : i + max_len].strip()
                        if piece:
                            chunks.append(piece)
                elif len(sub_buf) + len(sp) + 1 <= max_len:
                    sub_buf = f"{sub_buf} {sp}".strip() if sub_buf else sp
                else:
                    if sub_buf:
                        chunks.append(sub_buf.strip())
                    sub_buf = sp
            if sub_buf:
                chunks.append(sub_buf.strip())
        elif len(buf) + len(sent) + 1 <= max_len:
            buf = f"{buf} {sent}".strip() if buf else sent
        else:
            flush_buf()
            buf = sent

    flush_buf()
    return chunks


# ---------------------------------------------------------------------------
# 4 TTS Synthesizers
# ---------------------------------------------------------------------------

def synthesize_edge_tts(
    text: str,
    voice: str,
    speed: float,
    pitch: int,
    out_dir: Path,
) -> Path:
    """Synthesize MP3 using Microsoft Edge Neural TTS with native rate & pitch."""
    import edge_tts

    rate_pct = max(-50, min(100, int(round((speed - 1.0) * 100))))
    pitch_hz = max(-50, min(50, int(round(pitch))))
    rate_str = f"{rate_pct:+d}%"
    pitch_str = f"{pitch_hz:+d}Hz"
    out_path = out_dir / f"edge_{uuid.uuid4().hex[:8]}.mp3"

    async def _run() -> None:
        comm = edge_tts.Communicate(
            text=text,
            voice=voice or "zh-CN-XiaoxiaoNeural",
            rate=rate_str,
            pitch=pitch_str,
        )
        await comm.save(str(out_path))

    asyncio.run(_run())
    if not out_path.exists() or out_path.stat().st_size < 128:
        raise RuntimeError("Edge TTS returned empty audio")
    return out_path


def synthesize_gemini(
    text: str,
    api_key: str,
    models: list[str],
    voice: str,
    style_prompt: str,
    timeout: int,
    out_dir: Path,
) -> Path:
    """Call official Gemini API v1beta TTS endpoint and save .wav/.mp3."""
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY not configured")

    prompt_text = f"{style_prompt}\n{text}" if style_prompt else text
    payload = {
        "contents": [{"parts": [{"text": prompt_text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {
                "voiceConfig": {
                    "prebuiltVoiceConfig": {
                        "voiceName": voice or "Kore",
                    }
                }
            },
        },
    }
    body_bytes = json.dumps(payload).encode("utf-8")

    last_err: Optional[Exception] = None
    for model in models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:generateContent"
        req = urllib.request.Request(
            url,
            data=body_bytes,
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": api_key,
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            err_body = ""
            try:
                err_body = e.read().decode("utf-8", errors="ignore")[:300]
            except Exception:
                pass
            last_err = RuntimeError(f"Gemini HTTP {e.code} ({model}): {err_body}")
            log(str(last_err))
            if e.code in (401, 403):
                raise last_err
            continue
        except Exception as e:
            last_err = e
            log(f"Gemini request error ({model}): {e}")
            continue

        candidates = data.get("candidates") or []
        audio_b64 = None
        mime_type = ""
        for cand in candidates:
            parts = ((cand.get("content") or {}).get("parts")) or []
            for part in parts:
                inline = part.get("inlineData") or part.get("inline_data")
                if inline and inline.get("data"):
                    audio_b64 = inline["data"]
                    mime_type = str(inline.get("mimeType") or inline.get("mime_type") or "")
                    break
            if audio_b64:
                break

        if not audio_b64:
            last_err = RuntimeError(f"Gemini ({model}) returned no audio data")
            log(str(last_err))
            continue

        raw_audio = base64.b64decode(audio_b64)
        file_stem = out_dir / f"gemini_{uuid.uuid4().hex[:8]}"

        if raw_audio[:4] == b"RIFF" or "wav" in mime_type.lower():
            out_path = file_stem.with_suffix(".wav")
            out_path.write_bytes(raw_audio)
            return out_path
        if (
            raw_audio[:3] == b"ID3"
            or raw_audio[:2] in (b"\xff\xfb", b"\xff\xf3")
            or "mpeg" in mime_type.lower()
            or "mp3" in mime_type.lower()
        ):
            out_path = file_stem.with_suffix(".mp3")
            out_path.write_bytes(raw_audio)
            return out_path

        rate_match = re.search(r"rate=(\d+)", mime_type, re.IGNORECASE)
        sample_rate = int(rate_match.group(1)) if rate_match else 24000
        out_path = file_stem.with_suffix(".wav")
        with wave.open(str(out_path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sample_rate)
            wf.writeframes(raw_audio)
        return out_path

    raise last_err or RuntimeError("All Gemini TTS models failed")


def synthesize_google_tts(
    text: str,
    lang: str,
    timeout: int,
    out_dir: Path,
) -> Path:
    """Call Google Translate TTS endpoint (free, zero API key) and save .mp3."""
    params = urllib.parse.urlencode({
        "ie": "UTF-8",
        "client": "tw-ob",
        "tl": lang,
        "q": text,
    })
    url = f"https://translate.google.com/translate_tts?{params}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Referer": "https://translate.google.com/",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        audio_bytes = resp.read()
    if len(audio_bytes) < 128:
        raise RuntimeError(f"Google TTS returned unexpectedly small payload ({len(audio_bytes)} bytes)")
    out_path = out_dir / f"google_{uuid.uuid4().hex[:8]}.mp3"
    out_path.write_bytes(audio_bytes)
    return out_path


def synthesize_sapi_wav(
    text: str,
    voice: str,
    speed: float,
    pitch: int,
    out_dir: Path,
) -> Path:
    """Synthesize offline Windows SAPI audio to WAV with SSML speed & pitch."""
    if os.name != "nt":
        raise RuntimeError("Windows SAPI is only available on Windows")

    out_wav = out_dir / f"sapi_{uuid.uuid4().hex[:8]}.wav"
    ssml_file = out_dir / f"sapi_{uuid.uuid4().hex[:8]}.xml"
    txt_file = out_dir / f"sapi_{uuid.uuid4().hex[:8]}.txt"
    txt_file.write_text(text, encoding="utf-8")

    lang = detect_chunk_lang(text, "auto")
    xml_lang = "en-US" if lang == "en" else ("ja-JP" if lang == "ja" else "zh-CN")
    pitch_pct = max(-40, min(40, int(round(pitch * 0.8))))
    escaped = xml_escape(text)
    voice_open = f'<voice name="{xml_escape(voice)}">' if voice else ""
    voice_close = "</voice>" if voice else ""
    ssml = (
        f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{xml_lang}">'
        f'{voice_open}<prosody rate="{speed:.2f}" pitch="{pitch_pct:+d}%">{escaped}</prosody>{voice_close}'
        f"</speak>"
    )
    ssml_file.write_text(ssml, encoding="utf-8")

    rate_int = max(-10, min(10, int(round((speed - 1.0) * 6))))
    voice_sel = voice.replace("'", "''")
    ps_script = f"""
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$v = '{voice_sel}'
if ($v) {{ try {{ $s.SelectVoice($v) }} catch {{}} }}
$s.SetOutputToWaveFile('{str(out_wav)}')
try {{
  $xml = Get-Content -LiteralPath '{str(ssml_file)}' -Raw -Encoding UTF8
  $s.SpeakSsml($xml)
}} catch {{
  $s.Rate = {rate_int}
  $t = Get-Content -LiteralPath '{str(txt_file)}' -Raw -Encoding UTF8
  $s.Speak($t)
}}
$s.SetOutputToNull()
"""
    try:
        res = subprocess.run(
            ["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-Command", ps_script],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            creationflags=CREATE_NO_WINDOW,
            timeout=30,
        )
        if res.returncode != 0 or not out_wav.exists() or out_wav.stat().st_size < 100:
            raise RuntimeError(f"SAPI synth failed: {res.stderr.strip()}")
        return out_wav
    finally:
        ssml_file.unlink(missing_ok=True)
        txt_file.unlink(missing_ok=True)


# ---------------------------------------------------------------------------
# Windows Native MCI Audio Player (MP3 + WAV)
# ---------------------------------------------------------------------------

def _mci_send(cmd: str) -> tuple[int, str]:
    winmm = ctypes.windll.winmm
    buf = ctypes.create_unicode_buffer(256)
    err = winmm.mciSendStringW(cmd, buf, 255, 0)
    if err != 0:
        errbuf = ctypes.create_unicode_buffer(256)
        winmm.mciGetErrorStringW(err, errbuf, 255)
        return err, errbuf.value
    return 0, buf.value


def play_audio_file(audio_path: Path, speed: float, my_token: str) -> bool:
    """Play an MP3 or WAV file via Windows MCI. Returns False if interrupted."""
    if my_token and read_token() != my_token:
        return False

    alias = f"agytts_{uuid.uuid4().hex[:6]}"
    err, msg = _mci_send(f'open "{audio_path}" type mpegvideo alias {alias}')
    if err != 0:
        raise RuntimeError(f"MCI open failed ({err}): {msg}")

    try:
        if abs(speed - 1.0) > 0.02:
            mci_speed = max(500, min(2000, int(round(speed * 1000))))
            _mci_send(f"set {alias} speed {mci_speed}")

        err, msg = _mci_send(f"play {alias}")
        if err != 0:
            raise RuntimeError(f"MCI play failed ({err}): {msg}")

        while True:
            if my_token and read_token() != my_token:
                _mci_send(f"stop {alias}")
                return False
            err, mode = _mci_send(f"status {alias} mode")
            if err != 0 or mode.lower() != "playing":
                break
            time.sleep(0.06)
        return True
    finally:
        _mci_send(f"close {alias}")


# ---------------------------------------------------------------------------
# Orchestrated Pipelined Playback
# ---------------------------------------------------------------------------

def speak_text_sync(
    raw_text: str,
    cfg: Optional[dict[str, Any]] = None,
    clean_markdown: bool = True,
    engine_override: Optional[str] = None,
    voice_override: Optional[str] = None,
    speed_override: Optional[float] = None,
    pitch_override: Optional[int] = None,
    register_pid: bool = True,
    conv_id: str = "",
    step_index: int = -1,
) -> dict[str, Any]:
    """Synthesize and play text with pipelined prefetching and clean fallback."""
    cfg = dict(cfg or load_config())
    if engine_override:
        cfg["engine"] = engine_override
    if speed_override is not None:
        cfg["speed"] = float(speed_override)
    if pitch_override is not None:
        cfg["pitch"] = int(pitch_override)

    text = (
        clean_markdown_for_speech(
            raw_text,
            skip_code_blocks=bool(cfg.get("skipCodeBlocks", True)),
            max_chars=int(cfg.get("maxChars", 1500)),
        )
        if clean_markdown
        else raw_text.strip()
    )

    min_chars = int(cfg.get("minChars", 2))
    if len(text) < min_chars:
        return {"ok": True, "skipped": True, "reason": "text_too_short"}

    ensure_state_dir()
    my_token = uuid.uuid4().hex
    if register_pid:
        TOKEN_FILE.write_text(my_token, encoding="utf-8")
        PID_FILE.write_text(str(os.getpid()), encoding="utf-8")

    engine = get_effective_engine(cfg)
    fallback = bool(cfg.get("fallbackOnError", True))
    speed = max(0.5, min(2.0, float(cfg.get("speed", 1.0))))
    pitch = max(-50, min(50, int(cfg.get("pitch", 0))))
    timeout = int(cfg.get("requestTimeoutSeconds", 25))
    google_lang = str(cfg.get("googleLang") or "auto")

    tmp_dir = Path(tempfile.mkdtemp(prefix="agy_tts_"))
    used_engine = engine
    preview = (text[:80] + "…") if len(text) > 80 else text

    def cleanup() -> None:
        try:
            for p in tmp_dir.glob("*"):
                p.unlink(missing_ok=True)
            tmp_dir.rmdir()
        except Exception:
            pass
        if register_pid:
            try:
                if PID_FILE.exists() and PID_FILE.read_text(encoding="utf-8").strip() == str(os.getpid()):
                    PID_FILE.unlink(missing_ok=True)
                    _write_status({"playing": False, "finishedAt": time.time()})
            except Exception:
                pass

    try:
        if fallback:
            if engine == "gemini":
                attempt_order = ["gemini", "edge", "google", "sapi"]
            elif engine == "edge":
                attempt_order = ["edge", "google", "sapi"]
            elif engine == "google":
                attempt_order = ["google", "edge", "sapi"]
            else:
                attempt_order = ["sapi"]
        else:
            attempt_order = [engine]

        last_error: Optional[Exception] = None

        for current_eng in attempt_order:
            if register_pid and read_token() != my_token:
                return {"ok": True, "interrupted": True, "engine": current_eng}

            used_engine = current_eng
            try:
                if current_eng == "edge":
                    if not has_edge_tts():
                        raise RuntimeError("edge-tts package not installed")
                    voice = voice_override or str(cfg.get("edgeVoice") or "zh-CN-XiaoxiaoNeural")
                    chunks = split_into_chunks(text, max_len=450)
                    _write_status({
                        "playing": True, "pid": os.getpid(), "engine": "edge", "voice": voice,
                        "convId": conv_id, "stepIndex": step_index, "preview": preview, "startedAt": time.time(),
                    })
                    log(f"Speaking via Edge Neural ({voice}, speed={speed}, pitch={pitch}Hz, {len(chunks)} chunks)")

                    with ThreadPoolExecutor(max_workers=2) as pool:
                        futures = [
                            pool.submit(synthesize_edge_tts, ch, voice, speed, pitch, tmp_dir)
                            for ch in chunks
                        ]
                        for fut in futures:
                            if register_pid and read_token() != my_token:
                                return {"ok": True, "interrupted": True, "engine": "edge"}
                            audio_path = fut.result()
                            try:
                                # Speed & pitch already baked natively into Edge MP3 -> play at 1.0
                                completed = play_audio_file(audio_path, 1.0, my_token if register_pid else "")
                            finally:
                                audio_path.unlink(missing_ok=True)
                            if not completed:
                                return {"ok": True, "interrupted": True, "engine": "edge"}
                    return {"ok": True, "engine": "edge", "voice": voice, "chars": len(text)}

                if current_eng == "gemini":
                    api_key = get_gemini_api_key(cfg)
                    if not api_key:
                        raise RuntimeError("GEMINI_API_KEY not set")
                    models = list(cfg.get("geminiModels") or DEFAULT_CONFIG["geminiModels"])
                    voice = voice_override or str(cfg.get("geminiVoice") or "Kore")
                    style_prompt = str(cfg.get("geminiStylePrompt") or "")
                    chunks = split_into_chunks(text, max_len=550)
                    _write_status({
                        "playing": True, "pid": os.getpid(), "engine": "gemini", "voice": voice,
                        "convId": conv_id, "stepIndex": step_index, "preview": preview, "startedAt": time.time(),
                    })
                    log(f"Speaking via Gemini ({models[0]}, voice={voice}, {len(chunks)} chunks)")

                    with ThreadPoolExecutor(max_workers=2) as pool:
                        futures = [
                            pool.submit(
                                synthesize_gemini,
                                ch, api_key, models, voice, style_prompt, timeout, tmp_dir,
                            )
                            for ch in chunks
                        ]
                        for fut in futures:
                            if register_pid and read_token() != my_token:
                                return {"ok": True, "interrupted": True, "engine": "gemini"}
                            audio_path = fut.result()
                            try:
                                completed = play_audio_file(audio_path, speed, my_token if register_pid else "")
                            finally:
                                audio_path.unlink(missing_ok=True)
                            if not completed:
                                return {"ok": True, "interrupted": True, "engine": "gemini"}
                    return {"ok": True, "engine": "gemini", "voice": voice, "chars": len(text)}

                if current_eng == "google":
                    chunks = split_into_chunks(text, max_len=150)
                    _write_status({
                        "playing": True, "pid": os.getpid(), "engine": "google", "voice": google_lang,
                        "convId": conv_id, "stepIndex": step_index, "preview": preview, "startedAt": time.time(),
                    })
                    log(f"Speaking via Google TTS ({len(chunks)} chunks, speed={speed})")

                    with ThreadPoolExecutor(max_workers=2) as pool:
                        futures = [
                            pool.submit(
                                synthesize_google_tts,
                                ch, detect_chunk_lang(ch, google_lang), timeout, tmp_dir,
                            )
                            for ch in chunks
                        ]
                        for fut in futures:
                            if register_pid and read_token() != my_token:
                                return {"ok": True, "interrupted": True, "engine": "google"}
                            audio_path = fut.result()
                            try:
                                completed = play_audio_file(audio_path, speed, my_token if register_pid else "")
                            finally:
                                audio_path.unlink(missing_ok=True)
                            if not completed:
                                return {"ok": True, "interrupted": True, "engine": "google"}
                    return {"ok": True, "engine": "google", "chars": len(text)}

                if current_eng == "sapi":
                    voice = voice_override or str(cfg.get("sapiVoice") or "")
                    chunks = split_into_chunks(text, max_len=500)
                    _write_status({
                        "playing": True, "pid": os.getpid(), "engine": "sapi", "voice": voice or "Windows Default",
                        "convId": conv_id, "stepIndex": step_index, "preview": preview, "startedAt": time.time(),
                    })
                    log(f"Speaking via Windows SAPI (voice={voice or 'default'}, speed={speed}, pitch={pitch}Hz)")

                    for ch in chunks:
                        if register_pid and read_token() != my_token:
                            return {"ok": True, "interrupted": True, "engine": "sapi"}
                        audio_path = synthesize_sapi_wav(ch, voice, speed, pitch, tmp_dir)
                        try:
                            completed = play_audio_file(audio_path, 1.0, my_token if register_pid else "")
                        finally:
                            audio_path.unlink(missing_ok=True)
                        if not completed:
                            return {"ok": True, "interrupted": True, "engine": "sapi"}
                    return {"ok": True, "engine": "sapi", "voice": voice, "chars": len(text)}

            except Exception as e:
                last_error = e
                log(f"Engine '{current_eng}' failed: {e}")
                continue

        return {"ok": False, "engine": used_engine, "error": str(last_error)}
    finally:
        cleanup()


def main() -> int:
    parser = argparse.ArgumentParser(description="Antigravity Read Aloud Worker")
    parser.add_argument("--worker", action="store_true")
    parser.add_argument("--text-file", type=str)
    parser.add_argument("--text", type=str)
    parser.add_argument("--raw", action="store_true")
    parser.add_argument("--engine", type=str, default=None)
    parser.add_argument("--voice", type=str, default=None)
    parser.add_argument("--speed", type=float, default=None)
    parser.add_argument("--pitch", type=int, default=None)
    parser.add_argument("--conv-id", type=str, default="")
    parser.add_argument("--step-index", type=int, default=-1)
    args = parser.parse_args()

    text = ""
    if args.text_file:
        tf = Path(args.text_file)
        if tf.exists():
            text = tf.read_text(encoding="utf-8", errors="ignore")
            if args.worker:
                tf.unlink(missing_ok=True)
    elif args.text:
        text = args.text

    if not text.strip():
        return 0

    res = speak_text_sync(
        text,
        clean_markdown=not args.raw,
        engine_override=args.engine,
        voice_override=args.voice,
        speed_override=args.speed,
        pitch_override=args.pitch,
        register_pid=True,
        conv_id=args.conv_id,
        step_index=args.step_index,
    )
    if not args.worker:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8")
        print(json.dumps(res, ensure_ascii=False))
    return 0 if res.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(main())
