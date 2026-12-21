#!/usr/bin/env node
/**
 * Antigravity Read Aloud MCP App Server (stdio)
 * Routes requests through the warm persistent local TTS daemon when running
 * (avoiding cold Python spawns during polling), falling back to speak.py otherwise.
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const SPEAK_PY = path.join(PLUGIN_ROOT, "scripts", "speak.py");
const DAEMON_INFO = path.join(PLUGIN_ROOT, ".state", "daemon.json");
const APP_HTML_PATH = path.join(__dirname, "app.html");
const APP_URI = "ui://read-aloud/studio.html";

function readDaemonInfo() {
  try {
    if (!fs.existsSync(DAEMON_INFO)) return null;
    const info = JSON.parse(fs.readFileSync(DAEMON_INFO, "utf8"));
    const pid = Number(info?.pid || 0);
    if (!pid || !info?.port || !info?.token) return null;
    process.kill(pid, 0);
    return info;
  } catch {
    return null;
  }
}

async function callDaemon(endpoint, method = "GET", body = null, timeoutMs = 4000) {
  const info = readDaemonInfo();
  if (!info) return null;
  const url = `http://127.0.0.1:${info.port}${endpoint}`;
  const headers = { "X-RA-Token": info.token };
  const opts = { method, headers, signal: AbortSignal.timeout(timeoutMs) };
  if (body !== null) {
    headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  try {
    const res = await fetch(url, opts);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function runSpeakPy(args, stdinText = null, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const child = spawn("python", [SPEAK_PY, ...args], {
      cwd: PLUGIN_ROOT,
      env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      reject(new Error(`speak.py timed out (${args.join(" ")})`));
    }, timeoutMs);

    child.stdout.on("data", (chunk) => { stdout += chunk.toString("utf8"); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString("utf8"); });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const trimmed = stdout.trim();
      if (trimmed) {
        try {
          resolve(JSON.parse(trimmed));
          return;
        } catch {}
      }
      if (code === 0) {
        resolve({ ok: true, raw: trimmed });
      } else {
        reject(new Error(stderr.trim() || trimmed || `speak.py exited with ${code}`));
      }
    });

    if (stdinText !== null) {
      child.stdin.write(stdinText, "utf8");
    }
    child.stdin.end();
  });
}

const server = new Server(
  { name: "read-aloud-studio", version: "2.3.0" },
  { capabilities: { tools: {}, resources: {} } },
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: "Read Aloud Studio",
      description: "Interactive GUI for Antigravity Read Aloud (Edge Neural, Windows OneCore, Kokoro Local, Gemini Studio, Google, SAPI)",
      mimeType: "text/html;profile=mcp-app",
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  if (request.params.uri !== APP_URI) {
    throw new Error(`Unknown resource URI: ${request.params.uri}`);
  }
  const html = fs.readFileSync(APP_HTML_PATH, "utf8");
  return {
    contents: [
      {
        uri: APP_URI,
        mimeType: "text/html;profile=mcp-app",
        text: html,
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "open_read_aloud_studio",
      title: "Read Aloud",
      description:
        "Open the interactive Read Aloud Studio GUI in Antigravity's side pane or sidebar. Lists every reply in the conversation with a one-click Play/Stop button, supports Edge Neural, Windows OneCore, Kokoro Local, Gemini Studio, Google, and Windows SAPI voices, and provides live speed and pitch sliders.",
      inputSchema: {
        type: "object",
        properties: {
          conversationId: {
            type: "string",
            description: "Optional conversation ID to display (defaults to the latest active conversation).",
          },
        },
      },
      _meta: {
        ui: { resourceUri: APP_URI },
        "com.google.antigravity/ui": {
          entrypoints: [
            { type: "aux_pane", title: "Read Aloud" },
            { type: "global", title: "Read Aloud" },
          ],
        },
      },
    },
    {
      name: "app_get_state",
      title: "Get Read Aloud state",
      description: "Fetch current TTS configuration, playback status, and optionally voices and conversation replies.",
      inputSchema: {
        type: "object",
        properties: {
          conversationId: { type: "string" },
          includeVoices: { type: "boolean" },
          includeReplies: { type: "boolean" },
        },
      },
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "app_update_config",
      title: "Update Read Aloud config",
      description: "Update TTS engine, voice, speed, pitch, auto-read toggles, or Gemini API key.",
      inputSchema: {
        type: "object",
        properties: {
          patch: { type: "object" },
        },
        required: ["patch"],
      },
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "app_speak_reply",
      title: "Speak a conversation reply",
      description: "Speak a specific assistant reply from the conversation transcript.",
      inputSchema: {
        type: "object",
        properties: {
          conversationId: { type: "string" },
          stepIndex: { type: "number" },
        },
      },
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "app_speak_text",
      title: "Speak custom text",
      description: "Speak custom text immediately.",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string" },
        },
        required: ["text"],
      },
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "app_speak_clipboard",
      title: "Speak clipboard",
      description: "Speak current clipboard content.",
      inputSchema: { type: "object", properties: {} },
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "app_stop",
      title: "Stop playback",
      description: "Immediately stop any ongoing speech playback.",
      inputSchema: { type: "object", properties: {} },
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "app_open_desktop_gui",
      title: "Launch desktop floating GUI",
      description: "Open the standalone Windows floating desktop Read Aloud GUI window.",
      inputSchema: { type: "object", properties: {} },
      _meta: { ui: { visibility: ["app"] } },
    },
  ],
}));

async function fetchState({ conversationId = "", includeVoices = false, includeReplies = true } = {}) {
  const qs = new URLSearchParams();
  if (includeVoices) qs.set("voices", "1");
  if (includeReplies) qs.set("replies", "1");
  if (conversationId) qs.set("convId", String(conversationId));
  const query = qs.toString();
  const fromDaemon = await callDaemon(`/state${query ? `?${query}` : ""}`, "GET");
  if (fromDaemon) return fromDaemon;

  if (!includeVoices && !includeReplies) {
    return await runSpeakPy(["status"]);
  }
  const pyArgs = ["state"];
  if (includeVoices) pyArgs.push("--include-voices");
  if (conversationId) pyArgs.push("--conv-id", String(conversationId));
  return await runSpeakPy(pyArgs);
}

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;

  try {
    if (name === "open_read_aloud_studio") {
      const state = await fetchState({
        conversationId: args.conversationId || "",
        includeVoices: true,
        includeReplies: true,
      });
      return {
        content: [
          {
            type: "text",
            text: `Read Aloud Studio opened (active engine: ${state.effectiveEngine}, replies loaded: ${(state.replies || []).length}).`,
          },
        ],
        structuredContent: state,
      };
    }

    if (name === "app_get_state") {
      const state = await fetchState({
        conversationId: args.conversationId || "",
        includeVoices: Boolean(args.includeVoices),
        includeReplies: args.includeReplies !== false,
      });
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
        structuredContent: state,
      };
    }

    if (name === "app_update_config") {
      const patch = args.patch && typeof args.patch === "object" ? args.patch : {};
      const res =
        (await callDaemon("/config", "POST", { patch })) ||
        (await runSpeakPy(["config", "--json-stdin"], JSON.stringify(patch)));
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
        structuredContent: res,
      };
    }

    if (name === "app_speak_reply") {
      const payload = {};
      if (args.conversationId) payload.convId = String(args.conversationId);
      if (typeof args.stepIndex === "number") payload.stepIndex = args.stepIndex;
      let res = await callDaemon("/reply", "POST", payload);
      if (!res) {
        const pyArgs = ["reply"];
        if (args.conversationId) pyArgs.push("--conv-id", String(args.conversationId));
        if (typeof args.stepIndex === "number") pyArgs.push("--step-index", String(args.stepIndex));
        res = await runSpeakPy(pyArgs);
      }
      if (res?.ok === false) throw new Error(res.error || "朗读回复失败");
      return {
        content: [{ type: "text", text: JSON.stringify(res) }],
        structuredContent: res,
      };
    }

    if (name === "app_speak_text") {
      const text = String(args.text || "");
      const res =
        (await callDaemon("/speak", "POST", { text, manual: true })) ||
        (await runSpeakPy(["speak"], text));
      if (res?.ok === false) throw new Error(res.error || "朗读失败");
      return {
        content: [{ type: "text", text: JSON.stringify(res) }],
        structuredContent: res,
      };
    }

    if (name === "app_speak_clipboard") {
      const res =
        (await callDaemon("/clipboard", "POST", {})) ||
        (await runSpeakPy(["clipboard"]));
      if (res?.ok === false) throw new Error(res.error || "剪贴板为空");
      return {
        content: [{ type: "text", text: JSON.stringify(res) }],
        structuredContent: res,
      };
    }

    if (name === "app_stop") {
      const res =
        (await callDaemon("/stop", "POST", { manual: true })) ||
        (await runSpeakPy(["stop"]));
      return {
        content: [{ type: "text", text: JSON.stringify(res) }],
        structuredContent: res,
      };
    }

    if (name === "app_open_desktop_gui") {
      const res = await runSpeakPy(["gui"]);
      return {
        content: [{ type: "text", text: JSON.stringify(res) }],
        structuredContent: res,
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  } catch (err) {
    return {
      isError: true,
      content: [{ type: "text", text: `Error: ${err.message}` }],
      structuredContent: { ok: false, error: err.message },
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
