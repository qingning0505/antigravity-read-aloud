<div align="center">

<img src="assets/logo.svg" width="52" height="52" alt="Antigravity Read Aloud Studio 图标" />

# Antigravity Read Aloud Studio

**面向 Windows 版 Google Antigravity 的原生多引擎语音朗读插件。**

[English](README.md) · [简体中文](README.zh-CN.md) · [配置参考](docs/configuration.md) · [架构说明](docs/architecture.md) · [更新日志](CHANGELOG.md)

</div>

---

## 这是什么

**Antigravity Read Aloud Studio** 是一个为 Windows 版 Google Antigravity 打造的语音朗读插件。它让 AI 助手的回复不再只能盯着屏幕逐行阅读：每轮回复结束即可自动播报，任意历史回复一键回听，剪贴板或自由文本随时朗读，发新问题时立即打断旧语音。

它将 6 种在线与离线语音引擎、常驻本地合成守护进程和 Antigravity 原生风格交互整合进同一个插件：

| 能力 | 实际体验 |
| :--- | :--- |
| **免手动对话播报** | 每轮回复结束后自动朗读；你发送新消息或按 <kbd>Esc</kbd> 时立即静音打断。 |
| **面向听觉的文本清洗** | 合成前自动去掉隐藏角色标题、代码块、Git 哈希、CSS 变量与原始链接，把技术 Markdown 变成顺耳的自然口语。 |
| **页内原生快捷交互** | 每条回复**复制**键旁挂载同等尺寸的圆形**朗读**按钮；输入框模型选择器旁集成单个朗读下拉胶囊，点开即可切换引擎、音色、过滤项、语速与音高。 |
| **完整面板与命令行** | 提供自适应宿主明暗主题的 **Read Aloud** MCP 侧边栏（可浏览整段历史会话）、可选置顶桌面悬浮窗以及 PowerShell CLI。 |
| **双语界面与多语种音色** | 完整支持 `简体中文` 与 `English` 界面切换（`auto`、`zh-CN`、`en`），内置精选中文、英文、日文与韩语音色。 |

<details>
<summary>展开查看：5 项独立的朗读忽略过滤开关</summary>

所有过滤项均可在页内浮层、**Read Aloud** 侧边栏、桌面悬浮窗和命令行里独立开关：

| 过滤标签 | 配置字段 | 默认 | 过滤范围 |
| :--- | :--- | :---: | :--- |
| **代码块** | `skipCodeBlocks` | 开启 | 多行围栏代码块（替换为简短语音提示） |
| **哈希与代码** | `skipInlineTech` | 开启 | Git 提交哈希、UUID、十六进制色值、CSS 变量、命令行参数、函数调用 |
| **链接与路径** | `skipUrlsAndPaths` | 开启 | 原始 URL 与长目录路径（保留 Markdown 链接文字） |
| **括号内容** | `skipParentheticals` | 关闭 | `（...）` 与 `(...)` 内的补充说明 |
| **表格** | `skipTables` | 关闭 | 整段跳过 Markdown 表格，不再逐格朗读 |

此外，页面隐藏的无障碍标题（如 `助手回复`、`Assistant response`）会自动移除，不会在开头多念一遍。

</details>

---

## 为什么做它

> **为什么不直接用浏览器朗读插件或系统自带语音脚本？**
>
> Antigravity 是桌面 Electron 应用，浏览器扩展无法在每条回复旁挂载按钮，也无法感知回复结束与新提问打断。直接用脚本调 Windows 语音不仅每句都要冷启动 PowerShell，还会把 Git 哈希、CSS 变量、URL 和代码块一字不漏念出来。本插件通过常驻本地守护进程消除冷启动，在合成前过滤技术噪音，并在你发送下一条消息时立即中断播放。

> **为什么默认用微软 Edge 神经语音，而不是本地 Kokoro 模型？**
>
> Edge 神经语音免费、免下载、韵律最自然。本地 INT8 量化版 Kokoro 在短句上容易出现量化电流底噪，因此 Kokoro 改为可选下载（默认获取干净的 FP32 权重），离线兜底交给常驻 WinRT 进程驱动的 Windows OneCore（热合成约 12 ms）。

> **它会不会偷偷消耗我的 Gemini API 额度？**
>
> 不会。即使你的系统环境变量里配置了 `GEMINI_API_KEY` 或 `GOOGLE_API_KEY`，`auto` 模式也绝不会调用 `gemini`。只有在你手动把引擎切换为 `gemini` 时才会连接云端。

> **长回复会被半路截断，或者点停止后后台还在白跑吗？**
>
> 都不会。`maxChars` 默认为 `0`（不限制字数），底层采用最多提前 2 段的有界预取管线，长回复全程流畅播完；点**停止**或按 <kbd>Esc</kbd> 可在 50 ms 内中断并取消所有未合成队列。

---

## 快速开始

**环境要求：** Windows 10 或 Windows 11、Python 3.10+、Node.js 22+（均已加入 `PATH`）。

```powershell
git clone https://github.com/qingning0505/antigravity-read-aloud.git
cd antigravity-read-aloud
.\install.ps1
```

安装完成后重启或刷新 Antigravity（或在 **Plugins** 页面重新开关 **Read Aloud Studio**）：

- 点击每条回复**复制**键旁的圆形扬声器按钮，即可朗读或停止该条回复。
- 点击输入框模型选择器旁的扬声器下拉胶囊，即可切换引擎、音色、过滤项、语速、音高与界面语言，点外部或按 <kbd>Esc</kbd> 关闭。
- 从侧边栏 **+** 菜单或左侧导航打开 **Read Aloud**，可浏览整段对话记录或填写 Gemini Key。

> [!NOTE]
> 页内按钮依赖 Antigravity 本机调试端口（`DevToolsActivePort`）。未开启调试端口时，**Read Aloud** MCP 侧边栏、自动朗读 Hook、命令行和桌面悬浮窗依然完整可用。

<details>
<summary>可选：下载本地 Kokoro FP32 模型与命令行验证</summary>

将无电流声的 FP32 版 Kokoro-82M 中英双语模型（约 330 MB）下载到插件目录：

```powershell
.\install.ps1 -DownloadKokoro
```

通过命令行查看状态与调整过滤开关：

```powershell
$cli = "$env:USERPROFILE\.gemini\config\plugins\read-aloud\scripts\speak.py"
python $cli status
python $cli config --engine edge --speed 1.15 --skip-parens on --language auto
```

</details>

---

## 语音引擎一览

| 引擎 | 音色 | 费用 | 语速 | 音高 | 运行方式 |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **`edge`** *（默认）* | 微软神经语音（15+ 精选音色） | 免费 | SSML | SSML | 联网 · 瞬断自动重试 |
| **`onecore`** | Windows 本机 WinRT 语音 | 免费 | 原生 | 原生 | 离线 · 常驻进程（热合成 ~12 ms） |
| **`kokoro`** | Kokoro-82M（103 种中英双语音色） | 免费 | 原生 | — | 离线 · 可选下载 FP32 模型 |
| **`gemini`** | Gemini 3.8 Flash TTS 与 Flash-Lite TTS（30 音色） | Google AI Studio 计费 | 播放调速 | 风格指令 | 联网 · 仅手动切换生效 |
| **`google`** | Google Translate TTS（中、英、日、韩） | 免费 | 播放调速 | — | 联网 |
| **`sapi`** | 传统 Windows SAPI5 语音 | 免费 | SSML | SSML | 离线 |

> [!IMPORTANT]
> `gemini` 消耗你自己的 Google AI Studio `GEMINI_API_KEY` 云端按量额度，不消耗 Antigravity 客户端额度，`auto` 模式绝不自动扣费。

---

## 工作方式与安全边界

<details>
<summary>系统架构图（Mermaid）</summary>

```mermaid
flowchart LR
  UI["Antigravity 页内界面 (ui-inject.js)"] -->|CDP 绑定 + 随机 Nonce| SC["Sidecar (main.mjs)"]
  MCP["MCP 侧边栏 (app.html)"] -->|MCP stdio| MS["MCP 服务端 (server.mjs)"]
  HK["Hooks 与 CLI (speak.py)"] -->|本机回环 HTTP| DM["常驻守护进程 (tts_daemon.py)"]
  SC -->|X-RA-Token| DM
  MS -->|X-RA-Token| DM
  DM --> EN["语音内核 (tts_engine.py)"]
  EN --> PG["2 段有界预取 + MCI 播放"]
```

各层设计动机、升级自动回收旧进程与安全边界详解见 [docs/architecture.md](docs/architecture.md)。

</details>

### 隐私与卸载

- **零文件篡改：** 绝不修改 `app.asar` 或 Antigravity 安装目录。
- **最小本地读取：** 仅只读读取 `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript*.jsonl` 与 `%APPDATA%\Antigravity\DevToolsActivePort`。
- **安全加固：** 按连接 128 位随机 Nonce 鉴权、严格过滤第三方网页、`hmac.compare_digest` 校验、PowerShell 全程免拼接传参。
- **彻底卸载：** 在 **Plugins** 中停用 **Read Aloud Studio**，然后删除 `%USERPROFILE%\.gemini\config\plugins\read-aloud\`。

---

## 延伸文档

| 文档 | 内容说明 |
| :--- | :--- |
| [docs/configuration.md](docs/configuration.md) | `tts_config.json` 全部字段、CLI 参数与朗读过滤规则参考 |
| [docs/architecture.md](docs/architecture.md) | 架构决策、有界预取管线与安全边界原理解释 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 本地开发、MCP 面板打包、单元测试与 PR 清单 |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | 第三方开源软件、图标路径与模型许可声明 |
| [CHANGELOG.md](CHANGELOG.md) | 版本更新日志 |

基于 [MIT License](LICENSE) 开源。
