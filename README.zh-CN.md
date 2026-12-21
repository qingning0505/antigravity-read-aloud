# Antigravity Read Aloud Studio

[English](README.md) | [简体中文](README.zh-CN.md)

面向 Windows 版 Google Antigravity 的多引擎语音朗读插件。

Antigravity Read Aloud Studio 在不修改客户端文件的前提下，为每条助手回复添加原生圆形朗读按钮，在输入框工具栏提供统一的朗读下拉胶囊，并附带自适应宿主明暗主题的 **Read Aloud** 侧边栏面板和独立桌面悬浮窗。

## 核心特点

- **默认自然免费**：默认使用微软 Edge 神经语音，离线或网络波动时自动回退到常驻 Windows OneCore（热合成约 12 ms）。
- **全文朗读不截断**：默认关闭字数上限（`maxChars: 0`），通过最多提前 2 段的滑动窗口预取管线播放，点击停止后 50 ms 内中断且取消未合成队列。
- **自动过滤技术噪音**：朗读前自动忽略代码块、Git 提交哈希（如短 SHA）、十六进制色值、CSS 变量、URL 和长命令行参数，只读自然语言内容。
- **杜绝隐性云端扣费**：即使环境变量中存在 `GEMINI_API_KEY`，`auto` 模式也绝不会自动调用付费 Gemini TTS，仅在手动切换为 `gemini` 时生效。
- **内置中英双语**：支持自动检测语言，也可在浮层、侧边栏或命令行中实时切换中文与英文界面。

## 快速开始

### 运行环境

- Windows 10 或 Windows 11
- Python 3.10 及以上（已加入 `PATH`）
- Node.js 22 及以上（已加入 `PATH`）

### 安装

克隆仓库并运行安装脚本：

```powershell
git clone https://github.com/qingning0505/antigravity-read-aloud.git
cd antigravity-read-aloud
.\install.ps1
```

如果还需要离线 Kokoro 本地神经语音模型（FP32，约 330 MB），请附带 `-DownloadKokoro` 参数：

```powershell
.\install.ps1 -DownloadKokoro
```

安装完成后重启或刷新 Antigravity（或在 **Plugins** 页面重新开关 **Read Aloud Studio**）。刷新后，每条回复的**复制**按钮旁会出现圆形朗读按钮，输入框模型选择器旁会出现统一的朗读下拉胶囊。

### 验证安装

运行以下命令查看当前生效引擎、守护进程状态和配置：

```powershell
python "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py" status
```

## 语音引擎对比

| 引擎 | 音色 | 费用 | 语速 | 音高 | 运行方式 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `edge`（默认） | 微软神经语音（15+ 精选音色） | 免费 | 原生 SSML | 原生 SSML | 联网，支持瞬断自动重试 |
| `onecore` | Windows 本机 WinRT 语音 | 免费 | 原生 | 原生 | 纯离线，常驻进程（热合成约 12 ms） |
| `kokoro` | Kokoro-82M（103 种中英双语音色） | 免费 | 原生 | 无 | 纯离线，按需下载 FP32 模型 |
| `gemini` | Gemini 3.8 Flash TTS 与 Flash-Lite TTS（30 种音色） | Google AI Studio 按量计费 | 播放调速 | 风格指令 | 云端生成，仅手动选择生效 |
| `google` | Google Translate TTS（中、英、日、韩） | 免费 | 播放调速 | 无 | 联网 |
| `sapi` | 传统 Windows SAPI5 系统语音 | 免费 | SSML | SSML | 纯离线 |

`gemini` 引擎消耗你自己的 Google AI Studio `GEMINI_API_KEY` 额度，不消耗 Antigravity 客户端额度。

## 能力边界与限制

- **仅支持 Windows**：音频播放依赖 Windows MCI（`winmm.dll`），本地系统语音依赖 Windows WinRT 与 SAPI5。
- **页内按钮依赖本机调试端口**：回复按钮和输入框胶囊通过本机 `DevToolsActivePort` 挂载。未开启调试端口时，**Read Aloud** MCP 侧边栏、自动朗读 Hook、命令行工具和桌面悬浮窗仍全部可用。
- **非官方在线接口**：`edge` 与 `google` 访问公开在线端点，偶发限流或断连时会根据 `fallbackOnError` 自动回退到离线 `onecore`。

## 隐私与安全

- **本地只读范围**：仅读取 `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript*.jsonl` 获取回复内容，读取 `%APPDATA%\Antigravity\DevToolsActivePort` 挂载页内控件。
- **零客户端文件篡改**：绝不修改 `app.asar` 或 Antigravity 安装目录。
- **本地桥接加固**：CDP 桥接采用按连接随机 Nonce 鉴权，排除外部网页与无关 `localhost` 页面；PowerShell 合成脚本全程通过环境变量与 JSON 标准输入传参，杜绝命令注入。
- **彻底卸载**：在 **Plugins** 页面停用 **Read Aloud Studio**，然后删除 `%USERPROFILE%\.gemini\config\plugins\read-aloud\`。

## 延伸文档

- [配置与命令行参考](docs/configuration.md)：完整的 `tts_config.json` 字段说明、CLI 子命令与朗读清洗规则。
- [架构与设计说明](docs/architecture.md)：CDP 侧车、常驻守护进程、有界预取管线与安全边界的设计原因。
- [贡献指南](CONTRIBUTING.md)：本地开发流程、MCP 面板构建步骤与测试命令。
- [第三方开源声明](THIRD_PARTY_NOTICES.md)：图标、依赖包、模型与外部服务的许可说明。
- [更新日志](CHANGELOG.md)：版本变更记录。

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
