#!/usr/bin/env python3
"""
Antigravity Read Aloud TTS Engine (v2.0 — 6 Engines + Instant Local Models)
Engines:
  1. onecore : Windows OneCore WinRT (~58ms instant offline, Yaoyao/Kangkang/Huihui, native rate & pitch)
  2. kokoro  : Local Kokoro 82M INT8 neural TTS via sherpa-onnx (free, offline, 103 bilingual zh/en voices)
  3. edge    : Microsoft Edge Neural TTS (free, 15+ neural voices, native SSML rate & pitch, fast first-clause)
  4. gemini  : Official Gemini API v1beta TTS (30 Studio voices, requires GEMINI_API_KEY)
  5. google  : Google Translate TTS (zero-key, zero pip dependency)
  6. sapi    : Classic Windows SAPI5 offline fallback
"""

from __future__ import annotations

import argparse
import asyncio
import atexit
import base64
from collections import deque
from concurrent.futures import ThreadPoolExecutor
import ctypes
import datetime
import json
import locale
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import wave
from pathlib import Path
from typing import Any, Callable, Optional
from xml.sax.saxutils import escape as xml_escape

PLUGIN_ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = PLUGIN_ROOT / "tts_config.json"
STATE_DIR = PLUGIN_ROOT / ".state"
TOKEN_FILE = STATE_DIR / "token.txt"
PID_FILE = STATE_DIR / "player.pid"
STATUS_FILE = STATE_DIR / "status.json"
DAEMON_INFO_FILE = STATE_DIR / "daemon.json"
MANUAL_ACTION_FILE = STATE_DIR / "manual_action.txt"
LOG_FILE = STATE_DIR / "read_aloud.log"

VALID_ENGINES = ("auto", "edge", "onecore", "kokoro", "gemini", "google", "sapi")
VALID_LANGUAGES = ("auto", "zh-CN", "en")
ALLOWED_CONFIG_KEYS = {
    "language", "autoRead", "stopOnNewTurn", "engine", "fallbackOnError",
    "kokoroModelDir", "kokoroVoice", "onecoreVoice",
    "edgeVoice", "geminiApiKey", "geminiModels", "geminiVoice",
    "geminiStylePrompt", "googleLang", "sapiVoice", "speed",
    "pitch", "skipCodeBlocks", "skipInlineTech", "skipUrlsAndPaths",
    "skipParentheticals", "skipTables", "maxChars", "minChars", "requestTimeoutSeconds",
}

DEFAULT_KOKORO_CANDIDATES = [
    str(PLUGIN_ROOT / "models" / "kokoro-multi-lang-v1_1"),
    str(PLUGIN_ROOT / "models" / "kokoro-int8-multi-lang-v1_1"),
]

DEFAULT_CONFIG: dict[str, Any] = {
    "language": "auto",
    "autoRead": True,
    "stopOnNewTurn": True,
    "engine": "auto",
    "fallbackOnError": True,
    "kokoroModelDir": "",
    "kokoroVoice": "45",
    "onecoreVoice": "Microsoft Yaoyao",
    "edgeVoice": "zh-CN-XiaoxiaoNeural",
    "geminiApiKey": "",
    "geminiModels": [
        "gemini-3.8-flash-tts",
        "gemini-3.8-flash-lite-tts",
        "gemini-2.5-flash-preview-tts",
    ],
    "geminiVoice": "Kore",
    "geminiStylePrompt": "",
    "googleLang": "auto",
    "sapiVoice": "",
    "speed": 1.05,
    "pitch": 0,
    "skipCodeBlocks": True,
    "skipInlineTech": True,
    "skipUrlsAndPaths": True,
    "skipParentheticals": False,
    "skipTables": False,
    "maxChars": 0,
    "minChars": 2,
    "requestTimeoutSeconds": 25,
}

KOKORO_VOICES: list[dict[str, str]] = [
    {"id": "45", "label": "zf_078 · 柔和女声", "labelEn": "zf_078 · Soft Female (zh/en)", "locale": "zh-CN"},
    {"id": "3", "label": "zf_001 · 清澈女声", "labelEn": "zf_001 · Clear Female (zh/en)", "locale": "zh-CN"},
    {"id": "10", "label": "zf_008 · 温暖女声", "labelEn": "zf_008 · Warm Female (zh/en)", "locale": "zh-CN"},
    {"id": "22", "label": "zf_036 · 知性女声", "labelEn": "zf_036 · Calm Female (zh/en)", "locale": "zh-CN"},
    {"id": "34", "label": "zf_059 · 自然女声", "labelEn": "zf_059 · Natural Female (zh/en)", "locale": "zh-CN"},
    {"id": "49", "label": "zf_085 · 明朗女声", "labelEn": "zf_085 · Bright Female (zh/en)", "locale": "zh-CN"},
    {"id": "57", "label": "zf_099 · 轻柔女声", "labelEn": "zf_099 · Gentle Female (zh/en)", "locale": "zh-CN"},
    {"id": "58", "label": "zm_009 · 稳重男声", "labelEn": "zm_009 · Steady Male (zh/en)", "locale": "zh-CN"},
    {"id": "61", "label": "zm_012 · 清朗男声", "labelEn": "zm_012 · Clear Male (zh/en)", "locale": "zh-CN"},
    {"id": "70", "label": "zm_031 · 播音男声", "labelEn": "zm_031 · Narrator Male (zh/en)", "locale": "zh-CN"},
    {"id": "79", "label": "zm_053 · 磁性男声", "labelEn": "zm_053 · Deep Male (zh/en)", "locale": "zh-CN"},
    {"id": "0", "label": "af_maple · Natural Female", "labelEn": "af_maple · Natural Female (en-US)", "locale": "en-US"},
    {"id": "1", "label": "af_sol · Warm Female", "labelEn": "af_sol · Warm Female (en-US)", "locale": "en-US"},
    {"id": "2", "label": "bf_vale · British Female", "labelEn": "bf_vale · British Female (en-GB)", "locale": "en-GB"},
]

EDGE_VOICES: list[dict[str, str]] = [
    {"id": "zh-CN-XiaoxiaoNeural", "label": "晓晓 · 女声 (中文)", "labelEn": "Xiaoxiao · Female (zh-CN)", "locale": "zh-CN"},
    {"id": "zh-CN-YunxiNeural", "label": "云希 · 男声 (中文)", "labelEn": "Yunxi · Male (zh-CN)", "locale": "zh-CN"},
    {"id": "zh-CN-YunjianNeural", "label": "云健 · 播音男声 (中文)", "labelEn": "Yunjian · Broadcast Male (zh-CN)", "locale": "zh-CN"},
    {"id": "zh-CN-XiaoyiNeural", "label": "晓伊 · 活泼女声 (中文)", "labelEn": "Xiaoyi · Lively Female (zh-CN)", "locale": "zh-CN"},
    {"id": "zh-CN-YunyangNeural", "label": "云扬 · 新闻男声 (中文)", "labelEn": "Yunyang · News Male (zh-CN)", "locale": "zh-CN"},
    {"id": "zh-CN-liaoning-XiaobeiNeural", "label": "晓北 · 东北女声 (中文)", "labelEn": "Xiaobei · Northeastern Female (zh-CN)", "locale": "zh-CN"},
    {"id": "zh-CN-shaanxi-XiaoniNeural", "label": "晓妮 · 陕西女声 (中文)", "labelEn": "Xiaoni · Shaanxi Female (zh-CN)", "locale": "zh-CN"},
    {"id": "zh-TW-HsiaoChenNeural", "label": "曉臻 · 台湾女声 (繁中)", "labelEn": "HsiaoChen · Female (zh-TW)", "locale": "zh-TW"},
    {"id": "zh-TW-YunJheNeural", "label": "雲哲 · 台湾男声 (繁中)", "labelEn": "YunJhe · Male (zh-TW)", "locale": "zh-TW"},
    {"id": "zh-HK-HiuGaaiNeural", "label": "曉佳 · 粤语女声 (粤语)", "labelEn": "HiuGaai · Female (zh-HK)", "locale": "zh-HK"},
    {"id": "en-US-AriaNeural", "label": "Aria · Female (en-US)", "labelEn": "Aria · Female (en-US)", "locale": "en-US"},
    {"id": "en-US-GuyNeural", "label": "Guy · Male (en-US)", "labelEn": "Guy · Male (en-US)", "locale": "en-US"},
    {"id": "en-US-JennyNeural", "label": "Jenny · Female (en-US)", "labelEn": "Jenny · Female (en-US)", "locale": "en-US"},
    {"id": "ja-JP-NanamiNeural", "label": "Nanami · 女声 (日本語)", "labelEn": "Nanami · Female (ja-JP)", "locale": "ja-JP"},
    {"id": "ja-JP-KeitaNeural", "label": "Keita · 男声 (日本語)", "labelEn": "Keita · Male (ja-JP)", "locale": "ja-JP"},
]

GEMINI_PREBUILT_VOICES: list[dict[str, str]] = [
    {"id": "Kore", "label": "Kore · 沉稳清晰", "labelEn": "Kore · Firm"},
    {"id": "Aoede", "label": "Aoede · 柔和自然", "labelEn": "Aoede · Breezy"},
    {"id": "Puck", "label": "Puck · 轻快活泼", "labelEn": "Puck · Upbeat"},
    {"id": "Charon", "label": "Charon · 播音资讯", "labelEn": "Charon · Informative"},
    {"id": "Zephyr", "label": "Zephyr · 明亮轻盈", "labelEn": "Zephyr · Bright"},
    {"id": "Fenrir", "label": "Fenrir · 稳重磁性", "labelEn": "Fenrir · Excitable"},
    {"id": "Leda", "label": "Leda · 年轻清澈", "labelEn": "Leda · Youthful"},
    {"id": "Orus", "label": "Orus · 沉稳男声", "labelEn": "Orus · Firm"},
    {"id": "Sulafat", "label": "Sulafat · 温暖亲和", "labelEn": "Sulafat · Warm"},
    {"id": "Achernar", "label": "Achernar · 柔和低语", "labelEn": "Achernar · Soft"},
    {"id": "Achird", "label": "Achird · 友好亲切", "labelEn": "Achird · Friendly"},
    {"id": "Algenib", "label": "Algenib · 沙哑质感", "labelEn": "Algenib · Gravelly"},
    {"id": "Algieba", "label": "Algieba · 顺滑舒缓", "labelEn": "Algieba · Smooth"},
    {"id": "Alnilam", "label": "Alnilam · 坚定清晰", "labelEn": "Alnilam · Firm"},
    {"id": "Autonoe", "label": "Autonoe · 明快", "labelEn": "Autonoe · Bright"},
    {"id": "Callirrhoe", "label": "Callirrhoe · 随和放松", "labelEn": "Callirrhoe · Easy-going"},
    {"id": "Despina", "label": "Despina · 柔顺", "labelEn": "Despina · Smooth"},
    {"id": "Enceladus", "label": "Enceladus · 轻柔气息", "labelEn": "Enceladus · Breathy"},
    {"id": "Erinome", "label": "Erinome · 清晰明朗", "labelEn": "Erinome · Clear"},
    {"id": "Gacrux", "label": "Gacrux · 成熟稳健", "labelEn": "Gacrux · Mature"},
    {"id": "Iapetus", "label": "Iapetus · 清晰", "labelEn": "Iapetus · Clear"},
    {"id": "Laomedeia", "label": "Laomedeia · 轻快", "labelEn": "Laomedeia · Upbeat"},
    {"id": "Pulcherrima", "label": "Pulcherrima · 干练直接", "labelEn": "Pulcherrima · Forward"},
    {"id": "Rasalgethi", "label": "Rasalgethi · 讲解风格", "labelEn": "Rasalgethi · Informative"},
    {"id": "Sadachbia", "label": "Sadachbia · 生动", "labelEn": "Sadachbia · Lively"},
    {"id": "Sadaltager", "label": "Sadaltager · 博学沉稳", "labelEn": "Sadaltager · Knowledgeable"},
    {"id": "Schedar", "label": "Schedar · 平稳均匀", "labelEn": "Schedar · Even"},
    {"id": "Umbriel", "label": "Umbriel · 轻松", "labelEn": "Umbriel · Easy-going"},
    {"id": "Vindemiatrix", "label": "Vindemiatrix · 温柔", "labelEn": "Vindemiatrix · Gentle"},
    {"id": "Zubenelgenubi", "label": "Zubenelgenubi · 随意自然", "labelEn": "Zubenelgenubi · Casual"},
]

GOOGLE_LANGS: list[dict[str, str]] = [
    {"id": "auto", "label": "自动检测", "labelEn": "Auto detect"},
    {"id": "zh-CN", "label": "简体中文 (zh-CN)", "labelEn": "Chinese Simplified (zh-CN)"},
    {"id": "zh-TW", "label": "繁體中文 (zh-TW)", "labelEn": "Chinese Traditional (zh-TW)"},
    {"id": "en", "label": "English (en)", "labelEn": "English (en)"},
    {"id": "ja", "label": "日本語 (ja)", "labelEn": "Japanese (ja)"},
    {"id": "ko", "label": "한국어 (ko)", "labelEn": "Korean (ko)"},
]

CREATE_NO_WINDOW = 0x08000000
CREATE_NEW_PROCESS_GROUP = 0x00000200

# In-process caches & locks (kept warm inside tts_daemon.py!)
_CONFIG_LOCK = threading.Lock()
_STATUS_LOCK = threading.Lock()
_ONECORE_LOCK = threading.Lock()
_ONECORE_WORKER: Optional["_OneCoreWorker"] = None
_KOKORO_LOCK = threading.Lock()
_KOKORO_INSTANCE: Any = None
_KOKORO_DIR_LOADED: str = ""
_ONECORE_VOICES_CACHE: Optional[list[dict[str, str]]] = None
_SAPI_VOICES_CACHE: Optional[list[dict[str, str]]] = None
_CONV_META_CACHE: dict[str, tuple[int, int, str, int]] = {}
_CONV_REPLIES_CACHE: dict[str, tuple[int, int, str, list[dict[str, Any]]]] = {}


def ensure_state_dir() -> None:
    STATE_DIR.mkdir(parents=True, exist_ok=True)


def _atomic_write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.parent / f".{path.name}.{os.getpid()}.{uuid.uuid4().hex[:6]}.tmp"
    try:
        tmp.write_text(text, encoding="utf-8")
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            tmp.unlink(missing_ok=True)


def mark_manual_action() -> None:
    try:
        ensure_state_dir()
        _atomic_write_text(MANUAL_ACTION_FILE, str(time.time()))
    except Exception:
        pass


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


def has_sherpa_onnx() -> bool:
    try:
        import sherpa_onnx  # noqa: F401
        return True
    except Exception:
        return False


def resolve_kokoro_dir(cfg: dict[str, Any]) -> Optional[Path]:
    candidates: list[Path] = []
    configured = str(cfg.get("kokoroModelDir") or "").strip()
    if configured:
        candidates.append(Path(configured))
    candidates.extend(Path(c) for c in DEFAULT_KOKORO_CANDIDATES)
    # Prefer full-precision FP32 (model.onnx) over INT8 anywhere in candidate list
    for p in candidates:
        if (p / "model.onnx").exists():
            return p
    for p in candidates:
        if (p / "model.int8.onnx").exists():
            return p
    return None


def has_kokoro_model(cfg: Optional[dict[str, Any]] = None) -> bool:
    return has_sherpa_onnx() and (resolve_kokoro_dir(cfg or load_config()) is not None)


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
    with _CONFIG_LOCK:
        _atomic_write_text(
            CONFIG_PATH,
            json.dumps(cfg, ensure_ascii=False, indent=2) + "\n",
        )


def safe_config(cfg: dict[str, Any]) -> dict[str, Any]:
    s = dict(cfg)
    if s.get("geminiApiKey"):
        s["geminiApiKey"] = "***SET***"
    return s


def normalize_language(raw: Any) -> str:
    s = str(raw or "auto").strip().lower()
    if s in ("", "auto"):
        return "auto"
    if s.startswith("zh"):
        return "zh-CN"
    if s.startswith("en"):
        return "en"
    raise ValueError(f"Unsupported language: {raw}")


def resolve_ui_lang(cfg: Optional[dict[str, Any]] = None) -> str:
    raw = str((cfg or load_config()).get("language") or "auto").strip().lower()
    if raw.startswith("zh"):
        return "zh-CN"
    if raw.startswith("en"):
        return "en"
    if os.name == "nt":
        try:
            lang_id = ctypes.windll.kernel32.GetUserDefaultUILanguage()
            if (lang_id & 0x3FF) == 0x04:
                return "zh-CN"
            return "en"
        except Exception:
            pass
    loc = (locale.getlocale()[0] or "").lower()
    return "zh-CN" if loc.startswith("zh") else "en"


def apply_config_patch(patch: dict[str, Any], cfg: Optional[dict[str, Any]] = None) -> dict[str, Any]:
    """Validate and atomically merge a partial config update onto the latest saved config."""
    if not isinstance(patch, dict):
        raise ValueError("Config patch must be a JSON object")
    with _CONFIG_LOCK:
        target = dict(cfg) if cfg is not None else load_config()
        for k, v in patch.items():
            if k not in ALLOWED_CONFIG_KEYS:
                continue
            if k == "language":
                target[k] = normalize_language(v)
            elif k == "geminiApiKey":
                if v == "***SET***":
                    continue
                target[k] = str(v or "").strip()
            elif k == "engine":
                eng = str(v or "").lower().strip()
                if eng not in VALID_ENGINES:
                    raise ValueError(f"Unsupported engine: {v}")
                target[k] = eng
            elif k == "speed":
                target[k] = round(max(0.5, min(2.0, float(v))), 2)
            elif k == "pitch":
                target[k] = max(-50, min(50, int(round(float(v)))))
            elif k == "maxChars":
                mc = int(v)
                target[k] = 0 if mc <= 0 else max(100, min(50000, mc))
            elif k == "minChars":
                target[k] = max(1, min(100, int(v)))
            elif k == "requestTimeoutSeconds":
                target[k] = max(5, min(120, int(v)))
            elif k in (
                "autoRead",
                "stopOnNewTurn",
                "fallbackOnError",
                "skipCodeBlocks",
                "skipInlineTech",
                "skipUrlsAndPaths",
                "skipParentheticals",
                "skipTables",
            ):
                target[k] = bool(v)
            elif k == "geminiModels":
                if not isinstance(v, list) or not all(isinstance(m, str) and m.strip() for m in v):
                    raise ValueError("geminiModels must be a non-empty list of model names")
                target[k] = [m.strip() for m in v]
            else:
                target[k] = str(v) if v is not None else ""
        _atomic_write_text(
            CONFIG_PATH,
            json.dumps(target, ensure_ascii=False, indent=2) + "\n",
        )
        return target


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
    """Resolve active engine. Paid cloud Gemini is only used when explicitly selected."""
    eng = str(cfg.get("engine") or "auto").lower().strip()
    if eng == "auto":
        if has_edge_tts():
            return "edge"
        if os.name == "nt":
            return "onecore"
        if has_kokoro_model(cfg):
            return "kokoro"
        return "google"
    if eng in ("edge", "onecore", "kokoro", "gemini", "google", "sapi"):
        return eng
    return "edge" if has_edge_tts() else "onecore"


# ---------------------------------------------------------------------------
# Voice Discovery (Windows OneCore + SAPI)
# ---------------------------------------------------------------------------

def list_onecore_voices() -> list[dict[str, str]]:
    global _ONECORE_VOICES_CACHE
    if _ONECORE_VOICES_CACHE is not None:
        return _ONECORE_VOICES_CACHE
    if os.name != "nt":
        return []
    ps_script = (
        "Add-Type -AssemblyName System.Runtime.WindowsRuntime; "
        "$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime]; "
        "$arr = @([Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | ForEach-Object { "
        "  [pscustomobject]@{ id = $_.DisplayName; label = ($_.DisplayName + ' (' + $_.Language + ', ' + $_.Gender + ')'); locale = $_.Language } "
        "}); "
        "ConvertTo-Json -InputObject $arr -Compress"
    )
    try:
        res = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_script],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="ignore",
            creationflags=CREATE_NO_WINDOW,
            timeout=6,
        )
        out = res.stdout.strip()
        if out:
            parsed = json.loads(out)
            voices = [parsed] if isinstance(parsed, dict) else (parsed if isinstance(parsed, list) else [])
            # Sort zh-CN voices to top (Yaoyao, Kangkang, Huihui)
            voices.sort(key=lambda v: (0 if str(v.get("locale", "")).startswith("zh") else 1, v.get("id", "")))
            _ONECORE_VOICES_CACHE = voices
            return voices
    except Exception as e:
        log(f"list_onecore_voices error: {e}")
    return [
        {"id": "Microsoft Yaoyao", "label": "Microsoft Yaoyao (zh-CN, Female)", "locale": "zh-CN"},
        {"id": "Microsoft Kangkang", "label": "Microsoft Kangkang (zh-CN, Male)", "locale": "zh-CN"},
        {"id": "Microsoft Huihui", "label": "Microsoft Huihui (zh-CN, Female)", "locale": "zh-CN"},
    ]


def list_sapi_voices() -> list[dict[str, str]]:
    global _SAPI_VOICES_CACHE
    if _SAPI_VOICES_CACHE is not None:
        return _SAPI_VOICES_CACHE
    if os.name != "nt":
        return []
    ps = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$arr = @($s.GetInstalledVoices() | ForEach-Object { "
        "  $v = $_.VoiceInfo; "
        "  [pscustomobject]@{ id = $v.Name; label = ($v.Name + ' (' + $v.Culture.Name + ')'); locale = $v.Culture.Name } "
        "}); "
        "ConvertTo-Json -InputObject $arr -Compress"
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
        if out:
            parsed = json.loads(out)
            voices = [parsed] if isinstance(parsed, dict) else (parsed if isinstance(parsed, list) else [])
            _SAPI_VOICES_CACHE = voices
            return voices
    except Exception as e:
        log(f"list_sapi_voices error: {e}")
    return []


def get_clipboard_text() -> str:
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
# Warm Daemon Client Helpers (Instant zero-cold-start dispatch!)
# ---------------------------------------------------------------------------

def get_daemon_info() -> Optional[dict[str, Any]]:
    if not DAEMON_INFO_FILE.exists():
        return None
    try:
        info = json.loads(DAEMON_INFO_FILE.read_text(encoding="utf-8"))
        pid = int(info.get("pid") or 0)
        port = int(info.get("port") or 0)
        token = str(info.get("token") or "")
        if pid > 0 and port > 0 and token and _is_pid_alive(pid):
            return info
    except Exception:
        pass
    return None


def call_daemon(path: str, payload: Optional[dict[str, Any]] = None, timeout: float = 2.0) -> Optional[dict[str, Any]]:
    """Send an instant loopback RPC to the warm persistent TTS daemon if running."""
    info = get_daemon_info()
    if not info:
        return None
    url = f"http://127.0.0.1:{info['port']}{path}"
    body = json.dumps(payload or {}).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "X-RA-Token": info["token"],
        },
        method="POST" if body is not None else "GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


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


def write_status(data: dict[str, Any]) -> None:
    try:
        with _STATUS_LOCK:
            ensure_state_dir()
            _atomic_write_text(STATUS_FILE, json.dumps(data, ensure_ascii=False))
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
                write_status(st)
        return st
    except Exception:
        return {"playing": False}


def read_token() -> str:
    try:
        return TOKEN_FILE.read_text(encoding="utf-8").strip()
    except Exception:
        return ""


def stop_playback() -> bool:
    """Immediately stop any playback (both warm daemon and standalone worker)."""
    ensure_state_dir()
    stopped = False
    try:
        _atomic_write_text(TOKEN_FILE, "STOP")
    except Exception:
        pass

    # Notify warm daemon first (instant stop, keeps daemon alive!)
    daemon_info = get_daemon_info()
    daemon_pid = int(daemon_info.get("pid") or 0) if daemon_info else 0
    if daemon_info:
        res = call_daemon("/stop", {}, timeout=1.5)
        if res and res.get("ok"):
            stopped = bool(res.get("stopped", True))

    if PID_FILE.exists():
        try:
            pid_str = PID_FILE.read_text(encoding="utf-8").strip()
            PID_FILE.unlink(missing_ok=True)
            if pid_str.isdigit():
                pid = int(pid_str)
                # Never kill the warm daemon itself — only standalone worker processes
                if pid != os.getpid() and pid != daemon_pid:
                    res = subprocess.run(
                        ["taskkill", "/PID", str(pid), "/T", "/F"],
                        stdin=subprocess.DEVNULL,
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                        creationflags=CREATE_NO_WINDOW,
                        timeout=3,
                    )
                    stopped = stopped or (res.returncode == 0)
        except Exception as e:
            log(f"stop_playback error: {e}")

    write_status({"playing": False, "stoppedAt": time.time()})
    return stopped


def spawn_detached_worker(
    text: str,
    engine_override: Optional[str] = None,
    voice_override: Optional[str] = None,
    speed_override: Optional[float] = None,
    pitch_override: Optional[int] = None,
    conv_id: str = "",
    step_index: int = -1,
    reply_key: str = "",
    raw: bool = False,
    manual: bool = True,
) -> Optional[Path]:
    """Dispatch to warm daemon instantly if alive; otherwise spawn detached worker."""
    ensure_state_dir()

    # Fast path: warm persistent daemon (0ms Python cold-start!)
    daemon_res = call_daemon(
        "/speak",
        {
            "text": text,
            "engine": engine_override,
            "voice": voice_override,
            "speed": speed_override,
            "pitch": pitch_override,
            "convId": conv_id,
            "stepIndex": step_index,
            "replyKey": reply_key,
            "raw": raw,
            "manual": manual,
        },
        timeout=2.0,
    )
    if daemon_res and daemon_res.get("ok"):
        return None

    # Fallback: standalone detached worker process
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
    if reply_key:
        cmd.extend(["--reply-key", reply_key])

    popen_kwargs: dict[str, Any] = {
        "stdin": subprocess.DEVNULL,
        "stdout": subprocess.DEVNULL,
        "stderr": subprocess.DEVNULL,
        "close_fds": True,
        "cwd": str(PLUGIN_ROOT),
        "creationflags": CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP,
    }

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

    entries: list[tuple[float, int, int, Path, Path]] = []
    for child in brain.iterdir():
        if not child.is_dir():
            continue
        tf = _find_transcript_file(child)
        if tf:
            try:
                st = tf.stat()
                entries.append((st.st_mtime, st.st_mtime_ns, st.st_size, child, tf))
            except Exception:
                pass

    entries.sort(key=lambda x: x[0], reverse=True)
    result: list[dict[str, Any]] = []

    for mtime, mtime_ns, size, conv_dir, tf in entries[:limit]:
        cache_key = str(tf)
        cached = _CONV_META_CACHE.get(cache_key)
        if cached and cached[0] == mtime_ns and cached[1] == size:
            title, reply_count = cached[2], cached[3]
        else:
            title = conv_dir.name[:8]
            reply_count = 0
            try:
                with open(tf, "r", encoding="utf-8", errors="ignore") as f:
                    for line in f:
                        if '"USER_INPUT"' not in line and '"PLANNER_RESPONSE"' not in line:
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
            _CONV_META_CACHE[cache_key] = (mtime_ns, size, title, reply_count)

        result.append({
            "id": conv_dir.name,
            "title": title,
            "replyCount": reply_count,
            "updatedAt": datetime.datetime.fromtimestamp(mtime).strftime("%m-%d %H:%M"),
        })

    return result


def get_conversation_replies(conv_id: str = "", limit: int = 40) -> dict[str, Any]:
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

    try:
        st = tf.stat()
        mtime_ns, size = st.st_mtime_ns, st.st_size
    except Exception:
        mtime_ns, size = 0, 0

    cache_key = str(tf)
    cached = _CONV_REPLIES_CACHE.get(cache_key)
    if cached and cached[0] == mtime_ns and cached[1] == size:
        title, all_replies = cached[2], cached[3]
        return {"conversationId": conv_id, "title": title, "replies": all_replies[:limit]}

    title = conv_id[:8]
    raw_replies: list[tuple[int, int, str, str, str]] = []
    last_user_prompt = ""

    try:
        with open(tf, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                if '"USER_INPUT"' not in line and '"PLANNER_RESPONSE"' not in line:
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
                        turn = len(raw_replies) + 1
                        step_idx = int(rec.get("step_index", turn - 1))
                        created = str(rec.get("created_at") or "")
                        raw_replies.append((turn, step_idx, created, last_user_prompt, c))
    except Exception as e:
        log(f"get_conversation_replies error: {e}")

    raw_replies.reverse()
    replies: list[dict[str, Any]] = []
    for turn, step_idx, created, prompt_txt, c in raw_replies[: max(limit, 40)]:
        cleaned = clean_markdown_for_speech(c, skip_code_blocks=True, max_chars=0)
        time_label = ""
        if created:
            try:
                dt = datetime.datetime.fromisoformat(created.replace("Z", "+00:00")).astimezone()
                time_label = dt.strftime("%H:%M:%S")
            except Exception:
                time_label = created[11:19]
        replies.append({
            "turn": turn,
            "stepIndex": step_idx,
            "time": time_label,
            "prompt": prompt_txt,
            "charCount": len(cleaned),
            "preview": (cleaned[:160] + "…") if len(cleaned) > 160 else cleaned,
            "rawContent": c,
        })

    if limit <= 40:
        _CONV_REPLIES_CACHE[cache_key] = (mtime_ns, size, title, replies)
    return {"conversationId": conv_id, "title": title, "replies": replies[:limit]}


def get_reply_text(conv_id: str, step_index: int) -> str:
    data = get_conversation_replies(conv_id, limit=200)
    for r in data.get("replies", []):
        if r.get("stepIndex") == step_index:
            return str(r.get("rawContent") or "")
    return ""


# ---------------------------------------------------------------------------
# Markdown -> Natural Speech Cleaning & Progressive Fast-Start Chunking
# ---------------------------------------------------------------------------

_RE_UUID = re.compile(
    r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b"
)
_RE_HEX_HASH = re.compile(
    r"(?<![A-Za-z0-9_/-])(?=[0-9a-f]*[a-f])(?=[0-9a-f]*[0-9])[0-9a-f]{7,40}(?![A-Za-z0-9_])"
)
_RE_INLINE_HASH = re.compile(
    r"^(?=[0-9a-fA-F]*[a-fA-F])(?=[0-9a-fA-F]*[0-9])[0-9a-fA-F]{6,40}$"
)
_RE_HEX_COLOR_OR_LIT = re.compile(r"^(?:0x[0-9a-fA-F]+|#[0-9a-fA-F]{3,8})$")
_RE_CLI_CMD = re.compile(
    r"^(?:python3?|py|node|npm|npx|pnpm|yarn|git|curl(?:\.exe)?|powershell|pwsh|pip3?|cd|tar|pytest|go|cargo|docker|kubectl)\s+",
    re.IGNORECASE,
)


def _shorten_path_match(m: re.Match[str]) -> str:
    path_str = m.group(0)
    parts = re.split(r"[\\/]", path_str.rstrip("\\/"))
    return parts[-1] if parts and parts[-1] else path_str


def _clean_inline_code(code: str, skip_inline_tech: bool, skip_urls_and_paths: bool) -> str:
    inner = code.strip()
    if not inner:
        return ""
    if not skip_inline_tech:
        if skip_urls_and_paths and ("/" in inner or "\\" in inner):
            parts = re.split(r"[\\/]", inner.rstrip("\\/"))
            return parts[-1] if parts and parts[-1] else inner
        return inner

    # Always drop hashes, UUIDs, hex colors/literals
    if _RE_UUID.fullmatch(inner) or _RE_INLINE_HASH.fullmatch(inner) or _RE_HEX_COLOR_OR_LIT.fullmatch(inner):
        return ""

    # Drop CSS custom properties, selectors, CLI flags, shell commands
    if inner.startswith(("--", "-", ".")) and not re.match(r"^-\d+(?:\.\d+)?(?:\s*Hz|%|x)?$", inner, re.IGNORECASE):
        return ""
    if _RE_CLI_CMD.match(inner):
        return ""

    # Drop code expressions, function calls, declarations, templates
    if any(ch in inner for ch in "{}[]=<>;$%*~\\|") or "()" in inner or "=>" in inner or "->" in inner or "::" in inner:
        return ""
    if re.search(r"\w+\([^)]*\)$", inner):
        return ""

    has_cjk = bool(re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", inner))

    # Drop non-CJK key: value / CSS property snippets (e.g., border-radius: 9999px, maxChars: 0)
    if ":" in inner and not has_cjk:
        return ""

    # Shorten slash paths; drop deep or underscore-heavy paths
    if "/" in inner:
        if not skip_urls_and_paths:
            return inner
        base = inner.rstrip("/").rsplit("/", 1)[-1]
        if not base or "_" in base or len(base) > 20:
            return ""
        return base

    # Keep clean semantic version numbers like v2.2.0 or 3.14.9
    if re.fullmatch(r"v?\d+(?:\.\d+){1,3}", inner, re.IGNORECASE):
        return inner

    # Drop snake_case / SCREAMING_SNAKE identifiers, deep member chains, and multi-hyphen technical tokens
    if "_" in inner or inner.count(".") >= 2 or inner.count("-") >= 2:
        return ""

    # Drop long non-CJK technical tokens
    if not has_cjk and len(inner) > 22:
        return ""

    return inner


def _strip_parentheticals(s: str) -> str:
    # Strip balanced (...) and （...） up to 160 chars (two passes handle simple nesting)
    for _ in range(2):
        prev = s
        s = re.sub(r"（[^（）\n]{0,160}）", "", s)
        s = re.sub(r"\([^()\n]{0,160}\)", "", s)
        if s == prev:
            break
    return s


def _cleanup_orphaned_punctuation(s: str) -> str:
    for _ in range(3):
        prev = s
        s = re.sub(r"\(\s*[,，、/·\-—:：;；\s]*\)", "", s)
        s = re.sub(r"（\s*[,，、/·\-—:：;；\s]*）", "", s)
        s = re.sub(r"\[\s*\]|【\s*】|「\s*」|“\s*”", "", s)
        s = re.sub(r"([（(])\s*[,，、/·:：;；]+\s*", r"\1", s)
        s = re.sub(r"\s*[,，、/·:：;；]+\s*([）)])", r"\1", s)
        s = re.sub(r"(?:^|\s)/(?:\s*/)+\s*", " ", s)
        s = re.sub(r"(?:^|(?<=\s))/(?=\s|$|[，。！？；,.;!?）)])", "", s)
        s = re.sub(r"([，、,;；])\s*([，、,。！？；.!?;])", r"\2", s)
        s = re.sub(r"([:：])\s*[—\-]+\s*", r"\1 ", s)
        s = re.sub(r"([:：])\s*([。！？.!?])", r"\2", s)
        s = re.sub(r"\s+([，。！？；：、）)】」])", r"\1", s)
        s = re.sub(r"([（(【「])\s+", r"\1", s)
        if s == prev:
            break
    return s


def clean_with_config(text: str, cfg: dict[str, Any]) -> str:
    return clean_markdown_for_speech(
        text,
        skip_code_blocks=bool(cfg.get("skipCodeBlocks", True)),
        max_chars=int(cfg.get("maxChars", 0)),
        skip_inline_tech=bool(cfg.get("skipInlineTech", True)),
        skip_urls_and_paths=bool(cfg.get("skipUrlsAndPaths", True)),
        skip_parentheticals=bool(cfg.get("skipParentheticals", False)),
        skip_tables=bool(cfg.get("skipTables", False)),
    )


def clean_markdown_for_speech(
    text: str,
    skip_code_blocks: bool = True,
    max_chars: int = 0,
    skip_inline_tech: Optional[bool] = None,
    skip_urls_and_paths: bool = True,
    skip_parentheticals: bool = False,
    skip_tables: bool = False,
) -> str:
    if not text:
        return ""

    if skip_inline_tech is None:
        skip_inline_tech = skip_code_blocks

    is_zh = bool(re.search(r"[\u4e00-\u9fff]", text))
    code_one = "（此处省略一段代码）" if is_zh else "(code block omitted)"
    code_many = "（此处省略多段代码）" if is_zh else "(code blocks omitted)"
    trunc_note = " 后续内容较长，已自动省略。" if is_zh else " Remaining content omitted."
    sentinel_one = "\ue000RACODEONE\ue001"
    sentinel_many = "\ue000RACODEMANY\ue001"

    s = text.replace("\r\n", "\n").replace("\r", "\n")
    s = re.sub(
        r"^\s*(?:助手回复|模型回复|Assistant(?:\s+response|\s+reply)?|Model(?:\s+response)?)(?:\s*[:：]\s*|\s+|$)",
        "",
        s,
        flags=re.IGNORECASE,
    )
    s = re.sub(r"<plugin-card[^>]*>.*?</plugin-card>", "", s, flags=re.DOTALL | re.IGNORECASE)
    s = re.sub(r"</?(?:br|hr|div|span|p|details|summary|sup|sub|img|a|kbd)[^>]*>", " ", s, flags=re.IGNORECASE)

    if skip_code_blocks:
        def _code_repl(match: re.Match[str]) -> str:
            block = match.group(0)
            if block.count("\n") >= 2:
                return f"\n{sentinel_one}\n"
            inner = re.sub(r"^```[^\n]*\n?|\n?```$", "", block).strip()
            cleaned_inner = _clean_inline_code(inner, skip_inline_tech, skip_urls_and_paths)
            return f" {cleaned_inner} " if cleaned_inner else f"\n{sentinel_one}\n"
        s = re.sub(r"```[\s\S]*?```", _code_repl, s)
    else:
        s = re.sub(r"```[^\n]*\n?", "", s).replace("```", "")

    # Strip Markdown badge links [![alt](img)](url), images, and links
    s = re.sub(r"\[!\[[^\]]*\]\([^)]+\)\]\([^)]+\)", "", s)
    s = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", s)
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)

    if skip_urls_and_paths:
        s = re.sub(r"\(\s*(?:https?|file|customization|sidecar)://[^\s)]+\s*\)", "", s)
        s = re.sub(r"(?:https?|file|customization|sidecar)://\S+", "", s)
        s = re.sub(r"[A-Za-z]:\\(?:[^\\\s`\"'<>|()]+\\)+[^\\\s`\"'<>|()]*", _shorten_path_match, s)

    s = re.sub(r"`([^`]+)`", lambda m: _clean_inline_code(m.group(1), skip_inline_tech, skip_urls_and_paths), s)

    if skip_inline_tech:
        s = _RE_UUID.sub("", s)
        s = _RE_HEX_HASH.sub("", s)
        s = re.sub(r"(?<!\w)#[0-9a-fA-F]{3,8}\b", "", s)
        s = re.sub(r"\b0x[0-9a-fA-F]{2,}\b", "", s)
        s = re.sub(r"(?<!\w)--[a-z][a-z0-9-]*(?:-\*)?", "", s)

    if skip_urls_and_paths:
        s = re.sub(r"(?<![:\w])(?:[A-Za-z0-9_.-]+/){2,}[A-Za-z0-9_.-]+", _shorten_path_match, s)

    s = re.sub(r"^\s*[-*_]{3,}\s*$", "", s, flags=re.MULTILINE)
    s = re.sub(r"^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$", "", s, flags=re.MULTILINE)
    if skip_tables:
        s = re.sub(r"^\s*\|.+\|\s*$", "", s, flags=re.MULTILINE)
    else:
        s = re.sub(
            r"^\s*\|(.+)\|\s*$",
            lambda m: ("，" if is_zh else ", ").join(c.strip() for c in m.group(1).split("|") if c.strip()),
            s,
            flags=re.MULTILINE,
        )

    s = re.sub(r"^\s{0,3}#{1,6}\s+(.+?)\s*#*$", r"\1", s, flags=re.MULTILINE)
    s = re.sub(r"^\s*>\s*(?:\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\])?\s*", "", s, flags=re.MULTILINE)
    s = re.sub(r"^\s*[-*+]\s+", "", s, flags=re.MULTILINE)
    s = re.sub(r"^\s*\d+\.\s+", "", s, flags=re.MULTILINE)
    s = re.sub(r"\*\*(.+?)\*\*", r"\1", s)
    s = re.sub(r"__(.+?)__", r"\1", s)
    s = re.sub(r"~~(.+?)~~", r"\1", s)
    s = re.sub(r"(?<!\w)\*([^*\n]+)\*(?!\w)", r"\1", s)

    if skip_parentheticals:
        s = _strip_parentheticals(s)

    s = re.sub(rf"(?:{sentinel_one}\s*){{2,}}", f"{sentinel_many}\n", s)
    s = _cleanup_orphaned_punctuation(s)
    s = s.replace(sentinel_many, code_many).replace(sentinel_one, code_one)

    lines = [ln.strip() for ln in s.split("\n")]
    cleaned_lines: list[str] = []
    for ln in lines:
        ln = re.sub(r"^[,，、/·:：—\-]+\s*", "", ln).strip()
        if not ln or re.fullmatch(r"[\W_]+", ln):
            continue
        if ln[-1] not in "。！？；.!?;：:）)】」\"'":
            if re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", ln):
                ln += "。"
            else:
                ln += "."
        cleaned_lines.append(ln)

    result = "\n".join(cleaned_lines)
    result = re.sub(r"[ \t]{2,}", " ", result)
    result = re.sub(r"。{2,}", "。", result)
    result = result.strip()

    if max_chars > 0 and len(result) > max_chars:
        cut = result[:max_chars]
        last_break = max(cut.rfind("。"), cut.rfind("！"), cut.rfind("？"), cut.rfind("\n"), cut.rfind(". "))
        if last_break > max_chars * 0.5:
            cut = cut[: last_break + 1]
        result = cut.rstrip() + trunc_note

    return result


def detect_chunk_lang(text: str, configured_lang: str = "auto") -> str:
    if configured_lang and configured_lang.lower() != "auto":
        return configured_lang
    if re.search(r"[\u3040-\u30ff]", text):
        return "ja"
    if re.search(r"[\u4e00-\u9fff]", text):
        return "zh-CN"
    return "en"


def split_into_chunks(text: str, max_len: int, first_max_len: int = 0) -> list[str]:
    """Split text along sentence/clause boundaries. Optional tiny first_max_len for ultra-fast start."""
    if not text:
        return []

    parts = re.split(r"(?<=[。！？；\n!?])|(?<=\.)\s+", text)
    sentences = [p.strip() for p in parts if p and p.strip()]

    # Carve out a short opening clause for Chunk 0 so audio starts asap while rest prefetches!
    if first_max_len > 0 and sentences and len(sentences[0]) > first_max_len:
        first_sub = [p.strip() for p in re.split(r"(?<=[，、,;：:])|(?<=,)\s+", sentences[0]) if p and p.strip()]
        if len(first_sub) > 1:
            sentences = first_sub + sentences[1:]

    chunks: list[str] = []
    buf = ""

    def current_limit() -> int:
        return first_max_len if (first_max_len > 0 and len(chunks) == 0) else max_len

    def flush_buf() -> None:
        nonlocal buf
        if buf.strip():
            chunks.append(buf.strip())
        buf = ""

    for sent in sentences:
        lim = current_limit()
        if len(sent) > lim:
            flush_buf()
            sub_parts = re.split(r"(?<=[，、,;：:])|(?<=,)\s+", sent)
            sub_buf = ""
            for sp in sub_parts:
                sp = sp.strip()
                if not sp:
                    continue
                lim = current_limit()
                if len(sp) > lim:
                    if sub_buf:
                        chunks.append(sub_buf.strip())
                        sub_buf = ""
                    for i in range(0, len(sp), lim):
                        piece = sp[i : i + lim].strip()
                        if piece:
                            chunks.append(piece)
                elif len(sub_buf) + len(sp) + 1 <= lim:
                    sub_buf = f"{sub_buf} {sp}".strip() if sub_buf else sp
                else:
                    if sub_buf:
                        chunks.append(sub_buf.strip())
                    sub_buf = sp
            if sub_buf:
                chunks.append(sub_buf.strip())
        elif len(buf) + len(sent) + 1 <= lim:
            buf = f"{buf} {sent}".strip() if buf else sent
        else:
            flush_buf()
            buf = sent

    flush_buf()
    return chunks


# ---------------------------------------------------------------------------
# 6 TTS Synthesizers
# ---------------------------------------------------------------------------

def get_kokoro_engine(model_dir: Path) -> Any:
    """Load and cache Kokoro OfflineTts instance in memory (prefer FP32 over INT8 to avoid static)."""
    global _KOKORO_INSTANCE, _KOKORO_DIR_LOADED
    dir_str = str(model_dir.resolve())
    with _KOKORO_LOCK:
        if _KOKORO_INSTANCE is not None and _KOKORO_DIR_LOADED == dir_str:
            return _KOKORO_INSTANCE

        import sherpa_onnx

        # Prefer FP32 model.onnx (clean audio) when present; fall back to INT8
        model_file = model_dir / "model.onnx"
        precision = "FP32"
        if not model_file.exists():
            model_file = model_dir / "model.int8.onnx"
            precision = "INT8"
        lexicons = []
        for lx in ("lexicon-us-en.txt", "lexicon-zh.txt"):
            if (model_dir / lx).exists():
                lexicons.append(str(model_dir / lx))
        fsts = []
        for fst in ("phone-zh.fst", "date-zh.fst", "number-zh.fst"):
            if (model_dir / fst).exists():
                fsts.append(str(model_dir / fst))

        threads = min(8, max(4, (os.cpu_count() or 4) // 2))
        cfg = sherpa_onnx.OfflineTtsConfig(
            model=sherpa_onnx.OfflineTtsModelConfig(
                kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
                    model=str(model_file),
                    voices=str(model_dir / "voices.bin"),
                    tokens=str(model_dir / "tokens.txt"),
                    data_dir=str(model_dir / "espeak-ng-data"),
                    dict_dir=str(model_dir / "dict") if (model_dir / "dict").exists() else "",
                    lexicon=",".join(lexicons),
                ),
                num_threads=threads,
                debug=False,
                provider="cpu",
            ),
            rule_fsts=",".join(fsts),
            max_num_sentences=1,
        )
        t0 = time.perf_counter()
        tts = sherpa_onnx.OfflineTts(cfg)
        log(f"Loaded Kokoro {precision} ({threads} threads) in {time.perf_counter() - t0:.2f}s")
        _KOKORO_INSTANCE = tts
        _KOKORO_DIR_LOADED = dir_str
        return tts


def synthesize_kokoro(
    text: str,
    model_dir: Path,
    voice_sid: str,
    speed: float,
    pitch: int,
    out_dir: Path,
) -> Path:
    import sherpa_onnx

    tts = get_kokoro_engine(model_dir)
    try:
        sid = max(0, min(tts.num_speakers - 1, int(voice_sid)))
    except Exception:
        sid = 45

    # Serialize native ONNX generation calls; OfflineTts is not safe for concurrent generate()
    with _KOKORO_LOCK:
        audio = tts.generate(text, sid=sid, speed=max(0.5, min(2.0, float(speed))))
    if not audio.samples:
        raise RuntimeError("Kokoro generated empty audio")

    out_wav = out_dir / f"kokoro_{uuid.uuid4().hex[:8]}.wav"
    sherpa_onnx.write_wave(str(out_wav), audio.samples, int(audio.sample_rate))
    return out_wav


_ONECORE_WORKER_SCRIPT = r"""
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType=WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
$asTaskStream = $asTaskGeneric.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$asTaskUint = $asTaskGeneric.MakeGenericMethod([uint32])

$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$allVoices = @([Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices)
[Console]::Out.WriteLine('READY')
[Console]::Out.Flush()

while ($null -ne ($line = [Console]::In.ReadLine())) {
  if (-not $line) { continue }
  try {
    $req = $line | ConvertFrom-Json
    $target = [string]$req.voice
    if ($target) {
      $v = $allVoices | Where-Object {
        $_.DisplayName -eq $target -or $_.DisplayName.IndexOf($target, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
      } | Select-Object -First 1
      if ($v) { $synth.Voice = $v }
    }
    $synth.Options.SpeakingRate = [double]$req.rate
    $synth.Options.AudioPitch = [double]$req.pitch
    $text = Get-Content -LiteralPath ([string]$req.textFile) -Raw -Encoding UTF8
    $stream = $asTaskStream.Invoke($null, @($synth.SynthesizeTextToStreamAsync($text))).Result
    $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
    $null = $asTaskUint.Invoke($null, @($reader.LoadAsync([uint32]$stream.Size))).Result
    $bytes = New-Object byte[] $stream.Size
    $reader.ReadBytes($bytes)
    [System.IO.File]::WriteAllBytes([string]$req.outWav, $bytes)
    $reader.Dispose()
    $stream.Dispose()
    [Console]::Out.WriteLine('OK')
  } catch {
    $msg = ($_.Exception.Message -replace '[\r\n]+', ' ')
    [Console]::Out.WriteLine("ERR:$msg")
  }
  [Console]::Out.Flush()
}
$synth.Dispose()
"""


class _OneCoreWorker:
    """Persistent WinRT SpeechSynthesizer worker: eliminates per-chunk PowerShell cold start."""

    def __init__(self) -> None:
        self._proc: Optional[subprocess.Popen[str]] = None
        self._script_path: Optional[Path] = None

    def _ensure_started(self) -> subprocess.Popen[str]:
        if self._proc is not None and self._proc.poll() is None:
            return self._proc
        self.close()
        ensure_state_dir()
        script_path = STATE_DIR / f"onecore_worker_{os.getpid()}.ps1"
        _atomic_write_text(script_path, _ONECORE_WORKER_SCRIPT)
        self._script_path = script_path
        proc = subprocess.Popen(
            [
                "powershell",
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-WindowStyle",
                "Hidden",
                "-File",
                str(script_path),
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=CREATE_NO_WINDOW,
        )
        ready = proc.stdout.readline().strip() if proc.stdout else ""
        if ready != "READY":
            err = proc.stderr.read().strip() if proc.stderr else ""
            proc.kill()
            raise RuntimeError(f"OneCore worker failed to start: {err or ready}")
        self._proc = proc
        return proc

    def synthesize(self, voice: str, rate: float, pitch: float, text_file: Path, out_wav: Path) -> None:
        payload = json.dumps(
            {
                "voice": voice,
                "rate": round(rate, 2),
                "pitch": round(pitch, 2),
                "textFile": str(text_file),
                "outWav": str(out_wav),
            },
            ensure_ascii=True,
        )
        for attempt in range(2):
            proc = self._ensure_started()
            try:
                assert proc.stdin is not None and proc.stdout is not None
                proc.stdin.write(payload + "\n")
                proc.stdin.flush()
                reply = proc.stdout.readline().strip()
            except Exception as e:
                self.close()
                if attempt == 0:
                    continue
                raise RuntimeError(f"OneCore worker IO failed: {e}")
            if reply == "OK":
                return
            if not reply and attempt == 0:
                self.close()
                continue
            raise RuntimeError(f"OneCore synth failed: {reply or 'worker exited'}")

    def close(self) -> None:
        proc = self._proc
        self._proc = None
        if proc is not None:
            try:
                if proc.stdin:
                    proc.stdin.close()
                proc.wait(timeout=1.5)
            except Exception:
                try:
                    proc.kill()
                    proc.wait(timeout=1.0)
                except Exception:
                    pass
            for stream in (proc.stdout, proc.stderr):
                if stream:
                    try:
                        stream.close()
                    except Exception:
                        pass
        if self._script_path is not None:
            try:
                self._script_path.unlink(missing_ok=True)
            except Exception:
                pass
            self._script_path = None


def _shutdown_onecore_worker() -> None:
    global _ONECORE_WORKER
    if _ONECORE_WORKER is not None:
        _ONECORE_WORKER.close()
        _ONECORE_WORKER = None


atexit.register(_shutdown_onecore_worker)


def synthesize_onecore_wav(
    text: str,
    voice: str,
    speed: float,
    pitch: int,
    out_dir: Path,
) -> Path:
    """Synthesize via persistent Windows OneCore WinRT worker with native SpeakingRate & AudioPitch."""
    if os.name != "nt":
        raise RuntimeError("Windows OneCore is Windows-only")

    global _ONECORE_WORKER
    out_wav = out_dir / f"onecore_{uuid.uuid4().hex[:8]}.wav"
    txt_file = out_dir / f"onecore_{uuid.uuid4().hex[:8]}.txt"
    txt_file.write_text(text, encoding="utf-8")

    # OneCore AudioPitch range: 0.0 to 2.0 (1.0 = normal)
    oc_pitch = max(0.5, min(1.8, 1.0 + (pitch / 100.0)))
    oc_rate = max(0.5, min(2.0, float(speed)))

    try:
        with _ONECORE_LOCK:
            if _ONECORE_WORKER is None:
                _ONECORE_WORKER = _OneCoreWorker()
            _ONECORE_WORKER.synthesize(
                voice=voice or "Microsoft Yaoyao",
                rate=oc_rate,
                pitch=oc_pitch,
                text_file=txt_file,
                out_wav=out_wav,
            )
        if not out_wav.exists() or out_wav.stat().st_size < 128:
            raise RuntimeError("OneCore synth produced empty audio")
        return out_wav
    finally:
        txt_file.unlink(missing_ok=True)


def synthesize_edge_tts(
    text: str,
    voice: str,
    speed: float,
    pitch: int,
    out_dir: Path,
) -> Path:
    import edge_tts

    rate_pct = max(-50, min(100, int(round((speed - 1.0) * 100))))
    pitch_hz = max(-50, min(50, int(round(pitch))))

    last_err: Optional[Exception] = None
    for attempt in range(2):
        out_path = out_dir / f"edge_{uuid.uuid4().hex[:8]}.mp3"

        async def _run() -> None:
            comm = edge_tts.Communicate(
                text=text,
                voice=voice or "zh-CN-XiaoxiaoNeural",
                rate=f"{rate_pct:+d}%",
                pitch=f"{pitch_hz:+d}Hz",
            )
            await comm.save(str(out_path))

        try:
            asyncio.run(_run())
            if out_path.exists() and out_path.stat().st_size >= 128:
                return out_path
            raise RuntimeError("Edge TTS returned empty audio")
        except Exception as e:
            out_path.unlink(missing_ok=True)
            last_err = e
            if attempt == 0:
                log(f"Edge TTS transient error (retrying once): {e}")
                time.sleep(0.4)
            else:
                raise
    raise last_err or RuntimeError("Edge TTS failed")


def synthesize_gemini(
    text: str,
    api_key: str,
    models: list[str],
    voice: str,
    style_prompt: str,
    timeout: int,
    out_dir: Path,
) -> Path:
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY not configured")

    prefix = style_prompt.strip() if style_prompt else "Read the following text aloud naturally and verbatim without answering or adding commentary:"
    prompt_text = f"{prefix}\n{text}"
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
            headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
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
    params = urllib.parse.urlencode({"ie": "UTF-8", "client": "tw-ob", "tl": lang, "q": text})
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
        raise RuntimeError(f"Google TTS returned small payload ({len(audio_bytes)} bytes)")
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
    if os.name != "nt":
        raise RuntimeError("Windows SAPI is Windows-only")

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
    ps_script = """
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$v = $env:RA_VOICE
if ($v) { try { $s.SelectVoice($v) } catch {} }
$s.SetOutputToWaveFile($env:RA_OUT_WAV)
try {
  $xml = Get-Content -LiteralPath $env:RA_SSML_FILE -Raw -Encoding UTF8
  $s.SpeakSsml($xml)
} catch {
  $s.Rate = [int]$env:RA_RATE
  $t = Get-Content -LiteralPath $env:RA_TEXT_FILE -Raw -Encoding UTF8
  $s.Speak($t)
}
$s.SetOutputToNull()
$s.Dispose()
"""
    env = {
        **os.environ,
        "RA_VOICE": voice or "",
        "RA_OUT_WAV": str(out_wav),
        "RA_SSML_FILE": str(ssml_file),
        "RA_TEXT_FILE": str(txt_file),
        "RA_RATE": str(rate_int),
    }
    try:
        res = subprocess.run(
            ["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-Command", ps_script],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            env=env,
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


def play_audio_file(audio_path: Path, speed: float, my_token: str, stop_check=None) -> bool:
    if my_token and read_token() != my_token:
        return False
    if stop_check and stop_check():
        return False

    alias = f"agytts_{uuid.uuid4().hex[:6]}"
    err, msg = _mci_send(f'open "{audio_path}" type mpegvideo alias {alias}')
    if err != 0:
        raise RuntimeError(f"MCI open failed ({err}): {msg}")

    try:
        if abs(speed - 1.0) > 0.02:
            mci_speed = max(500, min(2000, int(round(speed * 1000))))
            sp_err, sp_msg = _mci_send(f"set {alias} speed {mci_speed}")
            if sp_err != 0:
                log(f"MCI set speed {mci_speed} unsupported for {audio_path.suffix}: {sp_msg}")

        err, msg = _mci_send(f"play {alias}")
        if err != 0:
            raise RuntimeError(f"MCI play failed ({err}): {msg}")

        while True:
            if (my_token and read_token() != my_token) or (stop_check and stop_check()):
                _mci_send(f"stop {alias}")
                return False
            err, mode = _mci_send(f"status {alias} mode")
            if err != 0 or mode.lower() != "playing":
                break
            time.sleep(0.05)
        return True
    finally:
        _mci_send(f"close {alias}")


# ---------------------------------------------------------------------------
# Orchestrated Fast-Start Pipelined Playback
# ---------------------------------------------------------------------------

def _play_chunks_pipelined(
    chunks: list[str],
    synth_fn: Callable[[str], Path],
    play_speed: float,
    max_workers: int,
    prefetch: int,
    token_for_player: str,
    stop_check: Optional[Callable[[], bool]],
    cancelled: Callable[[], bool],
) -> bool:
    """Synthesize chunks with bounded lookahead and cancel immediately on stop."""
    if not chunks:
        return True

    pool = ThreadPoolExecutor(max_workers=max(1, max_workers))
    window = max(1, prefetch)
    queue: deque = deque()
    next_idx = 0
    completed_all = False

    def submit_next() -> None:
        nonlocal next_idx
        while next_idx < len(chunks) and len(queue) < window and not cancelled():
            queue.append(pool.submit(synth_fn, chunks[next_idx]))
            next_idx += 1

    try:
        submit_next()
        while queue:
            if cancelled():
                return False

            fut = queue.popleft()
            while not fut.done():
                if cancelled():
                    fut.cancel()
                    return False
                time.sleep(0.04)

            audio_path = fut.result()
            # Prefetch the next chunk while current chunk plays
            submit_next()

            try:
                completed = play_audio_file(audio_path, play_speed, token_for_player, stop_check)
            finally:
                audio_path.unlink(missing_ok=True)
            if not completed:
                return False
        completed_all = True
        return True
    finally:
        for f in queue:
            f.cancel()
            if f.done() and not f.cancelled():
                try:
                    p = f.result()
                    if isinstance(p, Path):
                        p.unlink(missing_ok=True)
                except Exception:
                    pass
        pool.shutdown(wait=completed_all, cancel_futures=True)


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
    reply_key: str = "",
    stop_check=None,
    token_override: Optional[str] = None,
) -> dict[str, Any]:
    cfg = dict(cfg or load_config())
    if engine_override:
        cfg["engine"] = engine_override
    if speed_override is not None:
        cfg["speed"] = float(speed_override)
    if pitch_override is not None:
        cfg["pitch"] = int(pitch_override)

    text = clean_with_config(raw_text, cfg) if clean_markdown else raw_text.strip()

    min_chars = int(cfg.get("minChars", 2))
    if len(text) < min_chars:
        return {"ok": True, "skipped": True, "reason": "text_too_short"}

    ensure_state_dir()
    my_token = token_override or uuid.uuid4().hex
    enforce_token = bool(register_pid or token_override)
    if register_pid:
        _atomic_write_text(TOKEN_FILE, my_token)
        _atomic_write_text(PID_FILE, str(os.getpid()))

    def cancelled() -> bool:
        if stop_check and stop_check():
            return True
        if enforce_token and read_token() != my_token:
            return True
        return False

    engine = get_effective_engine(cfg)
    fallback = bool(cfg.get("fallbackOnError", True))
    speed = max(0.5, min(2.0, float(cfg.get("speed", 1.0))))
    pitch = max(-50, min(50, int(cfg.get("pitch", 0))))
    timeout = int(cfg.get("requestTimeoutSeconds", 25))
    google_lang = str(cfg.get("googleLang") or "auto")

    tmp_dir = Path(tempfile.mkdtemp(prefix="agy_tts_"))
    used_engine = engine
    preview = (text[:80] + "…") if len(text) > 80 else text
    token_for_player = my_token if enforce_token else ""

    def set_playing(eng: str, voice_label: str) -> bool:
        with _STATUS_LOCK:
            if cancelled():
                return False
            ensure_state_dir()
            _atomic_write_text(
                STATUS_FILE,
                json.dumps(
                    {
                        "playing": True,
                        "pid": os.getpid(),
                        "engine": eng,
                        "voice": voice_label,
                        "convId": conv_id,
                        "stepIndex": step_index,
                        "replyKey": reply_key,
                        "preview": preview,
                        "startedAt": time.time(),
                    },
                    ensure_ascii=False,
                ),
            )
            return True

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
            except Exception:
                pass
        with _STATUS_LOCK:
            if not cancelled():
                try:
                    ensure_state_dir()
                    _atomic_write_text(
                        STATUS_FILE,
                        json.dumps({"playing": False, "finishedAt": time.time()}, ensure_ascii=False),
                    )
                except Exception:
                    pass

    try:
        all_engines = ["edge", "onecore", "kokoro", "google", "sapi"]
        if fallback:
            attempt_order = [engine] + [e for e in all_engines if e != engine]
        else:
            attempt_order = [engine]

        last_error: Optional[Exception] = None

        for current_eng in attempt_order:
            if cancelled():
                return {"ok": True, "interrupted": True, "engine": current_eng}

            used_engine = current_eng
            try:
                if current_eng == "edge":
                    if not has_edge_tts():
                        raise RuntimeError("edge-tts package not installed")
                    voice = voice_override or str(cfg.get("edgeVoice") or "zh-CN-XiaoxiaoNeural")
                    chunks = split_into_chunks(text, max_len=280, first_max_len=40)
                    voice_label = voice
                    synth_fn = lambda ch, v=voice: synthesize_edge_tts(ch, v, speed, pitch, tmp_dir)
                    play_speed, workers, prefetch = 1.0, 2, 2
                elif current_eng == "onecore":
                    voice = voice_override or str(cfg.get("onecoreVoice") or "Microsoft Yaoyao")
                    chunks = split_into_chunks(text, max_len=320, first_max_len=70)
                    voice_label = voice
                    synth_fn = lambda ch, v=voice: synthesize_onecore_wav(ch, v, speed, pitch, tmp_dir)
                    play_speed, workers, prefetch = 1.0, 1, 2
                elif current_eng == "kokoro":
                    model_dir = resolve_kokoro_dir(cfg)
                    if not has_sherpa_onnx() or model_dir is None:
                        raise RuntimeError("Kokoro local model or sherpa-onnx not available")
                    voice = voice_override or str(cfg.get("kokoroVoice") or "45")
                    chunks = split_into_chunks(text, max_len=120, first_max_len=64)
                    voice_label = f"sid:{voice}"
                    synth_fn = lambda ch, md=model_dir, v=voice: synthesize_kokoro(ch, md, v, speed, pitch, tmp_dir)
                    play_speed, workers, prefetch = 1.0, 1, 2
                elif current_eng == "gemini":
                    api_key = get_gemini_api_key(cfg)
                    if not api_key:
                        raise RuntimeError("GEMINI_API_KEY not set")
                    models = list(cfg.get("geminiModels") or DEFAULT_CONFIG["geminiModels"])
                    voice = voice_override or str(cfg.get("geminiVoice") or "Kore")
                    style_prompt = str(cfg.get("geminiStylePrompt") or "")
                    chunks = split_into_chunks(text, max_len=500, first_max_len=100)
                    voice_label = voice
                    synth_fn = lambda ch, k=api_key, ms=models, v=voice, sp=style_prompt: synthesize_gemini(
                        ch, k, ms, v, sp, timeout, tmp_dir
                    )
                    play_speed, workers, prefetch = speed, 2, 2
                elif current_eng == "google":
                    voice = google_lang
                    chunks = split_into_chunks(text, max_len=150, first_max_len=45)
                    voice_label = google_lang
                    synth_fn = lambda ch, gl=google_lang: synthesize_google_tts(
                        ch, detect_chunk_lang(ch, gl), timeout, tmp_dir
                    )
                    play_speed, workers, prefetch = speed, 2, 2
                elif current_eng == "sapi":
                    voice = voice_override or str(cfg.get("sapiVoice") or "")
                    chunks = split_into_chunks(text, max_len=360, first_max_len=80)
                    voice_label = voice or "Windows Default"
                    synth_fn = lambda ch, v=voice: synthesize_sapi_wav(ch, v, speed, pitch, tmp_dir)
                    play_speed, workers, prefetch = 1.0, 1, 1
                else:
                    raise RuntimeError(f"Unknown engine: {current_eng}")

                if not set_playing(current_eng, voice_label):
                    return {"ok": True, "interrupted": True, "engine": current_eng}
                log(f"Speaking via {current_eng} ({voice_label}, speed={speed}, pitch={pitch}Hz, {len(chunks)} chunks)")

                completed = _play_chunks_pipelined(
                    chunks=chunks,
                    synth_fn=synth_fn,
                    play_speed=play_speed,
                    max_workers=workers,
                    prefetch=prefetch,
                    token_for_player=token_for_player,
                    stop_check=stop_check,
                    cancelled=cancelled,
                )
                if not completed:
                    return {"ok": True, "interrupted": True, "engine": current_eng}
                return {"ok": True, "engine": current_eng, "voice": voice_label, "chars": len(text)}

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
    parser.add_argument("--reply-key", type=str, default="")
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
        reply_key=args.reply_key,
    )
    if not args.worker:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8")
        print(json.dumps(res, ensure_ascii=False))
    return 0 if res.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(main())
