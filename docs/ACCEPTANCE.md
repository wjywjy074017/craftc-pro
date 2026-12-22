# CraftC Pro 验收记录

## 自动化测试

- UTF-8 跨 Buffer 边界解码
- GB18030 回退
- AI Markdown 语言标记校验
- AI 补丁静态检查
- AI 预览阶段不写盘
- AI 确认后快照、原子应用和 Diff
- 工程路径穿越拦截
- MD5/哈希相同内容跳过写盘
- 中文及空格路径下的 C、C++、Python、Java 编译运行
- 快照排除内部构建目录

运行：

```powershell
pnpm test
```

## 桌面端到端验证

从活动 Tab 依次运行：

- `main.c`
- `main.cpp`
- `main.py`
- `Main.java`

验证结果写入 Xterm 终端，且渲染进程无控制台错误。

## 发布验证

必须从 `release/win-unpacked/CraftC Pro.exe` 再次执行上述四语言测试，确保资源路径和 asar 打包没有破坏运行时探测。
