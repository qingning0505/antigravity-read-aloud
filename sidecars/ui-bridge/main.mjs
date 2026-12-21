#!/usr/bin/env node
/**
 * Antigravity Read Aloud UI Bridge Sidecar
 * - Keeps ONE warm persistent Python TTS daemon alive (zero cold-start latency)
 * - Connects to Antigravity's local DevToolsActivePort via standard CDP (zero app.asar modification)
 * - Registers Runtime.addBinding('__raHostBridge') for CSP-proof bidirectional RPC
 * - Injects ui-inject.js to mount native Google Symbols buttons beside Copy and in composer toolbar
 */

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..", "..");
const STATE_DIR = path.join(PLUGIN_ROOT, ".state");
const DAEMON_PY = path.join(PLUGIN_ROOT, "scripts", "tts_daemon.py");
const ENGINE_PY = path.join(PLUGIN_ROOT, "scripts", "tts_engine.py");
const SPEAK_PY = path.join(PLUGIN_ROOT, "scripts", "speak.py");
const DAEMON_INFO = path.join(STATE_DIR, "daemon.json");
const SIDECAR_PID = path.join(STATE_DIR, "sidecar.pid");
const LOG_FILE = path.join(STATE_DIR, "read_aloud.log");
const UI_INJECT_PATH = path.join(__dirname, "ui-inject.js");

const BINDING_NAME = "__raHostBridge";
const BRIDGE_CONFIG_KEYS = new Set([
  "language",
  "autoRead",
  "stopOnNewTurn",
  "skipCodeBlocks",
  "skipInlineTech",
  "skipUrlsAndPaths",
  "skipParentheticals",
  "skipTables",
  "engine",
  "kokoroVoice",
  "onecoreVoice",
  "edgeVoice",
  "geminiVoice",
  "googleLang",
  "sapiVoice",
  "speed",
  "pitch",
  "maxChars",
]);

function log(msg) {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    const ts = new Date().toISOString().replace("T", " ").slice(0, 19);
    fs.appendFileSync(LOG_FILE, `[${ts}] [sidecar] ${msg}\n`, "utf8");
  } catch {}
}

function isPidAlive(pid) {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function acquireSingleInstance() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  if (fs.existsSync(SIDECAR_PID)) {
    const oldPid = Number(fs.readFileSync(SIDECAR_PID, "utf8").trim());
    if (oldPid && oldPid !== process.pid && isPidAlive(oldPid)) {
      if (process.argv.includes("--replace")) {
        try { process.kill(oldPid, "SIGTERM"); } catch {}
        // Wait briefly for the previous instance to finish dispose() before taking over
        const deadline = Date.now() + 900;
        while (Date.now() < deadline && isPidAlive(oldPid)) {
          await new Promise((r) => setTimeout(r, 50));
        }
      } else {
        log(`Another ui-bridge instance is already running (pid=${oldPid}); exiting.`);
        process.exit(0);
      }
    }
  }
  fs.writeFileSync(SIDECAR_PID, String(process.pid), "utf8");
}

function getDevToolsPortFile() {
  if (process.env.ANTIGRAVITY_CDP_PORT_FILE) return process.env.ANTIGRAVITY_CDP_PORT_FILE;
  const appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
  return path.join(appData, "Antigravity", "DevToolsActivePort");
}

// ---------------------------------------------------------------------------
// Warm Python TTS Daemon Supervisor
// ---------------------------------------------------------------------------

let daemonChild = null;
let daemonRestartTimer = null;
let shuttingDown = false;

function currentScriptMtimeMs() {
  try {
    return Math.floor(Math.max(fs.statSync(DAEMON_PY).mtimeMs, fs.statSync(ENGINE_PY).mtimeMs));
  } catch {
    return 0;
  }
}

function isDaemonStale(info) {
  if (!info) return true;
  const recorded = Number(info.scriptMtimeMs || 0);
  const disk = currentScriptMtimeMs();
  return !recorded || (disk > 0 && recorded + 1000 < disk);
}

function readDaemonInfo() {
  try {
    if (!fs.existsSync(DAEMON_INFO)) return null;
    const info = JSON.parse(fs.readFileSync(DAEMON_INFO, "utf8"));
    if (info?.port && info?.token && isPidAlive(Number(info.pid))) {
      return info;
    }
  } catch {}
  return null;
}

let recyclingStaleDaemon = false;

async function recycleStaleDaemon(info) {
  if (recyclingStaleDaemon) return;
  recyclingStaleDaemon = true;
  try {
    log(`Recycling stale TTS daemon (pid=${info.pid}) after plugin update...`);
    try {
      await fetch(`http://127.0.0.1:${info.port}/shutdown`, {
        method: "POST",
        headers: { "X-RA-Token": info.token, "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(1500),
      });
    } catch {}
    const deadline = Date.now() + 1200;
    while (Date.now() < deadline && isPidAlive(Number(info.pid))) {
      await new Promise((r) => setTimeout(r, 80));
    }
    if (isPidAlive(Number(info.pid))) {
      try { process.kill(Number(info.pid), "SIGTERM"); } catch {}
    }
    try { fs.unlinkSync(DAEMON_INFO); } catch {}
  } finally {
    recyclingStaleDaemon = false;
  }
  ensureDaemonRunning();
}

function ensureDaemonRunning() {
  if (shuttingDown || recyclingStaleDaemon) return;
  const existing = readDaemonInfo();
  if (existing) {
    if (isDaemonStale(existing)) {
      void recycleStaleDaemon(existing);
    }
    return;
  }
  if (daemonChild && !daemonChild.killed && daemonChild.exitCode === null) return;

  log("Starting warm Python TTS daemon...");
  daemonChild = spawn("python", [DAEMON_PY], {
    cwd: PLUGIN_ROOT,
    env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
    stdio: "ignore",
    windowsHide: true,
  });
  daemonChild.on("exit", (code) => {
    daemonChild = null;
    if (!shuttingDown) {
      log(`Warm TTS daemon exited (${code}); restarting in 3s.`);
      clearTimeout(daemonRestartTimer);
      daemonRestartTimer = setTimeout(ensureDaemonRunning, 3000);
    }
  });
}

async function waitForDaemon(maxWaitMs = 5000) {
  ensureDaemonRunning();
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const info = readDaemonInfo();
    if (info && !isDaemonStale(info)) return info;
    await new Promise((r) => setTimeout(r, 120));
  }
  return readDaemonInfo();
}

async function callDaemon(endpoint, method = "GET", body = null) {
  const info = await waitForDaemon(4000);
  if (!info) throw new Error("TTS daemon not ready");
  const url = `http://127.0.0.1:${info.port}${endpoint}`;
  const headers = { "X-RA-Token": info.token };
  const opts = { method, headers, signal: AbortSignal.timeout(8000) };
  if (body !== null) {
    headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  return await res.json();
}

function launchDesktopGui() {
  const child = spawn("python", [SPEAK_PY, "gui"], {
    cwd: PLUGIN_ROOT,
    env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
    stdio: "ignore",
    detached: true,
    windowsHide: true,
  });
  child.unref();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Minimal Native WebSocket CDP Client (Zero npm dependencies!)
// ---------------------------------------------------------------------------

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => {
        try { ws.close(); } catch {}
        reject(new Error("CDP connect timeout"));
      }, 5000);

      ws.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      });
      ws.addEventListener("error", (err) => {
        clearTimeout(timer);
        reject(new Error(err?.message || "CDP WebSocket error"));
      });
      ws.addEventListener("close", () => {
        this.closed = true;
        for (const p of this.pending.values()) p.reject(new Error("CDP closed"));
        this.pending.clear();
        const closeHandlers = this.listeners.get("__close__") || [];
        for (const fn of closeHandlers) fn();
      });
      ws.addEventListener("message", (evt) => {
        let msg;
        try { msg = JSON.parse(String(evt.data)); } catch { return; }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        } else if (msg.method) {
          const list = this.listeners.get(msg.method) || [];
          for (const fn of list) {
            try { fn(msg.params); } catch {}
          }
        }
      });
    });
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
  }

  send(method, params = {}) {
    if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error("CDP socket not open"));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 8000);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.closed = true;
    try { this.ws?.close(); } catch {}
  }
}

// ---------------------------------------------------------------------------
// Target Discovery, Injection & Live Playback Broadcast
// ---------------------------------------------------------------------------

const attachedTargets = new Map(); // targetId -> { client, url }

function readInjectSource(nonce) {
  return fs
    .readFileSync(UI_INJECT_PATH, "utf8")
    .replace("__RA_BRIDGE_NONCE__", nonce);
}

function sanitizeBridgePatch(rawPatch) {
  const out = {};
  if (!rawPatch || typeof rawPatch !== "object") return out;
  for (const [k, v] of Object.entries(rawPatch)) {
    if (BRIDGE_CONFIG_KEYS.has(k)) out[k] = v;
  }
  return out;
}

async function handleBridgeRequest(client, expectedNonce, rawPayload) {
  let req;
  try { req = JSON.parse(rawPayload); } catch { return; }
  const { id, nonce, method, params = {} } = req || {};
  if (nonce !== expectedNonce) {
    log("Rejected unauthorized bridge call with invalid nonce.");
    return;
  }
  let result;
  try {
    if (method === "getState") {
      result = await callDaemon(`/state${params.includeVoices ? "?voices=1" : ""}`, "GET");
    } else if (method === "speak") {
      result = await callDaemon("/speak", "POST", params);
      setTimeout(() => void broadcastStatus(), 250);
    } else if (method === "stop") {
      result = await callDaemon("/stop", "POST", {});
      setTimeout(() => void broadcastStatus(), 120);
    } else if (method === "clipboard") {
      result = await callDaemon("/clipboard", "POST", params);
      setTimeout(() => void broadcastStatus(), 250);
    } else if (method === "latest") {
      result = await callDaemon("/latest", "POST", params);
      setTimeout(() => void broadcastStatus(), 250);
    } else if (method === "updateConfig") {
      const patch = sanitizeBridgePatch(params.patch || params);
      result = await callDaemon("/config", "POST", { patch });
      lastStatusJson = "";
      setTimeout(() => void broadcastStatus(), 150);
    } else if (method === "openGui") {
      result = launchDesktopGui();
    } else {
      result = { ok: false, error: `Unknown method: ${method}` };
    }
  } catch (err) {
    result = { ok: false, error: err.message };
  }

  if (id !== undefined && !client.closed) {
    const expr = `globalThis.__raUiInject?.onReply?.(${JSON.stringify(id)}, ${JSON.stringify(result)})`;
    void client.send("Runtime.evaluate", { expression: expr }).catch(() => {});
  }
}

async function attachToTarget(target) {
  if (attachedTargets.has(target.id)) return;
  const client = new CdpClient(target.webSocketDebuggerUrl);
  const nonce = crypto.randomBytes(16).toString("hex");
  attachedTargets.set(target.id, { client, url: target.url, nonce });

  client.on("__close__", () => {
    attachedTargets.delete(target.id);
  });

  try {
    await client.connect();
    await client.send("Runtime.enable");
    await client.send("Page.enable").catch(() => {});
    await client.send("Runtime.addBinding", { name: BINDING_NAME });

    client.on("Runtime.bindingCalled", (params) => {
      if (params?.name === BINDING_NAME) {
        void handleBridgeRequest(client, nonce, params.payload);
      }
    });

    const source = readInjectSource(nonce);
    await client.send("Page.addScriptToEvaluateOnNewDocument", { source }).catch(() => {});
    await client.send("Runtime.evaluate", { expression: source });
    log(`Attached UI bridge to target ${target.id} (${target.title || target.url})`);
    // Push fresh playback status immediately upon attaching
    lastStatusJson = "";
    void broadcastStatus();
  } catch (err) {
    log(`Failed attaching to ${target.id}: ${err.message}`);
    client.close();
    attachedTargets.delete(target.id);
  }
}

function isAntigravityMainTarget(t) {
  if (!t || t.type !== "page" || !t.webSocketDebuggerUrl) return false;
  const u = String(t.url || "").trim();
  const title = String(t.title || "").trim();
  if (
    !u ||
    /^(?:devtools|about|chrome-extension|chrome|blob|data):/i.test(u) ||
    /^data:/i.test(title)
  ) {
    return false;
  }
  // Never attach to external sites; for localhost/127.0.0.1 only attach to Antigravity app windows
  if (/^https?:\/\//i.test(u)) {
    if (!/^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$)/i.test(u)) return false;
    return /antigravity/i.test(title);
  }
  return true;
}

let pollingTargets = false;

async function pollCdpTargets() {
  if (shuttingDown || pollingTargets) return;
  pollingTargets = true;
  try {
    const portFile = getDevToolsPortFile();
    if (!fs.existsSync(portFile)) return;
    let port = 0;
    try {
      const lines = fs.readFileSync(portFile, "utf8").trim().split(/\r?\n/);
      port = Number(lines[0]);
    } catch {
      return;
    }
    if (!port || port < 1 || port > 65535) return;

    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000) });
      const list = await res.json();
      if (!Array.isArray(list)) return;
      for (const target of list) {
        if (isAntigravityMainTarget(target)) {
          await attachToTarget(target);
        }
      }
    } catch {
      // Antigravity may be starting up or debug port closed; retry on next tick
    }
  } finally {
    pollingTargets = false;
  }
}

let lastStatusJson = "";
let statusTimer = null;

async function broadcastStatus() {
  if (shuttingDown) return;
  if (attachedTargets.size === 0) {
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => void broadcastStatus(), 3000);
    return;
  }
  try {
    const st = await callDaemon("/state", "GET");
    const compact = {
      playing: Boolean(st?.playback?.playing),
      replyKey: st?.playback?.replyKey || "",
      engine: st?.playback?.engine || st?.effectiveEngine || "",
      voice: st?.playback?.voice || "",
      effectiveEngine: st?.effectiveEngine || "",
      resolvedLanguage: st?.resolvedLanguage || "",
      autoRead: Boolean(st?.config?.autoRead),
      skipCodeBlocks: Boolean(st?.config?.skipCodeBlocks),
      skipInlineTech: st?.config?.skipInlineTech !== false,
      skipUrlsAndPaths: st?.config?.skipUrlsAndPaths !== false,
      skipParentheticals: Boolean(st?.config?.skipParentheticals),
      skipTables: Boolean(st?.config?.skipTables),
    };
    if (typeof st?.config?.language === "string" && st.config.language) {
      compact.language = st.config.language;
    }
    const serialized = JSON.stringify(compact);
    if (serialized !== lastStatusJson) {
      lastStatusJson = serialized;
      const expr = `globalThis.__raUiInject?.onStatus?.(${serialized})`;
      for (const { client } of attachedTargets.values()) {
        if (!client.closed) {
          void client.send("Runtime.evaluate", { expression: expr }).catch(() => {});
        }
      }
    }
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => void broadcastStatus(), compact.playing ? 650 : 3500);
  } catch {
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => void broadcastStatus(), 4000);
  }
}

async function cleanupAndExit() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(daemonRestartTimer);
  clearTimeout(statusTimer);
  const disposeCalls = [];
  for (const { client } of attachedTargets.values()) {
    if (!client.closed) {
      disposeCalls.push(
        Promise.race([
          client.send("Runtime.evaluate", { expression: "globalThis.__raUiInject?.dispose?.()" }).catch(() => {}),
          new Promise((r) => setTimeout(r, 400)),
        ]),
      );
    }
  }
  await Promise.allSettled(disposeCalls);
  for (const { client } of attachedTargets.values()) {
    try { client.close(); } catch {}
  }
  attachedTargets.clear();
  if (daemonChild && !daemonChild.killed) {
    try { daemonChild.kill("SIGTERM"); } catch {}
  }
  try {
    if (fs.existsSync(SIDECAR_PID) && Number(fs.readFileSync(SIDECAR_PID, "utf8").trim()) === process.pid) {
      fs.unlinkSync(SIDECAR_PID);
    }
  } catch {}
  process.exit(0);
}

process.on("SIGTERM", () => void cleanupAndExit());
process.on("SIGINT", () => void cleanupAndExit());

await acquireSingleInstance();
ensureDaemonRunning();
void pollCdpTargets();
setInterval(() => void pollCdpTargets(), 4000);
setTimeout(() => void broadcastStatus(), 1200);
log(`Read Aloud UI Bridge started (pid=${process.pid})`);
