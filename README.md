# 奶蛙桌宠（Naiwa Desktop Pet）

> 从「深学台」完整独立提取的轻量级、纯离线、跨平台透明置顶 2D 实时互动桌宠（macOS & Windows）。

## 核心特色（8 大模块完整保留）

1. **60fps 弹簧物理与帧动画引擎（`NaiwaDesktopPet.tsx`）**：脚底锚定弹簧挤压回弹、85ms 双层交叉淡化精灵帧、拖拽速度惯性倾斜与软边缘橡皮筋回弹、自动轻巡逻步态、摸肚皮互动与 Apple Liquid Glass 快捷菜单。
2. **全桌面 360° 16 方向眼神追踪**：Electron 主进程低频同步全局光标坐标，配最短角指数平滑 + 3° 扇区迟滞防抖，使用其他软件时奶蛙也会实时盯着你的鼠标看。
3. **10 个定制待机动作 + 40 拍闭合运动曲线（`naiwaIdleActions.ts`）**：
   - **5 个猎奇搞笑待机**：一滩蛙饼、雷霆捧腹、失重飘浮、灵魂出窍、甩面大师。
   - **5 个正式督学待机**：巡逻督查、专注法槌、批改判官、番茄哨兵、抽背小测。
   - 每个动作均带 620ms 跳出入场动画、经典默认与随机轮播模式。
4. **微缩布景 SVG 道具与粒子层（`NaiwaIdleActionOverlay.tsx`）**：为全部 10 个待机动作定制暖色磨砂微缩布景（黄油光晕、黑板教鞭、番茄计时哨、法槌、激光扫描锥等），与帧动画严格同步相位并按屏幕左右边缘自动镜像防裁切。
5. **待机动作说明与切换模组（`NaiwaIdleActionModule.tsx`）**：三点菜单内直接浏览、点选跳出演示，并查看每个动作的触发方式、表现效果与待机机制。
6. **65%–165% 实时缩放模组（`NaiwaSizeControlModule.tsx`）**：4 档快捷预设（小巧/标准/加大/特大）+ 5% 步进微调 + 无障碍滑杆，缩放时自动防越界。
7. **奶蛙专属雷霆笑声 Web Audio 引擎（`naiwaAudio.ts`）**：共享 `AudioContext` 缓存解码 + HTML5 `<audio>` 回退、10ms/80ms 淡入淡出包络、3.8s 冷却，在专注/静默模式或切后台时自动静音（图书馆安全）。
8. **纯本地离线陪伴与事件总线（`petBus.ts` + `types.ts` + `api.ts`）**：内置 48 首核验经典励志古诗、5 分钟微专注倒计时、喂零食心情/XP 升级成长档案与今日诗签 SVG 导出，零账号、零联网、零遥测。

---

## 傻瓜一键安装（macOS & Windows）

### 方式一：直接下载安装包（推荐）

前往 [GitHub Releases](https://github.com/Ryan6186/naiwa-desktop-pet/releases/latest) 按系统下载：

- **macOS（M1/M2/M3/M4 芯片）**：下载 `Naiwa-Desktop-Pet-*-arm64.dmg` → 双击把「奶蛙桌宠」拖进 `Applications`
- **macOS（Intel 芯片）**：下载 `Naiwa-Desktop-Pet-*-x64.dmg` → 双击拖进 `Applications`
- **Windows（安装向导版）**：下载 `Naiwa-Desktop-Pet-Setup-*.exe` → 双击下一步完成安装
- **Windows（绿色便携版）**：下载 `Naiwa-Desktop-Pet-*-portable.exe` → 免安装双击即用

> **首次打开安全提示**：本项目为个人免费开源软件，未购买付费商业代码签名证书。
> - **macOS** 若提示“无法验证开发者 / 已损坏”，前往 `系统设置 → 隐私与安全性 → 仍要打开`，或在终端执行 `xattr -cr "/Applications/奶蛙桌宠.app"`。
> - **Windows** 若弹出 SmartScreen 提示，点击「更多信息 → 仍要运行」。

### 方式二：终端一行自动安装（macOS 自动解除未签名拦截）

**macOS 终端**：
```bash
curl -fsSL https://raw.githubusercontent.com/Ryan6186/naiwa-desktop-pet/main/scripts/install-mac.sh | bash
```

**Windows PowerShell**：
```powershell
irm https://raw.githubusercontent.com/Ryan6186/naiwa-desktop-pet/main/scripts/install-win.ps1 | iex
```

### 方式三：让你的 AI 助手一键帮装

详细步骤与可直接复制给 AI 的提示词见 [INSTALL.md](./INSTALL.md)。

---

## 使用说明

- **左键点击肚皮**：触发摸肚皮互动 + 雷霆笑声 + 随机鼓励气泡
- **左键拖拽**：将奶蛙放到屏幕任意位置（带惯性倾斜与角落软回弹）
- **右键点击 / 点击右上角 `···` 按钮**：打开 Apple Liquid Glass 快捷菜单（古诗、5 分钟微专注、投喂零食、10 个待机动作、桌宠大小、雷霆笑声静音、静默/活力切换、成长档案、设置、暂时隐藏）
- **系统托盘图标**（macOS 顶部菜单栏 / Windows 右下角托盘）：随时隐藏/召唤奶蛙、重置回右下角、切换浅色/护眼/深色主题、开关开机自启或退出

---

## 开发者本地运行与打包

需要 Node.js >= 20 与 pnpm：

```bash
pnpm install

# 纯浏览器预览模式
pnpm dev

# 桌面透明置顶悬浮模式（Electron 开发态）
pnpm dev:desktop

# 运行全部类型检查与单元测试
pnpm typecheck && pnpm test

# 打源码压缩包（输出到 release/naiwa-desktop-pet-src-v*.zip）
pnpm package:zip

# 本机编译 macOS / Windows 安装包
pnpm build:mac      # Apple Silicon .dmg
pnpm build:mac:all  # Apple Silicon + Intel .dmg
pnpm build:win      # Windows NSIS Setup + Portable .exe
```

---

## 开源协议与致谢（MIT License）

本项目源码采用 [MIT License](./LICENSE) 开源。第三方素材归属声明完整保留于 [THIRD_PARTY_LICENSE.txt](./THIRD_PARTY_LICENSE.txt)：

- **2D 精灵图**：[timerring/codex-pet-naiwa](https://github.com/timerring/codex-pet-naiwa)（MIT License）
- **动画状态网格协议参考**：[crafter-station/petdex](https://github.com/crafter-station/petdex)（MIT License）
- **雷霆笑声音频**：[mosterpath/pet-nailong](https://github.com/mosterpath/pet-nailong)（MIT License）
