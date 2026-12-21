# Antigravity Read Aloud Studio 🔊

> **Multi-Engine Read-Aloud Plugin & Native MCP App GUI for Google Antigravity**
>
> 为 Google Antigravity 打造的多引擎语音朗读插件：原生内嵌 Antigravity 侧边面板 GUI + 独立桌面悬浮条，支持 **微软 Edge 神经语音 / 官方 Gemini Studio TTS / 免 Key Google 语音 / Windows SAPI 离线语音**，自带语速与音高滑块、每轮回复独立播放列表、回复结束自动朗读与新提问自动打断。

*Designed & co-authored with **Antigravity (Google DeepMind)**.*

---

## ✨ 核心特性 (Features)

- **四引擎自由切换 + 智能自动回退 (`Auto`)**：
  | 引擎 | 音色与特点 | API Key | 语速调节 | 音高调节 | 离线可用 |
  | :--- | :--- | :---: | :---: | :---: | :---: |
  | **Microsoft Edge Neural (`edge`)** | 15+ 精选高自然度神经语音（晓晓、云希、云健、Aria、Nanami 等） | 不需要 | ✅ 原生 SSML | ✅ 原生 SSML (`±50Hz`) | 需联网 |
  | **Gemini Studio TTS (`gemini`)** | 官方 `v1beta` `gemini-3.8-flash-tts` / `gemini-2.5-flash-preview-tts`，30 种演播室音色 | `GEMINI_API_KEY` | ✅ | 风格指令 | 需联网 |
  | **Google Zero-Key (`google`)** | 免 Key 免第三方包、零依赖开箱即用，自动识别中/英/日 | 不需要 | ✅ | — | 需联网 |
  | **Windows SAPI (`sapi`)** | 自动枚举本机已安装 Windows 系统语音 | 不需要 | ✅ 原生 SSML | ✅ 原生 SSML | ✅ 纯离线 |
- **原生 Antigravity 侧边栏 GUI（MCP App）**：
  - 自动适配 Antigravity 明暗主题，可从辅助面板 `+` 菜单或左侧导航栏直接打开 **Read Aloud**。
  - **本对话每轮回复独立播放列表**：实时读取当前对话的 `transcript_full.jsonl`，每条助手回复自带独立的 **`▶ 朗读 / ⏹ 停止`** 按钮。
  - 一键 **▶ 读最新回复**、**📋 读剪贴板**（配合回复气泡自带的复制按钮实现“复制即听”）、**⏹ 立即停止**。
  - 可视化引擎切换、音色下拉列表、**语速滑块 (`0.50x`–`2.00x`)** 与 **音高滑块 (`-50Hz`–`+50Hz`)**、实时试听按钮。
- **独立 Windows 桌面悬浮窗 (`scripts/gui.py`)**：
  - 纯 Python Tkinter，零额外 GUI 依赖。
  - 支持 **📌 窗口置顶** 与 **⊟ 精简悬浮条模式**，可悬浮在任意编辑器或浏览器旁使用。
- **不卡顿的生命周期 Hooks**：
  - `Stop` Hook：回复完成后 ~0.17s 内拉起后台无窗口播放器立即返回，绝不阻塞 Antigravity；自动清理 Markdown 符号、URL、长文件路径和大段代码块。
  - `PreInvocation` Hook：你发送下一条新消息时自动打断上一段未读完的语音。
  - 后台并发分句预加载：长文毫秒级起播，句间无缝衔接。

---

## 📦 一键安装 (Quick Install · Windows)

前提：已安装 **Python 3.10+** 与 **Node.js 18+**。

```powershell
git clone https://github.com/qingning0505/antigravity-read-aloud.git
cd antigravity-read-aloud
.\install.ps1
```

安装脚本会自动完成：
1. 将插件安装到 `%USERPROFILE%\.gemini\config\plugins\read-aloud\`（如已存在 `tts_config.json`，会保留你的个人配置与 Key）。
2. 自动安装 `edge-tts`（若失败则自动回退到免依赖的 Google 语音与 Windows SAPI）。
3. 安装 MCP App 运行依赖并构建单文件面板 `mcp/app.html`。

---

## 🎛 使用方式 (Usage)

### 1. 在 Antigravity 内打开原生 GUI 面板
- 点击右侧辅助面板的 **`+`** 按钮 → 选择 **Read Aloud**；
- 或从左侧边栏直接打开 **Read Aloud**；
- 或直接对 Agent 说：`打开 Read Aloud 语音控制台面板`。

### 2. 打开独立桌面悬浮窗
在侧边面板点击 **🪟 悬浮窗**，或在终端运行：
```powershell
python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" gui
```

### 3. 自然语言口令（内置 `read-aloud` Skill）
直接在对话里说：
- `停止朗读` / `关闭自动朗读` / `开启自动朗读`
- `把 report.md 读给我听` / `读一下剪贴板`
- `切换为微软 Edge 神经语音（云希），语速 1.2，音高 +5`
- `切换为 Windows 离线语音`

### 4. 配置官方 Gemini Studio 语音
在侧边面板的 **引擎与音色 → 官方 Gemini TTS 配置** 填入你的 `GEMINI_API_KEY`（仅保存在本地 `tts_config.json`，不会回传给对话模型），或直接设置系统环境变量 `GEMINI_API_KEY`。

---

## 📁 目录结构 (Project Structure)

```text
antigravity-read-aloud/
├── plugin.json                 # Antigravity 插件清单
├── hooks.json                  # Stop (自动朗读) & PreInvocation (自动打断) Hooks
├── mcp_config.json             # MCP App 服务配置
├── tts_config.json             # 默认语音配置（不含密钥）
├── install.ps1                 # Windows 一键安装脚本
├── assets/logo.svg             # 插件图标
├── skills/read-aloud/SKILL.md  # Agent 自然语言控制 Skill
├── scripts/
│   ├── tts_engine.py           # 四引擎 TTS 内核、Markdown 清洗、MCI 播放器、对话解析
│   ├── speak.py                # CLI 与 JSON 桥接控制入口
│   ├── hook_stop.py            # Stop 生命周期 Hook
│   ├── hook_pre_invocation.py  # PreInvocation 打断 Hook
│   └── gui.py                  # 独立 Windows 桌面悬浮窗 GUI (Tkinter)
└── mcp/
    ├── server.mjs              # MCP App stdio 服务端
    ├── build.mjs               # 单文件 HTML 打包脚本 (esbuild)
    ├── src/studio.js           # 前端交互逻辑 (@modelcontextprotocol/ext-apps)
    └── app.html                # 构建产出的自包含单文件 UI
```

---

## 🙏 Credits & License

- Co-authored by **qingning0505** & **Antigravity (Google DeepMind)**
- Licensed under the [MIT License](./LICENSE)
