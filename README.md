# Antigravity Read Aloud Studio

> **Multi-Engine Read-Aloud Plugin & Native UI Enhancer for Google Antigravity (Windows)**
>
> 为 Google Antigravity 打造的极速多引擎语音朗读插件：直接将 **内联 Material Symbols SVG** 朗读按钮挂载到 **每条回复的复制键旁** 与 **输入框底部工具栏**，同时提供 **MCP App 侧边面板** 与 **独立桌面悬浮条**。内置常驻预热守护进程与滑动窗口预取管线，**默认优先使用最自然免费的微软 Edge 神经语音**，并支持 **常驻 WinRT OneCore 离线极速兜底（~12ms 热合成）/ Kokoro 本地神经语音 / 官方 Gemini Studio TTS / Google 免 Key / Windows SAPI** 共 6 大引擎，默认完整朗读不截断（`maxChars: 0`）。

*Co-authored by **qingning0505** & **Antigravity (Google DeepMind)**.*

---

## ✨ 核心特性 (Features)

### 1. 原生界面无缝增强（内联 Material Symbols SVG）
- **每条回复复制键旁独立朗读按钮**：自动在每条助手回复的 `Copy` 按钮旁边挂载零字体依赖的内联 SVG（`volume_up` / 播放中脉冲 `stop_circle`）图标按钮，点哪条读哪条，再点即停。
- **输入框下方工具栏快捷入口**：在输入框底栏挂载 **朗读/停止** 与 **调音面板 (`tune`)** 按钮，点开即在输入框上方弹出快捷调音浮层（一键切引擎、换音色、语速预设与滑块、音高滑块、开关自动朗读、读剪贴板、启动桌面悬浮窗）。
- **零侵入安全架构**：通过标准 Antigravity Sidecar 读取本机 `DevToolsActivePort`，使用按连接随机 Nonce 校验的 CDP `Runtime.addBinding` 双向通信，**不修改 `app.asar`**，不注入外部或第三方网页。
- **三形态界面全覆盖**：
  1. **页内原生按钮 + 快捷浮层**（CDP Sidecar，需启用调试端口）
  2. **Antigravity 侧边栏 / 辅助面板 GUI**（官方 MCP App，直连常驻守护进程，无需调试端口）
  3. **独立 Windows 桌面悬浮窗**（纯 Tkinter，支持置顶与精简悬浮条模式）

### 2. 六大语音引擎 + 滑动窗口预取管线（完整朗读、秒停不空转）
| 引擎 | 音色与特点 | 费用 / API Key | 语速 | 音高 | 离线 / 响应特点 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Edge 神经语音 (`edge`, 默认)** | 微软晓晓 / 晓臻 / 云希 / 云健 / Aria / Nanami 等 15+ 音色 | 免费免 Key | ✅ 原生 SSML | ✅ 原生 SSML | 需联网 · 首句短切片预取 + 瞬断自动重试 |
| **Windows OneCore (`onecore`)** | 微软瑶瑶 / 康康 / 慧慧等本机 WinRT 语音 | 免费免 Key | ✅ 原生 | ✅ 原生 | ✅ 纯离线 · 常驻 WinRT 工作进程（热合成 ~12ms） |
| **Kokoro 本地神经 (`kokoro`)** | `sherpa-onnx` Kokoro-82M（优先 FP32 无电流声），103 种中英双语音色 | 免费免 Key | ✅ | — | ✅ 纯离线 · 可选下载 |
| **Gemini Studio (`gemini`)** | 官方 `v1beta` `gemini-3.8-flash-tts` / `flash-lite-tts`（30 演播室音色） | 需 `GEMINI_API_KEY`（按量计费，仅手动选用） | ✅ | 风格指令 | 需联网 · 云端生成，Auto 模式绝不自动扣费 |
| **Google 免 Key (`google`)** | 零第三方包依赖、自动识别中/英/日 | 免费免 Key | ✅ | — | 需联网 |
| **Windows SAPI (`sapi`)** | 传统系统离线语音兜底 | 免费免 Key | ✅ SSML | ✅ SSML | ✅ 纯离线 |

### 3. 智能朗读体验
- **完整朗读不截断**：默认 `maxChars: 0`（无字数上限），通过滑动窗口预取管线（每次只提前预取 1~2 段）流畅朗读任意长度长回复，点击停止立即取消未执行任务，不空耗 CPU 或云端费用。
- **自动朗读 + 自动打断**：`Stop` Hook 尾读最新回复并自动清洗 Markdown（自动识别中英文句末标点、过滤 URL/路径/大段代码块）；`PreInvocation` Hook 在发送新消息时自动打断上一段朗读。

---

## 📦 安装 (Quick Install · Windows)

前提：Windows 10/11，已安装 **Python 3.10+** 与 **Node.js 22+**（Node 22+ 原生内置 `WebSocket`）。

```powershell
git clone https://github.com/qingning0505/antigravity-read-aloud.git
cd antigravity-read-aloud

# 标准安装（默认 Edge 神经语音 + 常驻 OneCore 离线兜底 + Google + SAPI + Gemini）
.\install.ps1

# 可选：同时下载 Kokoro-82M FP32 本地双语神经模型 (~330MB，无 INT8 电流声) 到插件目录
.\install.ps1 -DownloadKokoro
```

> **提示**：页内「复制键旁按钮」与「输入框底栏按钮」依赖 Antigravity 的本机调试端口（`DevToolsActivePort`）；即使未开启调试端口，官方 MCP App 侧边面板、自动朗读 Hook 与独立桌面悬浮窗仍全部可用。

---

## 🔒 隐私与透明披露 (Privacy & Security)

- **本地读取范围**：仅只读读取本机 `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript*.jsonl` 与 `%APPDATA%\Antigravity\DevToolsActivePort`。
- **外部网络请求**：仅在使用在线引擎时连接对应接口（`edge`: Microsoft Edge TTS、`gemini`: `generativelanguage.googleapis.com`、`google`: `translate.google.com`）；选用 `onecore` / `kokoro` / `sapi` 时 **100% 离线零外联**。
- **零自动扣费**：即使系统环境变量存在 `GEMINI_API_KEY`，`auto` 模式也不会自动调用付费 Gemini TTS，仅在用户手动切换引擎为 `gemini` 时才生效。
- **完全卸载**：在 Antigravity 插件页停用并删除 `~/.gemini/config/plugins/read-aloud/` 即可彻底移除。

---

## 🧪 运行测试 (Tests)

```powershell
python -m unittest discover -s tests -v
```

---

## 📄 License

Licensed under the [MIT License](./LICENSE).
Co-authored by **qingning0505** & **Antigravity (Google DeepMind)**.
