#!/usr/bin/env node
/**
 * Antigravity Read Aloud MCP App Server (stdio)
 * Exposes:
 *   - Resource: ui://read-aloud/studio.html (text/html;profile=mcp-app)
 *   - Tool: open_read_aloud_studio (aux_pane + global entrypoints)
 *   - App-only tools: app_get_state, app_update_config, app_speak_reply,
 *                     app_speak_text, app_speak_clipboard, app_stop, app_open_desktop_gui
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
const APP_HTML_PATH = path.join(__dirname, "app.html");
const APP_URI = "ui://read-aloud/studio.html";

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
  { name: "read-aloud-studio", version: "1.1.0" },
  { capabilities: { tools: {}, resources: {} } },
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: "Read Aloud Studio",
      description: "Interactive GUI for Antigravity Read Aloud (Edge Neural, Gemini Studio, Google, Windows SAPI)",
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
        "Open the interactive Read Aloud Studio GUI in Antigravity's side pane or sidebar. Lists every reply in the conversation with a one-click Play/Stop button, supports Edge Neural, Gemini Studio, Google, and Windows SAPI voices, and provides live speed and pitch sliders.",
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
      description: "Fetch current TTS configuration, playback status, voices, and conversation replies.",
      inputSchema: {
        type: "object",
        properties: {
          conversationId: { type: "string" },
          includeVoices: { type: "boolean" },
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

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;

  try {
    if (name === "open_read_aloud_studio") {
      const pyArgs = ["state", "--include-voices"];
      if (args.conversationId) pyArgs.push("--conv-id", String(args.conversationId));
      const state = await runSpeakPy(pyArgs);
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
      const pyArgs = ["state"];
      if (args.includeVoices) pyArgs.push("--include-voices");
      if (args.conversationId) pyArgs.push("--conv-id", String(args.conversationId));
      const state = await runSpeakPy(pyArgs);
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
        structuredContent: state,
      };
    }

    if (name === "app_update_config") {
      const patch = args.patch && typeof args.patch === "object" ? args.patch : {};
      const res = await runSpeakPy(["config", "--json-stdin"], JSON.stringify(patch));
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
        structuredContent: res,
      };
    }

    if (name === "app_speak_reply") {
      const pyArgs = ["reply"];
      if (args.conversationId) pyArgs.push("--conv-id", String(args.conversationId));
      if (typeof args.stepIndex === "number") pyArgs.push("--step-index", String(args.stepIndex));
      const res = await runSpeakPy(pyArgs);
      return {
        content: [{ type: "text", text: JSON.stringify(res) }],
        structuredContent: res,
      };
    }

    if (name === "app_speak_text") {
      const text = String(args.text || "");
      const res = await runSpeakPy(["speak"], text);
      return {
        content: [{ type: "text", text: JSON.stringify(res) }],
        structuredContent: res,
      };
    }

    if (name === "app_speak_clipboard") {
      const res = await runSpeakPy(["clipboard"]);
      return {
        content: [{ type: "text", text: JSON.stringify(res) }],
        structuredContent: res,
      };
    }

    if (name === "app_stop") {
      const res = await runSpeakPy(["stop"]);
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
