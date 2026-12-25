# CraftC Pro

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/wjywjy074017/craftc-pro)](https://github.com/wjywjy074017/craftc-pro/releases/latest)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows-0078D6.svg)](#系统要求)
[![Electron](https://img.shields.io/badge/Electron-37-47848F.svg)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)

CraftC Pro 是一个面向 Windows 的本地多语言桌面 IDE，支持 C、C++、Java 和 Python 的编辑、编译、运行、调试与 AI 辅助。项目使用 Electron + React + TypeScript 构建，代码编辑和程序运行都在本机完成，不依赖云端 IDE。

> 2026-12-25：同一套源码也可构建为四款**专属版**：CraftC C、CraftC C++、CraftC Java、CraftC Python。每款只面向一种语言（专属工作台、按语言裁剪的运行时、定制的 AI 规则），保留全部 AI 助手能力，并采用低饱和 Claude 风格界面。构建方式：`powershell -NoProfile -ExecutionPolicy Bypass -File scripts\package-windows.ps1 -Architecture x64 -Product c -CompressionLevel 9`（`-Product` 可取 `c` / `cpp` / `java` / `python`；不带该参数仍构建完整多语言版）。产品定义见 `products.json`。

## 下载安装

国内网络可直接访问 [CraftC Pro 下载页（GitHub Pages）](https://wjywjy074017.github.io/craftc-pro/)，无需代理即可查看更新内容并使用镜像下载。

从 [GitHub Releases](https://github.com/wjywjy074017/craftc-pro/releases/latest) 下载最新 Windows x64 安装包：

- [CraftC-Pro-0.5.8-Setup-x64.exe](https://github.com/wjywjy074017/craftc-pro/releases/download/v0.5.8/CraftC-Pro-0.5.8-Setup-x64.exe)
- [SHA256SUMS.txt](https://github.com/wjywjy074017/craftc-pro/releases/download/v0.5.8/SHA256SUMS.txt)
- [安装说明](https://github.com/wjywjy074017/craftc-pro/releases/download/v0.5.8/INSTALL-zh-CN.txt)

安装包已内置 GCC/G++、OpenJDK、CPython、clangd、Pyright 和 JDT LS，无需单独安装编译环境。安装包使用本地开发证书签名，首次运行可能出现 Windows SmartScreen 提示，请先核对 SHA-256。

![语言首页](artifacts/language-home.png)

| AI 助手随语言变色 | C/C++ 调试面板 |
| --- | --- |
| ![AI 助手](artifacts/language-ai-color.png) | ![调试面板](artifacts/debug-compact.png) |

## 功能特性

- **多语言工程**：C、C++、Java、Python 四语言首页与模板，支持多级文件树、多标签编辑、新建/重命名/删除、原子保存和内容哈希跳过。
- **编译器与运行**：内置 MinGW-w64 GCC/G++ 16.2.0、精简 OpenJDK 17.0.20.1（含 `javac`）和 CPython 3.12.10；支持 C/C++ 多源文件自动链接、Java 依赖源码发现和每次运行前清理旧构建。
- **终端体验**：Xterm.js + Windows ConPTY 字符级交互终端，支持终端高度拖拽、Python 持久 REPL、中文输入和 Ctrl+C。
- **语言服务**：Monaco Editor 接入 clangd 23.1.0、Pyright 1.1.414 和 Eclipse JDT LS 1.64.0，提供语义诊断、补全、悬浮提示和定义跳转。
- **C/C++ 调试**：基于内置 GDB 18.1 的 MI2 调试会话，支持图形化断点、启动/继续、单步跳过/进入/跳出、调用栈、局部变量、监视表达式和 MI 命令控制台。
- **AI 助手**：兼容 OpenAI Chat Completions 接口，默认指向 DeepSeek；支持流式输出、取消请求、多轮上下文、跨语言多文件生成、Diff 预览、快照与原子应用、Token 用量和本地响应缓存。
- **应用内更新**：启动后自动检查 GitHub Pages 更新清单，支持国内镜像下载、自动切换线路、SHA-256 校验、一键安装重启、后台下载与版本跳过。
- **安全存储**：API Key 通过 Electron `safeStorage` 使用系统安全存储加密保存，仓库中不包含任何真实密钥；AI 请求只发送到你配置的服务地址。
- **界面与主题**：跟随系统、白天、黑夜三档主题，覆盖编辑器、终端和 AI 面板；支持 360px 起的窄屏/触控响应式布局。

## 技术栈

- Electron 37、React 19、TypeScript 5.9、Vite 7
- Monaco Editor、Xterm.js、node-pty
- clangd、Pyright、Eclipse JDT LS、GDB MI2
- Vitest

## 系统要求

- Windows 10/11 x64（ARM64 安装包构建见下文）
- 开发环境：Node.js 20+（建议 22 LTS）、pnpm 10+、Git
- 安装包运行不要求系统预装 GCC、JDK、Python 或 LSP

## 快速开始

```powershell
pnpm install
pnpm dev
```

常用命令：

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动 Vite 与 Electron 开发环境 |
| `pnpm typecheck` | 运行 TypeScript 类型检查 |
| `pnpm test` | 运行 Vitest 单元测试 |
| `pnpm build` | 类型检查并构建渲染层与主进程产物 |
| `pnpm package` | 构建 Windows x64 NSIS 安装包 |
| `pnpm package:arm64` | 构建 Windows ARM64 NSIS 安装包 |
| `pnpm package:max` | 以最高压缩级别（-mx=9）构建，体积最小但耗时最长 |
| `pnpm package:quick` | 跳过 tsc/vite 构建，仅重新打包 |
| `pnpm package:store` | 不压缩并关闭差分信息，最快，安装包接近 win-unpacked 大小，仅本地测试用 |
| `pnpm install:local` | 用最新安装包覆盖本机已安装版本 |

`pnpm package` 默认使用国内 Electron 镜像，输出位于 `release/`，免安装目录位于 `release/win-unpacked/`。

打包速度：内置运行时约 1.1GB，原先 7za 使用 `-mx=9` 单线程压缩非常耗时。`package-windows.ps1` 的 `-CompressionLevel` 参数默认为 `3`（速度约为 `9` 的 3 倍，体积约 +4%～8%）；发布最小安装包时用 `-CompressionLevel 9`（即 `pnpm package:max`）；只重新打包不改代码时可加 `-SkipBuild`（即 `pnpm package:quick`）；`-CompressionLevel 0` 使用不压缩模式（即 `pnpm package:store`），会同时关闭差分更新信息，速度最快但安装包接近 `win-unpacked` 大小，仅建议本地测试。

### 签名

本地测试可先生成仅当前用户信任的开发证书：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/create-dev-cert.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sign-release.ps1 -RequireTrustedPublisher
```

本地自签名只适合本机测试；对外分发应使用受信任的 CA 代码签名证书。

## 运行时准备

运行时体积较大，不随源码仓库提交（`runtime/` 仅保留来源说明 `runtime/SOURCES.md` 与 PTY 启动器源码）。应用会优先使用 `runtime/` 下的内置工具链，找不到时回退到系统 `PATH` 或设置中的自定义路径。

LSP 运行时可通过脚本下载并校验 SHA-256：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/prepare-lsp-runtimes.ps1
```

该脚本会准备 clangd、JDT LS 和 JRE 25 到 `runtime/lsp/`。MinGW-w64、OpenJDK 17 与 CPython 需按 [`runtime/SOURCES.md`](runtime/SOURCES.md) 中的版本和上游地址自行准备，目录约定如下：

```text
runtime/
  mingw64/w64devkit/bin/gcc.exe
  mingw64/w64devkit/bin/g++.exe
  mingw64/w64devkit/bin/gdb.exe
  jdk/bin/java.exe
  jdk/bin/javac.exe
  python/python.exe
  python/python312.zip
  lsp/clangd/bin/clangd.exe
  lsp/jdtls/
  lsp/jre25/bin/java.exe
  launcher/craftc_pty_launcher.exe
```

PTY 启动器可从仓库源码重新编译：

```powershell
runtime\mingw64\w64devkit\bin\gcc.exe runtime\launcher\craftc_pty_launcher.c -O2 -municode -o runtime\launcher\craftc_pty_launcher.exe
```

完整运行时版本、下载地址、校验值和许可证见 [`runtime/SOURCES.md`](runtime/SOURCES.md)。

## 项目结构

```text
src/                 React 渲染层、编辑器、终端、AI 面板与调试界面
electron/            Electron 主进程、preload、语言引擎、LSP、调试与 AI 服务
shared/              主进程与渲染层共享类型
tests/               Vitest 单元测试与 Electron 端到端验证脚本
scripts/             打包、签名、安装升级与 LSP 运行时准备脚本
runtime/launcher/    ConPTY 启动器 C 源码
runtime/SOURCES.md   内置运行时来源与许可证说明
build/               应用图标与第三方组件声明
artifacts/           README 截图
docs/                验收记录
```

## 测试与验收

```powershell
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test` 在缺少 `runtime/` 时会自动跳过依赖内置工具链的集成测试；完整运行需要先按上文准备运行时。

端到端验收步骤见 [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md)，版本变更记录见 [`CHANGELOG.md`](CHANGELOG.md)。

## 第三方组件

安装包会分发 Electron、MinGW-w64/w64devkit、Eclipse Temurin OpenJDK/JRE、CPython、clangd、Pyright、Eclipse JDT LS、node-pty、Monaco Editor 等第三方组件。各组件的许可证和上游地址见 [`build/THIRD-PARTY-NOTICES.txt`](build/THIRD-PARTY-NOTICES.txt) 与 [`runtime/SOURCES.md`](runtime/SOURCES.md)。这些第三方组件适用其各自的许可证，不因本项目使用 MIT 许可证而改变。

## 参与贡献

欢迎提交 Issue 和 Pull Request。提交前请先运行 `pnpm typecheck` 与 `pnpm test`，不要提交 `runtime/` 二进制、`release/` 产物、API Key 或任何本机私密配置。更多说明见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

## 许可证

本项目自有源码采用 [MIT License](LICENSE) 开源。
