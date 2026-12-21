# Antigravity Read Aloud Studio

> **Zero-Wait Multi-Engine Read-Aloud Plugin & Native UI Enhancer for Google Antigravity**
>
> 为 Google Antigravity 打造的极速多引擎语音朗读插件：直接将原生 **Google Material Symbols** 朗读按钮挂载到 **每条回复的复制键旁** 与 **输入框底部工具栏**，同时提供 **MCP App 侧边面板** 与 **独立桌面悬浮条**。内置常驻预热守护进程，支持 **Kokoro 本地双语神经语音 / Windows OneCore 58ms 零等待离线语音 / 微软 Edge 神经语音 / 官方 Gemini Studio TTS / Google 免 Key / Windows SAPI** 共 6 大引擎，配语速与音高滑块、自动朗读与新提问自动打断。

*Co-authored by **qingning0505** & **Antigravity (Google DeepMind)**.*

---

## ✨ 核心特性 (Features)

### 1. 原生界面无缝增强（Google Material Symbols）
- **每条回复复制键旁独立朗读按钮**：自动在每条助手回复的 `Copy` 按钮旁边挂载 Antigravity 同款 `.google-symbols`（`volume_up` / 播放中脉冲 `stop_circle`）图标按钮，点哪条读哪条，再点即停。
- **输入框下方工具栏快捷入口**：在输入框底栏挂载 **朗读/停止** 与 **调音面板 (`tune`)** 按钮，点开即直接在输入框上方弹出快捷调音浮层（一键切引擎、换音色、拖语速/音高滑块、开关自动朗读、读剪贴板、启动桌面悬浮窗）。
- **零侵入安全架构**：通过标准 Antigravity Sidecar 读取本机 `DevToolsActivePort` 并使用 CDP `Runtime.addBinding` 双向通信，**不修改 `app.asar` 或任何客户端安装文件**，不使用 `innerHTML`，完美兼容 `agy-powertools` 等社区插件。
- **三形态界面全覆盖**：
  1. **页内原生按钮 + 快捷浮层**（CDP Sidecar，需启用调试端口）
  2. **Antigravity 侧边栏 / 辅助面板 GUI**（官方 MCP App，无需调试端口也能用）
  3. **独立 Windows 桌面悬浮窗**（纯 Tkinter，支持置顶与精简悬浮条模式）

### 2. 六大语音引擎 + 常驻预热守护进程（告别起播等待）
| 引擎 | 音色与特点 | 费用 / API Key | 语速 | 音高 | 离线 / 响应速度 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Kokoro 本地神经 (`kokoro`)** | `sherpa-onnx` Kokoro-82M INT8，103 种中英双语神经音色 | 免费免 Key | ✅ | ✅ | ✅ 纯离线 · 常驻内存免重加载 |
| **Windows OneCore (`onecore`)** | 微软瑶瑶 / 康康 / 慧慧等本机 OneCore 语音 | 免费免 Key | ✅ 原生 | ✅ 原生 | ✅ 纯离线 · **~58ms 零等待起播** |
| **Edge 神经语音 (`edge`)** | 微软晓晓 / 云希 / 云健 / Aria / Nanami 等 15+ 音色 | 免费免 Key | ✅ 原生 SSML | ✅ 原生 SSML | 需联网 · 首句短切片并发预加载 |
| **Gemini Studio (`gemini`)** | 官方 `v1beta` `gemini-3.8-flash-tts` / `2.5-flash-preview-tts`（30 演播室音色） | 需 `GEMINI_API_KEY` | ✅ | 风格指令 | 需联网 |
| **Google 免 Key (`google`)** | 零第三方包依赖、自动识别中/英/日 | 免费免 Key | ✅ | — | 需联网 |
| **Windows SAPI (`sapi`)** | 传统系统离线语音兜底 | 免费免 Key | ✅ SSML | ✅ SSML | ✅ 纯离线 |

### 3. 智能朗读体验
- **常驻预热进程 (`tts_daemon.py`)**：保持 Python 运行时、Kokoro ONNX 模型与语音列表常驻内存，派发延迟低至 `~2–20ms`。
- **自动朗读 + 自动打断**：`Stop` Hook 在回复结束瞬间拉起后台播放，自动过滤 Markdown 符号、URL、长路径与大段代码块；`PreInvocation` Hook 在你发送新消息时自动打断上一段朗读。

---

## 📦 安装 (Quick Install · Windows)

前提：Windows 10/11，已安装 **Python 3.10+** 与 **Node.js 22+**（Node 22+ 原生内置 `WebSocket`）。

```powershell
git clone https://github.com/qingning0505/antigravity-read-aloud.git
cd antigravity-read-aloud

# 标准安装（内置 OneCore 58ms 零等待 + Edge 神经 + Google + SAPI + Gemini）
.\install.ps1

# 推荐：同时自动下载 Kokoro-82M INT8 本地双语神经模型 (~140MB)
.\install.ps1 -DownloadKokoro
```

> **提示**：页内「复制键旁按钮」与「输入框底栏按钮」依赖 Antigravity 的本机调试端口（`DevToolsActivePort`，若你已安装 `agy-powertools` 或带 `--remote-debugging-port` 启动则自动生效）；即使未开启调试端口，官方 MCP App 侧边面板、自动朗读 Hook 与独立桌面悬浮窗仍全部可用。

---

## 🔒 隐私与透明披露 (Privacy & Security)

- **本地读取范围**：仅只读读取本机 `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript*.jsonl`（用于自动朗读与回复列表）以及 `%APPDATA%\Antigravity\DevToolsActivePort`（用于挂载页内按钮）。
- **外部网络请求**：仅在你主动选用对应在线引擎时连接其接口（`edge`: Microsoft Edge TTS、`gemini`: `generativelanguage.googleapis.com`、`google`: `translate.google.com`）；选用 `kokoro` / `onecore` / `sapi` 时 **100% 离线零外联**。
- **零文件篡改**：绝不修改 `app.asar`、客户端安装目录或其他插件文件。
- **完全卸载**：在 Antigravity 插件页停用并删除 `~/.gemini/config/plugins/read-aloud/` 即可彻底移除。

---

## 📁 目录结构 (Project Structure)

```text
antigravity-read-aloud/
├── plugin.json                    # Antigravity 插件清单
├── hooks.json                     # Stop (自动朗读) & PreInvocation (自动打断)
├── mcp_config.json                # MCP App 侧边面板配置
├── tts_config.json                # 默认配置（不含任何密钥）
├── install.ps1                    # Windows 一键安装脚本（可选 -DownloadKokoro）
├── assets/logo.svg                # 官方 Google Material Symbols 矢量 Logo
├── skills/read-aloud/SKILL.md     # 自然语言控制 Skill
├── sidecars/ui-bridge/
│   ├── sidecar.json               # Antigravity Sidecar 清单
│   ├── main.mjs                   # 轻量 CDP 桥接与常驻守护进程管理（零 npm 依赖）
│   └── ui-inject.js               # Google Symbols 回复按钮 + 输入框底栏快捷面板
├── scripts/
│   ├── tts_engine.py              # 6 引擎 TTS 内核、Markdown 清洗、MCI 播放器
│   ├── tts_daemon.py              # 常驻预热本地 TTS 守护进程
│   ├── speak.py                   # CLI 与 JSON 控制桥接
│   ├── hook_stop.py               # Stop 生命周期 Hook
│   ├── hook_pre_invocation.py     # PreInvocation 打断 Hook
│   └── gui.py                     # 独立 Windows 桌面悬浮窗 GUI (Tkinter)
└── mcp/
    ├── server.mjs                 # MCP App stdio 服务端
    ├── build.mjs                  # 单文件 HTML 打包脚本 (esbuild)
    ├── src/studio.js              # 前端交互逻辑 (@modelcontextprotocol/ext-apps)
    └── app.html                   # Google Material Symbols 单文件面板
```

---

## 📄 License

Licensed under the [MIT License](./LICENSE).
Co-authored by **qingning0505** & **Antigravity (Google DeepMind)**.
