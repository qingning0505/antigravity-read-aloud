# Antigravity Read Aloud Studio

[English](README.md) · [简体中文](README.zh-CN.md) · [更新日志](CHANGELOG.md) · [贡献指南](CONTRIBUTING.md) · [第三方开源声明](THIRD_PARTY_NOTICES.md)

**专为 Windows 版 Google Antigravity 打造的原生风格多引擎语音朗读插件。**

在每条助手回复的复制按钮旁挂载与原生一致的圆形朗读按钮，在输入框工具栏提供统一的朗读入口胶囊（`volume_up ▾`，播放时直接显示一键停止），并附带跟随宿主明暗主题的 **MCP 侧边栏面板** 与独立桌面悬浮窗。默认使用最自然免费的 **微软 Edge 神经语音**，搭配常驻 **Windows OneCore 离线兜底**（热合成 ~12 ms），默认不截断全文（`maxChars: 0`），内置 **简体中文 / English 双语界面**。

---

## 核心特性

- **Antigravity Google 原生界面风格**：
  - **每轮回复圆形朗读键**：紧邻回复区 `复制` 按钮，采用一致的圆形悬停样式、宿主语义色彩变量与即时悬浮提示（Tooltip）。
  - **输入框统一胶囊按钮**：用单个紧凑的 `[volume_up ▾]` 胶囊替代原先冗余重复的按钮——空闲时点开快捷设置浮层，播放中自动切换为「一键停止 + 设置下拉」，清晰无歧义。
  - **自适应主题 MCP 侧边栏**：完整遵循 Antigravity MCP App 主题变量（深色 / 浅色 / 自定义主题），直接复用本地常驻守护进程，无冷启动卡顿。
  - **独立桌面悬浮窗**：纯 Tkinter 实现，支持置顶与精简条模式。
- **六大语音引擎与滑动窗口预取管线**：
  - 每次最多提前预取 2 段音频，支持任意长度长回复流畅完整朗读，点击停止立即取消未执行任务，不空耗 CPU 或云端费用。
- **完整中英双语（i18n）**：
  - 支持自动跟随宿主/系统语言，或在浮层、侧边栏、CLI 中随时一键切换 `自动 / 中文 / EN`。
- **自动朗读与自动打断 Hook**：
  - `Stop` Hook 尾读最新回复并智能清洗 Markdown、URL、长路径与代码块；`PreInvocation` Hook 在发送新消息时自动打断上一段朗读。

---

## 语音引擎对比

| 引擎 | 音色与特点 | 费用 / API Key | 语速 | 音高 | 运行方式 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **`edge`** *（默认）* | 微软晓晓 / 曉臻 / 云希 / Aria / Nanami 等 15+ 神经音色 | 免费免 Key | 原生 SSML | 原生 SSML | 联网 · 瞬断自动重试 |
| **`onecore`** | Windows 系统自带 WinRT 语音（瑶瑶 / 康康 / 慧慧等） | 免费免 Key | 原生 | 原生 | 纯离线 · 常驻进程（热合成 ~12 ms） |
| **`kokoro`** | 可选 `sherpa-onnx` Kokoro-82M（优先无电流声的 FP32 `model.onnx`，103 音色） | 免费免 Key | 原生 | — | 纯离线 · 按需下载 |
| **`gemini`** | 官方 `v1beta` `gemini-3.8-flash-tts` / `flash-lite-tts`（30 演播室音色） | 需 `GEMINI_API_KEY` | 播放调速 | 风格指令 | 云端生成 · 仅手动切换生效（自动模式不扣费） |
| **`google`** | 零第三方依赖在线语音（自动识别中/英/日/韩） | 免费免 Key | 播放调速 | — | 联网 |
| **`sapi`** | 传统 Windows SAPI5 离线兜底 | 免费免 Key | SSML | SSML | 纯离线 |

> **关于 Gemini 语音说明**：`gemini` 引擎使用你自己在 Google AI Studio 申请的 `GEMINI_API_KEY` 在云端生成音频，**不消耗** Antigravity 客户端额度；且 `auto` 自动模式绝不会调用 `gemini`，即使系统环境变量里有 Key 也不会偷偷扣费。

---

## 快速安装（Windows）

**环境要求**：Windows 10/11、**Python 3.10+**、**Node.js 22+**。

```powershell
git clone https://github.com/qingning0505/antigravity-read-aloud.git
cd antigravity-read-aloud

# 标准安装（默认 Edge 神经语音 + 常驻 OneCore 离线兜底 + Google + SAPI + Gemini）
.\install.ps1

# 可选：同时下载 Kokoro-82M FP32 本地双语模型（约 330 MB）到插件目录
.\install.ps1 -DownloadKokoro
```

安装完成后重启或刷新 Antigravity（或在 **Plugins** 页面重新开关一次插件）即可生效。

> **提示**：页内按钮依赖 Antigravity 本机调试端口（`DevToolsActivePort`）；即使未开启调试端口，MCP 侧边栏、自动朗读 Hook、CLI 和桌面悬浮窗也均可完整使用。

---

## 常用配置与 CLI

配置文件位于 `%USERPROFILE%\.gemini\config\plugins\read-aloud\tts_config.json`：

- `language`：`"auto"`（默认）/ `"zh-CN"` / `"en"`
- `engine`：`"auto"`（默认 Edge → OneCore）/ `"edge"` / `"onecore"` / `"kokoro"` / `"gemini"` / `"google"` / `"sapi"`
- `maxChars`：`0`（默认，不限字数完整朗读；设为正整数如 `1500` 则按字数截断）
- `speed`：`0.5`–`2.0`（默认 `1.05`）；`pitch`：`-50`–`+50` Hz（默认 `0`）

```powershell
$cli = "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py"

python $cli status
python $cli speak "你好，测试朗读"
python $cli clipboard
python $cli reply
python $cli stop
python $cli gui

python $cli config --engine edge --edge-voice zh-TW-HsiaoChenNeural --speed 1.15 --language zh-CN
python $cli config --max-chars 0 --auto-read on
```

---

## 隐私、安全与卸载

- **本地读取范围**：仅只读访问 `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript*.jsonl` 与 `%APPDATA%\Antigravity\DevToolsActivePort`。
- **零文件篡改**：不修改 `app.asar` 或客户端安装目录；CDP 桥接采用单连接随机 Nonce 鉴权，PowerShell 合成彻底避免字符串拼接注入。
- **完全卸载**：在 Antigravity 插件页停用后删除 `%USERPROFILE%\.gemini\config\plugins\read-aloud\` 即可。

---

## 贡献、声明与协议

- 欢迎提交 Issue 与 Pull Request，请先阅读 [贡献指南 (CONTRIBUTING.md)](CONTRIBUTING.md)。
- 第三方开源软件、图标与模型许可声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- 本项目基于 [MIT License](LICENSE) 开源。
