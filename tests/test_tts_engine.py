#!/usr/bin/env python3
"""Unit tests for Antigravity Read Aloud Studio core engine, hooks, security, and UI bridge."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = REPO_ROOT / "scripts"
sys.path.insert(0, str(SCRIPTS_DIR))

import hook_stop  # noqa: E402
import tts_engine  # noqa: E402


class EnginePriorityAndDefaultsTests(unittest.TestCase):
    def test_auto_never_bills_gemini_even_when_env_key_present(self) -> None:
        cfg = dict(tts_engine.DEFAULT_CONFIG)
        cfg["engine"] = "auto"
        cfg["geminiApiKey"] = "AIza-fake-key-for-test"
        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": "AIza-env-key"}, clear=False):
            with mock.patch.object(tts_engine, "has_edge_tts", return_value=True):
                self.assertEqual(tts_engine.get_effective_engine(cfg), "edge")
            with mock.patch.object(tts_engine, "has_edge_tts", return_value=False):
                self.assertNotEqual(tts_engine.get_effective_engine(cfg), "gemini")

    def test_explicit_gemini_engine_is_respected(self) -> None:
        cfg = dict(tts_engine.DEFAULT_CONFIG, engine="gemini")
        self.assertEqual(tts_engine.get_effective_engine(cfg), "gemini")

    def test_no_hardcoded_personal_paths_and_unlimited_default(self) -> None:
        self.assertEqual(tts_engine.DEFAULT_CONFIG["maxChars"], 0)
        self.assertEqual(tts_engine.DEFAULT_CONFIG["kokoroModelDir"], "")
        engine_src = (SCRIPTS_DIR / "tts_engine.py").read_text(encoding="utf-8")
        self.assertNotIn("D:\\antigravity-read-aloud", engine_src)
        for cand in tts_engine.DEFAULT_KOKORO_CANDIDATES:
            self.assertTrue(cand.startswith(str(tts_engine.PLUGIN_ROOT)))

    def test_resolve_kokoro_dir_prefers_fp32_over_stale_int8_config(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            int8_dir = Path(td) / "kokoro-int8-multi-lang-v1_1"
            fp32_dir = Path(td) / "kokoro-multi-lang-v1_1"
            int8_dir.mkdir()
            fp32_dir.mkdir()
            (int8_dir / "model.int8.onnx").write_bytes(b"int8")
            (fp32_dir / "model.onnx").write_bytes(b"fp32")

            cfg = dict(tts_engine.DEFAULT_CONFIG, kokoroModelDir=str(int8_dir))
            with mock.patch.object(tts_engine, "DEFAULT_KOKORO_CANDIDATES", [str(fp32_dir), str(int8_dir)]):
                self.assertEqual(tts_engine.resolve_kokoro_dir(cfg), fp32_dir)

            # When only INT8 exists, it still resolves as fallback
            (fp32_dir / "model.onnx").unlink()
            with mock.patch.object(tts_engine, "DEFAULT_KOKORO_CANDIDATES", [str(fp32_dir), str(int8_dir)]):
                self.assertEqual(tts_engine.resolve_kokoro_dir(cfg), int8_dir)


class MarkdownCleaningAndChunkingTests(unittest.TestCase):
    def test_unlimited_max_chars_does_not_truncate_long_text(self) -> None:
        long_text = "这是一段很长的中文测试内容，用来验证不会被自动截断。" * 150
        cleaned = tts_engine.clean_markdown_for_speech(long_text, max_chars=0)
        self.assertGreater(len(cleaned), 3000)
        self.assertNotIn("后续内容较长，已自动省略", cleaned)

    def test_positive_max_chars_truncates_cleanly(self) -> None:
        long_text = "第一句话结束。第二句话结束。第三句话结束。" * 20
        cleaned = tts_engine.clean_markdown_for_speech(long_text, max_chars=120)
        self.assertIn("后续内容较长，已自动省略", cleaned)

    def test_english_lines_get_ascii_period_not_chinese_period(self) -> None:
        md = "# Hello World\nThis is a plain English line\n这是一行中文"
        cleaned = tts_engine.clean_markdown_for_speech(md, max_chars=0)
        lines = cleaned.splitlines()
        self.assertEqual(lines[0], "Hello World.")
        self.assertEqual(lines[1], "This is a plain English line.")
        self.assertEqual(lines[2], "这是一行中文。")

    def test_code_blocks_and_urls_cleaned(self) -> None:
        md = "看链接 [官网](https://example.com/a) 和代码：\n```python\na = 1\nb = 2\nprint(a + b)\n```\n结束。"
        cleaned = tts_engine.clean_markdown_for_speech(md, skip_code_blocks=True, max_chars=0)
        self.assertNotIn("https://", cleaned)
        self.assertIn("官网", cleaned)
        self.assertIn("此处省略一段代码", cleaned)

    def test_english_code_block_omission_is_in_english(self) -> None:
        md = "See the example:\n```python\na = 1\nb = 2\nprint(a + b)\n```\nDone."
        cleaned = tts_engine.clean_markdown_for_speech(md, skip_code_blocks=True, max_chars=0)
        self.assertIn("(code block omitted)", cleaned)
        self.assertNotIn("此处省略", cleaned)

    def test_strips_commit_hashes_hex_colors_css_vars_and_noisy_inline_code(self) -> None:
        md = (
            "1. `0a6749d` 更新（深色 `#9AA0A6`、浅色 `#7F858D`，使用 `--color-background-primary` 与 `border-radius: 9999px`）\n"
            "- 运行 `python -W error::ResourceWarning -m unittest discover -s tests -v` 并调用 `apply_config_patch()`\n"
            "- 保留 `Edge`、`OneCore`、`zh-CN` 与 `v2.2.0`，裸哈希 fed41e5 和 UUID f514a3fe-3e4f-4386-aade-08f8ddcde664 也要过滤。"
        )
        cleaned = tts_engine.clean_markdown_for_speech(md, skip_code_blocks=True, max_chars=0)
        for noisy in (
            "0a6749d",
            "fed41e5",
            "f514a3fe",
            "#9AA0A6",
            "#7F858D",
            "--color-background-primary",
            "border-radius",
            "ResourceWarning",
            "apply_config_patch",
        ):
            self.assertNotIn(noisy, cleaned)
        for kept in ("Edge", "OneCore", "zh-CN", "v2.2.0"):
            self.assertIn(kept, cleaned)
        self.assertNotIn("（）", cleaned)
        self.assertNotIn("()", cleaned)

    def test_strips_leading_assistant_heading_without_eating_real_sentences(self) -> None:
        self.assertEqual(
            tts_engine.clean_markdown_for_speech("助手回复\n你好世界", max_chars=0),
            "你好世界。",
        )
        self.assertEqual(
            tts_engine.clean_markdown_for_speech("助手回复：你好世界", max_chars=0),
            "你好世界。",
        )
        self.assertEqual(
            tts_engine.clean_markdown_for_speech("Assistant response\nHello world", max_chars=0),
            "Hello world.",
        )
        self.assertEqual(
            tts_engine.clean_markdown_for_speech("助手回复了这个问题。", max_chars=0),
            "助手回复了这个问题。",
        )

    def test_granular_filters_parentheticals_tables_inline_tech_and_urls(self) -> None:
        md = (
            "先看正文（这是括号补充说明）以及 (English aside)，链接见 https://example.com/a 和 `0a6749d`。\n"
            "```python\nx = 1\ny = 2\nprint(x + y)\n```\n"
            "| 引擎 | 费用 |\n| --- | --- |\n| Edge | 免费 |\n"
        )
        # Skip parentheticals and tables while preserving code-block omission notice
        cleaned_strict = tts_engine.clean_with_config(
            md,
            {
                "skipCodeBlocks": True,
                "skipInlineTech": True,
                "skipUrlsAndPaths": True,
                "skipParentheticals": True,
                "skipTables": True,
                "maxChars": 0,
            },
        )
        self.assertNotIn("括号补充说明", cleaned_strict)
        self.assertNotIn("English aside", cleaned_strict)
        self.assertNotIn("Edge", cleaned_strict)
        self.assertNotIn("https://example.com", cleaned_strict)
        self.assertNotIn("0a6749d", cleaned_strict)
        self.assertIn("（此处省略一段代码）", cleaned_strict)
        self.assertNotIn("RACODEONE", cleaned_strict)

        # Consecutive code blocks collapse cleanly even with skip_parentheticals=True
        multi_code = "示例：\n```py\na=1\nb=2\n```\n```py\nc=3\nd=4\n```\n完成（注）"
        cleaned_multi = tts_engine.clean_markdown_for_speech(
            multi_code, skip_code_blocks=True, skip_parentheticals=True, max_chars=0
        )
        self.assertIn("（此处省略多段代码）", cleaned_multi)
        self.assertNotIn("（注）", cleaned_multi)

        # Disabling individual filters keeps their content independently
        cleaned_open = tts_engine.clean_with_config(
            md,
            {
                "skipCodeBlocks": True,
                "skipInlineTech": False,
                "skipUrlsAndPaths": False,
                "skipParentheticals": False,
                "skipTables": False,
                "maxChars": 0,
            },
        )
        self.assertIn("括号补充说明", cleaned_open)
        self.assertIn("English aside", cleaned_open)
        self.assertIn("Edge", cleaned_open)
        self.assertIn("https://example.com/a", cleaned_open)
        self.assertIn("0a6749d", cleaned_open)
        self.assertIn("（此处省略一段代码）", cleaned_open)

    def test_split_into_chunks_preserves_content(self) -> None:
        text = "第一句很短。第二句稍微长一点，包含逗号和分句，用来测试切分效果。第三句结尾！"
        chunks = tts_engine.split_into_chunks(text, max_len=25, first_max_len=10)
        self.assertGreaterEqual(len(chunks), 3)
        self.assertLessEqual(len(chunks[0]), 12)
        for phrase in ("第一句", "第二句", "第三句"):
            self.assertIn(phrase, "".join(chunks))


class AtomicConfigTests(unittest.TestCase):
    def test_apply_config_patch_validates_and_preserves_other_keys(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            cfg_file = Path(td) / "tts_config.json"
            with mock.patch.object(tts_engine, "CONFIG_PATH", cfg_file):
                c1 = tts_engine.apply_config_patch({"geminiApiKey": "secret-123", "engine": "edge"})
                self.assertEqual(c1["geminiApiKey"], "secret-123")
                self.assertEqual(tts_engine.safe_config(c1)["geminiApiKey"], "***SET***")

                # Masked placeholder must NOT overwrite real key; partial patch keeps other keys
                c2 = tts_engine.apply_config_patch({"geminiApiKey": "***SET***", "speed": 9.9, "maxChars": 0})
                self.assertEqual(c2["geminiApiKey"], "secret-123")
                self.assertEqual(c2["engine"], "edge")
                self.assertEqual(c2["speed"], 2.0)
                self.assertEqual(c2["maxChars"], 0)

                # Invalid values raise ValueError
                with self.assertRaises(ValueError):
                    tts_engine.apply_config_patch({"engine": "nonexistent"})
                with self.assertRaises(ValueError):
                    tts_engine.apply_config_patch({"speed": "fast"})
                with self.assertRaises(ValueError):
                    tts_engine.apply_config_patch({"language": "xx-INVALID"})

                # Language normalization
                c3 = tts_engine.apply_config_patch({"language": "en-US"})
                self.assertEqual(c3["language"], "en")
                c4 = tts_engine.apply_config_patch({"language": "zh"})
                self.assertEqual(c4["language"], "zh-CN")

                # Granular filter toggles
                c5 = tts_engine.apply_config_patch({
                    "skipInlineTech": False,
                    "skipUrlsAndPaths": False,
                    "skipParentheticals": True,
                    "skipTables": True,
                })
                self.assertFalse(c5["skipInlineTech"])
                self.assertFalse(c5["skipUrlsAndPaths"])
                self.assertTrue(c5["skipParentheticals"])
                self.assertTrue(c5["skipTables"])


class BoundedPrefetchPipelineTests(unittest.TestCase):
    def test_cancel_stops_pending_chunks_immediately(self) -> None:
        synth_calls: list[str] = []
        cancel_flag = threading.Event()

        with tempfile.TemporaryDirectory() as td:
            td_path = Path(td)

            def fake_synth(chunk: str) -> Path:
                synth_calls.append(chunk)
                p = td_path / f"{chunk}.wav"
                p.write_bytes(b"RIFF0000")
                return p

            def fake_play(audio_path: Path, speed: float, token: str, stop_check=None) -> bool:
                # Cancel during the very first chunk
                cancel_flag.set()
                return False

            chunks = [f"chunk_{i}" for i in range(25)]
            with mock.patch.object(tts_engine, "play_audio_file", side_effect=fake_play):
                completed = tts_engine._play_chunks_pipelined(
                    chunks=chunks,
                    synth_fn=fake_synth,
                    play_speed=1.0,
                    max_workers=2,
                    prefetch=2,
                    token_for_player="",
                    stop_check=cancel_flag.is_set,
                    cancelled=cancel_flag.is_set,
                )

            self.assertFalse(completed)
            # Bounded prefetch window (2) means almost none of the 25 chunks were synthesized
            self.assertLessEqual(len(synth_calls), 4)


class SecurityAndInjectionTests(unittest.TestCase):
    @unittest.skipUnless(os.name == "nt", "Windows PowerShell test")
    def test_onecore_worker_blocks_powershell_smart_quote_injection(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            td_path = Path(td)
            pwn_marker = td_path / "pwned.txt"
            malicious_voice = f"Yaoyao\u2019; Set-Content -Path '{pwn_marker}' -Value 'PWN'; \u2018"
            try:
                wav = tts_engine.synthesize_onecore_wav("测试安全", malicious_voice, 1.0, 0, td_path)
                self.assertTrue(wav.exists())
                self.assertGreater(wav.stat().st_size, 128)
            finally:
                tts_engine._shutdown_onecore_worker()
            self.assertFalse(pwn_marker.exists(), "PowerShell smart-quote injection executed!")

    def test_cdp_target_filter_and_inline_svg_in_bridge(self) -> None:
        ui_src = (REPO_ROOT / "sidecars" / "ui-bridge" / "ui-inject.js").read_text(encoding="utf-8")
        self.assertNotIn(".ra-gsym", ui_src)
        self.assertNotIn("play_arrow", ui_src)
        self.assertIn("play_circle", ui_src)
        self.assertNotIn("mkIconAct(\"close\"", ui_src)
        self.assertIn("createElementNS", ui_src)
        self.assertIn("__RA_BRIDGE_NONCE__", ui_src)
        self.assertIn("border-radius: 9999px", ui_src)
        self.assertIn("composer-pill", ui_src)
        self.assertIn("ra-tooltip", ui_src)
        self.assertIn("configLockUntil", ui_src)
        self.assertIn("matchSiblingButtonMetrics", ui_src)
        self.assertIn("[class*='sr-only']", ui_src)
        self.assertIn("skipParentheticals", ui_src)
        self.assertIn("skipTables", ui_src)

        main_src = (REPO_ROOT / "sidecars" / "ui-bridge" / "main.mjs").read_text(encoding="utf-8")
        self.assertIn("isDaemonStale", main_src)
        self.assertNotIn('st?.config?.language || "auto"', main_src)

        logo_src = (REPO_ROOT / "assets" / "logo.svg").read_text(encoding="utf-8")
        self.assertIn("#9AA0A6", logo_src)
        self.assertNotIn("linearGradient", logo_src)

        # Verify i18n dictionary key parity in ui-inject.js and mcp/src/studio.js
        i18n_check = r"""
        import fs from 'node:fs';
        for (const p of process.argv.slice(1)) {
          const src = fs.readFileSync(p, 'utf8');
          const m = src.match(/const I18N = (\{[\s\S]*?\n\s*\});/);
          if (!m) { console.error('No I18N in', p); process.exit(2); }
          const obj = new Function('return ' + m[1])();
          const zh = Object.keys(obj['zh-CN'] || {}).sort();
          const en = Object.keys(obj.en || {}).sort();
          if (JSON.stringify(zh) !== JSON.stringify(en)) {
            console.error('I18N mismatch in', p, { zhOnly: zh.filter(k => !en.includes(k)), enOnly: en.filter(k => !zh.includes(k)) });
            process.exit(1);
          }
        }
        """
        i18n_res = subprocess.run(
            [
                "node",
                "--input-type=module",
                "-e",
                i18n_check,
                str(REPO_ROOT / "sidecars" / "ui-bridge" / "ui-inject.js"),
                str(REPO_ROOT / "mcp" / "src" / "studio.js"),
            ],
            capture_output=True,
            text=True,
        )
        self.assertEqual(i18n_res.returncode, 0, msg=i18n_res.stderr)

        # Verify main.mjs target filter logic directly via node
        js_check = r"""
        import fs from 'node:fs';
        const src = fs.readFileSync(process.argv[1], 'utf8');
        const m = src.match(/function isAntigravityMainTarget\([\s\S]*?\n\}/);
        if (!m) process.exit(2);
        const fn = new Function('t', m[0] + '\nreturn isAntigravityMainTarget(t);');
        const cases = [
          [{ type: 'page', url: 'http://localhost:3000/', title: 'My React App', webSocketDebuggerUrl: 'ws://x' }, false],
          [{ type: 'page', url: 'http://127.0.0.1:8080/', title: 'Antigravity', webSocketDebuggerUrl: 'ws://x' }, true],
          [{ type: 'page', url: 'file:///app/index.html', title: 'data:text/html;charset=utf-8,splash', webSocketDebuggerUrl: 'ws://x' }, false],
          [{ type: 'page', url: 'https://example.com', title: 'Antigravity', webSocketDebuggerUrl: 'ws://x' }, false],
          [{ type: 'page', url: 'vscode-file://vscode-app/index.html', title: 'Chat - Antigravity', webSocketDebuggerUrl: 'ws://x' }, true],
        ];
        for (const [input, expected] of cases) {
          const got = fn(input);
          if (got !== expected) {
            console.error('Mismatch for', input, 'expected', expected, 'got', got);
            process.exit(1);
          }
        }
        """
        res = subprocess.run(
            ["node", "--input-type=module", "-e", js_check, str(REPO_ROOT / "sidecars" / "ui-bridge" / "main.mjs")],
            capture_output=True,
            text=True,
        )
        self.assertEqual(res.returncode, 0, msg=res.stderr)


class TranscriptAndHookTests(unittest.TestCase):
    def test_hook_stop_tail_reads_large_transcript_and_respects_user_boundary(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            tf = Path(td) / "transcript_full.jsonl"
            filler_line = json.dumps({"type": "TOOL_RESULT", "content": "X" * 4000}) + "\n"
            lines = [
                json.dumps({"type": "USER_INPUT", "content": "<USER_REQUEST>旧问题</USER_REQUEST>"}) + "\n",
                json.dumps({"type": "PLANNER_RESPONSE", "source": "MODEL", "step_index": 5, "content": "旧回复"}) + "\n",
                *(filler_line for _ in range(40)),  # ~160 KB of tool logs
                json.dumps({"type": "USER_INPUT", "content": "<USER_REQUEST>新问题</USER_REQUEST>"}) + "\n",
                json.dumps({"type": "PLANNER_RESPONSE", "source": "MODEL", "step_index": 12, "content": "最新回复内容"}) + "\n",
            ]
            tf.write_text("".join(lines), encoding="utf-8")

            found = hook_stop._extract_latest_reply_from_file(tf)
            self.assertEqual(found, (12, "最新回复内容"))

            # Append a new USER_INPUT with no reply yet -> must return None (not replay step 12)
            with open(tf, "a", encoding="utf-8") as f:
                f.write(json.dumps({"type": "USER_INPUT", "content": "等待回复"}) + "\n")
            self.assertIsNone(hook_stop._extract_latest_reply_from_file(tf))

    def test_conversation_cache_updates_when_file_changes(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            brain = Path(td)
            logs = brain / "conv-12345678" / ".system_generated" / "logs"
            logs.mkdir(parents=True)
            tf = logs / "transcript_full.jsonl"
            tf.write_text(
                json.dumps({"type": "USER_INPUT", "content": "<USER_REQUEST>测试标题</USER_REQUEST>"}) + "\n"
                + json.dumps({"type": "PLANNER_RESPONSE", "source": "MODEL", "step_index": 1, "content": "第一条回复"}) + "\n",
                encoding="utf-8",
            )
            with mock.patch.object(tts_engine, "get_brain_dir", return_value=brain):
                convs1 = tts_engine.list_conversations(limit=5)
                self.assertEqual(len(convs1), 1)
                self.assertEqual(convs1[0]["title"], "测试标题")
                self.assertEqual(convs1[0]["replyCount"], 1)

                time.sleep(0.02)
                with open(tf, "a", encoding="utf-8") as f:
                    f.write(json.dumps({"type": "PLANNER_RESPONSE", "source": "MODEL", "step_index": 2, "content": "第二条回复"}) + "\n")

                data = tts_engine.get_conversation_replies("conv-12345678", limit=10)
                self.assertEqual(len(data["replies"]), 2)
                self.assertEqual(data["replies"][0]["stepIndex"], 2)


if __name__ == "__main__":
    unittest.main()
