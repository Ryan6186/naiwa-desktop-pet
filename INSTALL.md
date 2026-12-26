# 奶蛙桌宠傻瓜安装指南（macOS & Windows）

> 零编程基础也能 1 分钟装好。下载完就能在电脑桌面上看到透明悬浮的奶蛙！

---

## 一、macOS 安装（优先推荐）

### 方法 A：直接下载 `.dmg` 安装
1. 打开 [Releases 最新版本页面](https://github.com/Ryan6186/naiwa-desktop-pet/releases/latest)。
2. 选对应芯片的安装包（点左上角  →「关于本机」可查看芯片）：
   - **Apple M1 / M2 / M3 / M4**：下载 `Naiwa-Desktop-Pet-*-arm64.dmg`
   - **Intel 芯片**：下载 `Naiwa-Desktop-Pet-*-x64.dmg`
3. 双击下载好的 `.dmg`，把 **奶蛙桌宠** 图标拖进右侧 **Applications（应用程序）** 文件夹。
4. 在「应用程序」或启动台双击打开「奶蛙桌宠」。

#### 首次打开遇到“无法验证开发者 / 已损坏”怎么办？
开源免费软件没有付费 Apple 商业签名证书，macOS 首次会拦截，用下面任意一种方法放行即可（只需操作一次）：
- **图形界面放行**：点弹窗的「完成/取消」→ 打开 `系统设置 → 隐私与安全性` → 向下滑找到“已阻止使用‘奶蛙桌宠’”→ 点击 **仍要打开**。
- **终端一键放行**（复制粘贴后回车）：
  ```bash
  xattr -cr "/Applications/奶蛙桌宠.app" && open "/Applications/奶蛙桌宠.app"
  ```

### 方法 B：终端一行全自动安装（自动下载 + 放行 + 启动）
打开「终端（Terminal）」，复制下面这行回车即可：
```bash
curl -fsSL https://raw.githubusercontent.com/Ryan6186/naiwa-desktop-pet/main/scripts/install-mac.sh | bash
```

---

## 二、Windows 安装（优先推荐）

### 方法 A：直接下载安装版或便携版
1. 打开 [Releases 最新版本页面](https://github.com/Ryan6186/naiwa-desktop-pet/releases/latest)。
2. 二选一：
   - **标准安装版（推荐）**：下载 `Naiwa-Desktop-Pet-Setup-*.exe`，双击按向导「下一步」完成安装，会自动生成桌面快捷方式。
   - **免安装绿色版**：下载 `Naiwa-Desktop-Pet-*-portable.exe`，放任意文件夹双击直接运行。

#### 首次打开弹出 Windows SmartScreen 蓝色保护框怎么办？
点击弹窗里的 **「更多信息」** → 再点击 **「仍要运行」** 即可正常安装/启动。

### 方法 B：PowerShell 一行自动下载启动
右键开始菜单打开 **终端 / PowerShell**，复制下面一行回车：
```powershell
irm https://raw.githubusercontent.com/Ryan6186/naiwa-desktop-pet/main/scripts/install-win.ps1 | iex
```

---

## 三、用 AI 助手一键帮我安装

如果你正在使用任意 AI 桌面/终端助手（如 Antigravity、Claude Code、Codex、Cursor 等），直接复制下面这段话发给它：

```text
请帮我安装开源桌面宠物「奶蛙桌宠」（GitHub 仓库：Ryan6186/naiwa-desktop-pet）：
1. 检测我当前电脑的操作系统（macOS arm64 / macOS x64 / Windows x64）；
2. 从 https://github.com/Ryan6186/naiwa-desktop-pet/releases/latest 下载对应的安装包；
3. macOS 请挂载 dmg 复制「奶蛙桌宠.app」到 /Applications，执行 xattr -cr "/Applications/奶蛙桌宠.app" 解除隔离标记后直接启动；Windows 请下载 Setup.exe 或 portable.exe 并帮我启动。
```

---

## 常见问题

- **点「暂时隐藏」后奶蛙不见了怎么找回来？**
  点击系统托盘的奶蛙小图标（macOS 在屏幕右上角菜单栏，Windows 在右下角任务栏托盘），选择「召唤奶蛙」即可。
- **在图书馆 / 办公室怕突然发出雷霆笑声？**
  右键奶蛙（或点托盘图标）即可一键关闭「雷霆笑声」或切至「静默陪读」模式；专注倒计时期间也会自动静音。
- **如何彻底卸载？**
  - macOS：从菜单栏托盘退出奶蛙，把 `/Applications/奶蛙桌宠.app` 移到废纸篓即可。
  - Windows：在「设置 → 应用」中卸载「奶蛙桌宠」（绿色版直接删除 `.exe` 即可）。
