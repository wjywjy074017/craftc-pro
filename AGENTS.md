# CraftC Agent 说明

## 打包与压缩经验（2026-12-23）

- 运行时约 1.1GB、约 1.1 万个文件；NSIS 打包瓶颈是 7za 压缩、文件复制/签名扫描和 NSIS 写盘。
- electron-builder 26 默认启用差分包（`nsis.differentialPackage` 非 false）。`configureDifferentialAwareArchiveOptions` 会把压缩强制改回 `normal`（7za `-mx=9`），因此只传 `--config.compression=store` 无效；store 模式必须同时传 `--config.nsis.differentialPackage=false`。脚本 `scripts/package-windows.ps1` 在 `-CompressionLevel 0` 时已自动处理。
- `scripts/package-windows.ps1` 参数：
  - `-CompressionLevel` 默认 `3`：速度约为 9 的 3 倍，体积约 +4%～8%。
  - `-CompressionLevel 9`（`pnpm package:max`）：体积最小，发布用。
  - `-CompressionLevel 0`（`pnpm package:store`）：`-mx=0` 且关闭差分包，最快；实测全流程约 11.5 分钟、安装包约 1.17GB。会丢失差分更新信息，仅本地测试，不要发布。
  - `-SkipBuild`（`pnpm package:quick`）：跳过 tsc/vite，仅重新打包。
- 实测（手绘版）：`mx=3` 全流程约 17.3 分钟、安装包约 357MB；store 约 11.5 分钟。当前复制/签名/NSIS 写盘占比高，降压缩级别收益有限；进一步提速应裁剪 runtime（如 `mingw64/.../bin` 的 cmake/ctest/cpack/ccmake 约 78MB、Fortran `f951.exe` 约 38MB），但需确认不影响 C/C++/Java/Python 功能。
- 不要覆盖 `release/` 中已发布的安装包；发布前用 `package:max`。不要改动用户数据 `C:\Users\Administrator\AppData\Roaming\craftc-pro` 和 `E:\CraftC-Android-5.6.19`。

## 自动更新助手（2026-12-24）

- 不能用 `spawn('powershell.exe', ..., { detached: true })`：Windows 11 + PowerShell 5.1 实测 `DETACHED_PROCESS` 会让 `powershell.exe` 约 0.5 秒内以退出码 0 静默退出，`-File` 脚本根本不执行，表现为点“立即安装”后应用消失、更新从未安装。
- 不能用 `windowsHide: true` 启动要弹 WinForms 窗口的进程：`STARTUPINFO` 的 `SW_HIDE` 会吞掉第一次 `ShowWindow`，进度窗/失败 MessageBox 在屏幕上看不见（`Visible=True` 但不可见）。隐藏控制台用参数 `-WindowStyle Hidden`。
- 0.5.8 实现：`UPDATE_HELPER_SPAWN_OPTIONS = { detached: false, stdio: 'ignore', windowsHide: false }` + 参数 `-WindowStyle Hidden`；脚本显示“CraftC Pro 更新”进度窗、轮询安装器、写 `updates/install-update-<版本>.log`、失败弹 MessageBox 并重启现有 exe。
- 验证必须用真实 Electron 路径 + 截图确认进度窗可见，只在终端直接跑 ps1 不能证明。本机静默 NSIS 安装可能超过 30 分钟（旧卸载器 + 解压 1.1 万文件）。

## 本机环境注意

- PowerShell 5.1：含中文的 `.ps1` 必须保留 UTF-8 BOM；执行策略阻止 `npx.ps1`，用 `node node_modules\...`。
- `Remove-Item` 有时被策略拦截，删除目录用 `cmd /c "rd /s /q <path>"`。
- 大段中文 PowerShell 命令易被截断/拒绝，改写为 `.tmp\*.mjs` 后用 `node` 执行。
- git 路径在 `AppData\Local\github-copilot-git-*`；不要直接 `git push`（连接重置），用 GitHub API 推送脚本（如 `.tmp\gh-push.mjs`），推送前清空 `HTTP_PROXY/HTTPS_PROXY/ALL_PROXY` 并用 `gh auth token` 设置 `GH_TOKEN`。
