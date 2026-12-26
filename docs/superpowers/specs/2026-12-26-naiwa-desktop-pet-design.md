# 奶蛙桌宠（Naiwa Desktop Pet）独立开源与双端安装包设计文档

- **日期**：2026-12-26
- **目标仓库名**：`naiwa-desktop-pet`（GitHub 账号 `Ryan6186`）
- **源码来源**：深学台 DeepStudy（`/Users/lindan/.gemini/antigravity/scratch/study-workbench`）
- **本地工作目录**：`/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet`（确认设计并初始化仓库后同步提交至 `docs/superpowers/specs/2026-12-26-naiwa-desktop-pet-design.md`）

---

## 1. 意图与背景（Intent & Why）

将「深学台」网页端中打磨完成的「奶蛙（奶娃 / Naifrog）」2D 实时互动桌宠完整独立提取出来，做成一款**纯离线、轻量化、无需账号与后端**的开源跨平台系统桌宠软件：
1. **完整保留深学台桌宠核心技术特色**：`apps/web/src/features/motivation/` 下全部 8 个核心桌宠模块及其动画、物理、音频、10 个待机动作与微缩布景道具层一字不缺。
2. **代码资产化与开源**：输出干净的独立源码仓库与源码 `.zip` 压缩包，合规开源到 GitHub（保留全部上游 MIT 归属声明）。
3. **双端傻瓜安装**：提供 macOS 与 Windows 用户下载即可直接安装的傻瓜安装包（优先双击安装包，另附命令行/AI 辅助安装指引作为补充）。

---

## 2. 目标、非目标与反目标（Goals / Non-Goals / Anti-Goals）

### Goals（必须达成）
1. **100% 保留全部 8 个核心桌宠模块与配套资源**：
   - `NaiwaDesktopPet.tsx`：统一 60fps 可见性感知弹簧物理与帧动画引擎、360° 16 方向眼神追踪（最短角指数平滑 + 3° 迟滞防抖）、拖拽速度惯性倾斜与软边缘橡皮筋回弹、自动轻巡逻步态、85ms 双层交叉淡化精灵栈、摸肚皮互动、气泡、+XP 浮标、Apple Liquid Glass 快捷菜单。
   - `naiwaIdleActions.ts`：全部 10 个定制待机动作（5 猎奇搞笑：`一滩蛙饼`、`雷霆捧腹`、`失重飘浮`、`灵魂出窍`、`甩面大师`；5 正式督学：`巡逻督查`、`专注法槌`、`批改判官`、`番茄哨兵`、`抽背小测`），完整 40 拍循环曲线与 620ms 跳出入场动画。
   - `NaiwaIdleActionOverlay.tsx`：10 个待机动作对应的暖色微缩布景（Warm Frosted Miniature Diorama）SVG 道具与粒子层，保持 `--naiwa-fx-cycle` / `--naiwa-fx-delay` / `--naiwa-scale` 相位同步与左右镜像防裁切。
   - `NaiwaIdleActionModule.tsx`：快捷菜单「待机动作」模组（经典默认 / 随机轮播 / 10 动作分组列表 + 触发方式/表现效果/待机说明卡）。
   - `NaiwaSizeControlModule.tsx`：快捷菜单「桌宠大小」模组（65%–165% 实时缩放、4 档预设、5% 步进微调、无障碍滑杆与安全边界约束）。
   - `naiwaAudio.ts`：专属「奶蛙雷霆笑声」Web Audio API 引擎（含 HTML5 `<audio>` 回退、3.8s 单调冷却、10ms/80ms 淡入淡出增益包络、静默/专注/隐藏自动静音与零报错兜底）。
   - `petBus.ts`：解耦事件总线（`emitPetEvent` / `subscribePetEvent` 及偏好、成长数据订阅）。
   - `types.ts` + 纯本地 `api.ts`：完整类型定义、缩放与待机动作归一化，以及纯本地 `localStorage` 状态持久化与离线激励引擎（完全移除对深学台 FastAPI `/v1/motivation/*` 的网络依赖）。
   - 完整配套：精灵图 `naifrog-sheet.webp`（11×8 RGBA）、音频 `naifrog-laugh.mp3`、`THIRD_PARTY_LICENSE.txt`、来自 `tokens.css` 的全部 `.ds-naiwa-*` / `.ds-liquid-glass-pill` / 浅色+护眼纸感+深色三套主题 CSS 规则、微声效反馈 `studyCraft.ts`、`uuid.ts`、`SonnerGlassToaster.tsx` 玻璃提示条，以及迁移后的 Vitest 单元测试。
2. **快捷菜单全功能离线可用（零死按钮）**：
   - **来句古诗**：内置从 `motivation_service.py` 提取的全部 48 首已核验励志古诗（6 场景 × 8 首），支持不重复切换与收藏。
   - **先试 5 分钟专注**：内置轻量级 5 分钟微专注倒计时器（显示奶蛙 `陪读中` 状态徽章 + 紧凑倒计时小胶囊，支持提前暂停/结束；专注时自动静默雷霆笑声，完成后奖励本地 XP 与零食）。
   - **投喂零食 & 成长养成**：本地复用深学台同款等级公式（每级所需 `100 + (level - 1) * 50` XP）与称号体系；首次启动自带 3 份零食，每日打开签到自动补充 1 份，完成 5 分钟专注补充 1 份，拍肚皮带冷却加少量 XP/心情。
   - **成长档案与诗签**：轻量级本地居中玻璃弹窗（展示等级/XP/心情/连续打卡天数/收藏诗签/每日诗签 SVG 导出，无后端依赖）。
   - **去设置**：轻量级本地玻璃设置弹窗（主题切换：浅色 / 护眼纸感 / 深色、开机自启开关、声音与互动风格、重置桌宠位置、恢复默认数据）。
   - **暂时隐藏**：隐藏悬浮桌宠并保留系统托盘常驻，随时从托盘一键召回（带撤销 Toast）。
3. **真正的系统级桌面宠物体验（macOS & Windows）**：
   - 全屏透明、无边框、始终置顶的悬浮层；空白区域完全鼠标穿透，鼠标悬停到奶蛙/气泡/菜单/弹窗时自动恢复交互。
   - 主进程定时获取系统全局光标坐标并传给渲染进程，使奶蛙在用户使用其他软件时依然可以 360° 眼神追随鼠标。
   - 系统托盘图标与菜单（显示/隐藏奶蛙、打开快捷菜单、重置到右下角、切浅/深/护眼主题、雷霆笑声开关、静默/活力切换、开机自启、退出）。
4. **三大交付物一次齐全**：
   - 干净独立的源码仓库并推送至 GitHub `https://github.com/Ryan6186/naiwa-desktop-pet`（含 MIT `LICENSE` 与 `THIRD_PARTY_LICENSE.txt`）。
   - 源码压缩包 `naiwa-desktop-pet-src-v1.0.0.zip`（排除 `node_modules`、`dist`、`release`、`.git`）。
   - 双端傻瓜安装包：本机实测编出 macOS Apple Silicon `.dmg`，并通过 GitHub Actions Release 工作流自动构建 macOS (`arm64` + `x64` `.dmg`) 与 Windows (`NSIS Setup .exe` + 免安装便携版 `.exe`) 挂到 GitHub Releases；配套 `README.md` 与 `INSTALL.md`（含未签名放行 1 步指引、一行终端安装脚本、以及可直接发给 AI 助手的自动安装提示词）。

### Non-Goals（明确不做）
- 不搬运深学台后端（FastAPI / SQLite / 账户登录 / 多端同步）、课程工作台、每日学习横幅（`DailyMotivationBanner`）、学科 30 秒热身刷题库或 AI 导师。
- 不购买 Apple Developer（\$99/年）或 Windows EV 代码签名证书，v1 以未签名开源包形式发布并透明告知首次打开方式。
- v1 不单独制作 Linux `.AppImage`/`.deb` 安装包（但保持源码结构对 Linux 兼容）。
- 不接入任何云端统计、遥测或广告。

### Anti-Goals（绝不能踩的红线）
- 绝不阉割 8 个核心模块中的任何机制（尤其是 10 个待机动作、SVG 道具层、65%–165% 缩放、360° 眼神追踪、60fps 弹簧物理、雷霆笑声）。
- 绝不能让透明窗口拦截用户正常桌面点击（任何空白区域必须保持穿透）。
- 绝不能在点击「暂时隐藏」或外接显示器拔插后导致桌宠丢失无法找回（托盘常驻 + 屏幕变化自动钳位回可见区域）。
- 绝不丢失或篡改 MIT 第三方素材版权归属声明。

---

## 3. 技术约束与前提（Constraints）

1. **本机工具链**：macOS Apple Silicon (`arm64`)，已安装 Node `v24.20.0`、pnpm `12.6.0`、Python 3、`gh` CLI；未安装 Rust/Cargo。
2. **GitHub 推送前置条件**：本机 `gh` 尚未登录任何 GitHub 账号，且无 SSH 密钥；代码与压缩包完成后，需要用户完成一次 `gh auth login`（或配置凭证）即可推送仓库并触发 GitHub Actions Release 构建。
3. **Electron 生产资源路径**：打包后页面通过 `file://` 加载，`naifrog-sheet.webp` 与 `naifrog-laugh.mp3` 不能硬编码根路径 `/assets/pet/...`（在 `file://` 下会指向系统盘根目录导致加载失败），必须使用相对路径 `./assets/pet/...` 配合 Vite `base: './'`（CSS 背景图与 JS 音频 URL 同步适配，确保 `vite dev`、网页静态预览、Electron 开发态与打包态 4 种环境全部加载正常）。
4. **未签名弹窗处理**：
   - macOS：首次打开 `.dmg` 拖入「应用程序」后，若提示“无法打开/已损坏”，提供 README 明确操作（系统设置→隐私与安全性→仍要打开，或终端一行 `xattr -cr "/Applications/奶蛙桌宠.app"`）以及可选的一行自动下载安装脚本。
   - Windows：SmartScreen 提示时点击「更多信息 → 仍要运行」；同时提供 NSIS 标准安装器与绿色免安装便携版 `.exe`。

---

## 4. 方案选型（Approaches）

| 方案 | 原理 | 优点 | 代价 / 风险 | 结论 |
|---|---|---|---|---|
| **方案一：Electron 透明置顶桌宠 + GitHub Actions 双端发包** | 复用全部 8 个 React/TS 模块，用 Electron 创建全屏透明无边框置顶窗 + `setIgnoreMouseEvents(true, { forward: true })` 动态穿透 + 主进程全局光标驱动眼神追踪 + 系统托盘；`electron-builder` 编 macOS `.dmg` 与 Windows `.exe` | 本机零新装工具链即可真机编译测试；macOS/Windows 对 Liquid Glass 毛玻璃、10 个 SVG 道具动画、鼠标穿透转发与 Web Audio 表现高度一致，还原度 100% | 安装包约 80–100 MB，常驻内存约 80–140 MB | **用户已选定** |
| **方案二：Tauri 2（Rust + 系统原生 WebView）** | 前端相同，外壳用 Rust + WKWebView/WebView2 + 轮询光标做穿透 | 安装包极小（~6–12 MB），内存占用低（~35–60 MB） | 本机未装 Rust；WKWebView/WebView2 透明穿透无原生 `forward` 事件且毛玻璃/音频策略跨端差异大，踩坑成本高 | 未采用 |
| **方案三：纯网页 / PWA** | 静态站点或浏览器安装为 PWA | 体积最小 | 无法透明悬浮在其他桌面软件之上，不符合系统桌宠体验 | 排除（但方案一源码仍保留 `pnpm dev` 纯网页预览能力） |

---

## 5. 用户已确定的核心决策

1. **产品定位**：轻量纯离线桌面版（去深学台后端/登录/课程），完整保留 `motivation/` 下 8 个桌宠核心模块作为核心特色。
2. **技术路线**：方案一（Electron 透明置顶桌宠 + GitHub Actions 双端自动发包）。
3. **仓库命名**：`naiwa-desktop-pet`（用户 GitHub 账号 `Ryan6186`）。
4. **安装包优先级**：优先提供 macOS `.dmg` 与 Windows `.exe` 下载后直接双击安装，并附带终端/AI 辅助安装方式作为补充。

---

## 6. 架构与实现设计（Architecture & Design）

### 6.1 仓库目录结构

```text
naiwa-desktop-pet/
├── .github/workflows/
│   ├── ci.yml                     # PR/Push 自动跑类型检查、Vitest 单元测试、Web 构建
│   └── release.yml                # 打 tag (v*) 自动构建 macOS arm64/x64 .dmg + Windows NSIS/Portable .exe + 源码 .zip 并发布到 GitHub Releases
├── electron/
│   ├── main.ts                    # 主进程：全屏透明置顶窗、动态穿透 IPC、全局光标轮询、系统托盘、单实例锁、多屏/分辨率变化适配、开机自启
│   ├── preload.ts                 # contextBridge 安全桥接 window.naiwaDesktop API
│   └── tsconfig.json              # 编译 electron/*.ts 到 dist-electron/
├── build/                         # electron-builder 图标资源（由 scripts/generate-icons.py 从精灵图裁剪生成）
│   ├── icon.icns                  # macOS 应用图标
│   ├── icon.ico                   # Windows 应用图标
│   ├── icon.png                   # 512x512 源图
│   └── trayTemplate.png           # 托盘图标（含 @2x，Windows 彩色 / macOS 清晰图标）
├── public/assets/pet/
│   ├── naifrog-sheet.webp         # 11×8 精灵图（原样保留）
│   ├── naifrog-laugh.mp3          # 雷霆笑声音频（原样保留）
│   └── THIRD_PARTY_LICENSE.txt    # 原样保留 MIT 版权归属
├── scripts/
│   ├── generate-icons.py          # 从 naifrog-sheet.webp (Row 0, Col 0) 生成 .png/.ico/.icns 与托盘图标
│   ├── package-source-zip.mjs     # 生成干净的源码压缩包 naiwa-desktop-pet-src-v<ver>.zip
│   ├── install-mac.sh             # macOS 可选一行终端安装脚本（拉取最新 Release .dmg、拷贝到 /Applications 并移除 quarantine）
│   └── install-win.ps1            # Windows 可选一行 PowerShell 安装脚本（拉取最新 Release Setup.exe 并启动）
├── src/
│   ├── main.tsx                   # React 入口（兼容 Electron 桌面模式与纯浏览器预览模式）
│   ├── App.tsx                    # 顶层外壳：托管桌宠状态、全局鼠标穿透命中管理、5 分钟微专注胶囊、轻量设置弹窗、轻量成长诗签弹窗、SonnerGlassToaster
│   ├── lib/
│   │   ├── studyCraft.ts          # 轻触玻璃音效与震动反馈
│   │   ├── uuid.ts                # RFC 9562 UUIDv7 生成器
│   │   └── desktopBridge.ts       # 统一封装 window.naiwaDesktop（在浏览器预览模式下自动降级为 no-op）
│   ├── components/
│   │   ├── SonnerGlassToaster.tsx # Liquid Glass 风格提示条
│   │   ├── LocalFocusPill.tsx     # 5 分钟微专注倒计时悬浮胶囊（支持暂停/继续/结束）
│   │   ├── LocalGrowthModal.tsx   # 轻量本地「成长档案与诗签」弹窗（等级、XP、心情、连击、收藏古诗、SVG 诗签导出）
│   │   └── LocalSettingsModal.tsx # 轻量本地「设置」弹窗（主题、开机自启、声音、互动风格、重置位置/数据）
│   ├── pet/                       # 完整提取的 8 个核心桌宠模块 + 离线本地引擎 + 48 首内置古诗
│   │   ├── NaiwaDesktopPet.tsx    # 核心模块 1：主组件与 60fps 物理/动画/眼神/巡逻/拖拽/菜单引擎（增加 Electron 全局光标监听桥接）
│   │   ├── naiwaIdleActions.ts    # 核心模块 2：10 个待机动作 40 拍曲线规范
│   │   ├── NaiwaIdleActionOverlay.tsx # 核心模块 3：10 个待机动作微缩布景 SVG 道具与粒子层
│   │   ├── NaiwaIdleActionModule.tsx  # 核心模块 4：待机动作快捷面板
│   │   ├── NaiwaSizeControlModule.tsx # 核心模块 5：65%–165% 桌宠大小调节面板
│   │   ├── naiwaAudio.ts          # 核心模块 6：雷霆笑声 Web Audio 引擎（路径改为相对 ./assets/pet/naifrog-laugh.mp3）
│   │   ├── petBus.ts              # 核心模块 7：事件总线
│   │   ├── types.ts               # 核心模块 8a：领域类型与缩放归一化
│   │   ├── api.ts                 # 核心模块 8b：纯本地 localStorage 持久化与离线激励/投喂/古诗/签到引擎
│   │   ├── poems.ts               # 内置 48 首核验经典古诗（提取自 motivation_service.py）
│   │   └── __tests__/             # 从深学台迁移的桌宠与待机动作单元测试 + 本地引擎单元测试
│   │       ├── idleActions.test.ts
│   │       ├── naiwaPet.test.ts
│   │       └── localEngine.test.ts
│   └── styles/
│       └── naiwa.css              # Tailwind v4 + 完整提取的浅色/护眼/深色 CSS 变量、.ds-liquid-glass-pill 与全部 .ds-naiwa-* / .ds-fx-* 规则
├── docs/superpowers/specs/        # 本文档归档副本
├── electron-builder.yml           # 双端打包配置（macOS dmg arm64/x64 + Windows NSIS/portable）
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── LICENSE                        # MIT License
├── THIRD_PARTY_LICENSE.txt        # 根目录冗余留存一份第三方 MIT 声明
├── README.md                      # 项目介绍、8 大核心特性、双端直接下载安装与开发运行指南
└── INSTALL.md                     # 面向非技术用户的傻瓜安装手册（含未签名放行图文步骤 + 一行脚本 + AI 辅助安装提示词）
```

### 6.2 Electron 透明置顶与点击穿透机制（核心关键路径）

1. **窗口形态**：
   - 使用主显示器工作区 `screen.getPrimaryDisplay().workArea`（`x, y, width, height`）创建单一全屏透明 `BrowserWindow`：
     - `transparent: true`、`frame: false`、`backgroundColor: '#00000000'`、`hasShadow: false`、`resizable: false`、`skipTaskbar: true`、`alwaysOnTop: true`、`focusable: true`。
   - macOS 额外调用：`win.setAlwaysOnTop(true, 'floating')`、`win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })`、`app.dock?.hide()`（纯托盘桌宠不占 Dock 栏）。
   - 监听 `screen.on('display-metrics-changed')` 与 `display-added`/`display-removed`：窗口自动同步新工作区尺寸，渲染进程通过 `resize` 事件自动将奶蛙钳位回安全边界内。
   - **默认实现决策（主显示器）**：v1 透明层覆盖主显示器工作区（避免双 4K 跨屏超大纹理导致显存暴涨），后续如有需求可在托盘增加“切换到指定屏幕”菜单项。
   - **音频自动解锁**：主进程启用 `app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')`，确保打包后雷霆笑声与轻触音效稳定可用，同时严格遵守 `naiwaAudio.ts` 的静音/静默/专注/隐藏守卫。
2. **无闪烁动态鼠标穿透（Click-Through）**：
   - 窗口启动后默认执行 `win.setIgnoreMouseEvents(true, { forward: true })`。
   - 渲染进程对所有可交互区域（奶蛙按钮、三点菜单按钮、气泡、弹出菜单、微专注胶囊、设置/成长弹窗、Sonner Toast）统一标记 `data-naiwa-interactive="true"`（或在全局 `pointermove` 上用 `document.elementsFromPoint(x, y)` 检测命中目标是否位于透明背景之上）。
   - **安全策略**：
     - 当任意模态弹窗（设置/成长档案）打开，或用户正在拖拽奶蛙（`dragging === true`）时，**锁定关闭穿透**（`setIgnoreMouseEvents(false)`），避免快速拖动鼠标甩出宠物边界导致丢指针。
     - 其余时刻，根据 `pointermove` 命中状态在 `ignore=true (forward: true)` 与 `ignore=false` 之间即时切换（带轻量状态去重，仅在状态变化时发送 IPC，不产生 IPC 风暴）。
     - **平台验证点**：在 macOS 上，`forward: true` 会将穿透态的 `mousemove` 转发给渲染进程；同时主进程已有一个低频全局光标轮询器（~30Hz，`screen.getCursorScreenPoint()`），当渲染进程收到全局光标且窗口处于忽略状态时，也可作为双保险检测光标是否进入交互元素边界盒（`getBoundingClientRect()`），彻底规避 Windows/macOS 在窗口失焦时 `forward` 事件偶发延迟的问题！
3. **全桌面 360° 眼神追踪**：
   - 主进程在窗口未隐藏且系统非休眠状态时，以 ~30fps 读取 `screen.getCursorScreenPoint()`，换算为相对窗口左上角的 `(clientX, clientY)`，仅在坐标变化 ≥ 2px 时通过 `desktop:cursor` 频道推送给渲染进程。
   - `NaiwaDesktopPet.tsx` 订阅该坐标流，直接写入 `motionRef.current.pointerClientX / pointerClientY / pointerLastMovedMs`，无缝复用原版最短角指数平滑 + 3° 迟滞的 16 方向眼神状态机——即使鼠标在其他 App 窗口里移动，奶蛙依然会跟着看你！
4. **单实例锁与系统托盘**：
   - 使用 `app.requestSingleInstanceLock()` 防止用户双击两次出现两只重叠桌宠；二次启动时唤醒已有桌宠并显示。
   - 系统托盘右键菜单提供：
     - 显示 / 隐藏奶蛙
     - 重置位置到屏幕右下角
     - 外观主题（浅色 / 护眼纸感 / 深色）
     - 雷霆笑声（开/关）
     - 互动风格（活力互动 / 静默陪读）
     - 开机自动启动（`app.setLoginItemSettings`）
     - 退出奶蛙桌宠
   - 点击托盘图标可快速显示/呼出桌宠。

### 6.3 离线本地引擎设计（替代深学台后端 `api.ts`）

- 所有数据存储在 `localStorage`（命名空间 `naiwa.pet.v1.*`）：
  - `prefs`：与原 `MotivationPreferences` 完全兼容（`pet_enabled`、`pet_sound_enabled`、`pet_style`、`pet_dock_x`、`pet_dock_y`、`pet_idle_action`、`pet_scale`）外加 `theme`（`'light' | 'sepia' | 'dark'`）。
  - `state`：本地成长档案（`total_xp`、`pet_mood`、`pet_snacks`、`streak_days`、`longest_streak`、`last_checkin_date`、`favorite_poem_ids`、`today_focus_minutes`、`total_focus_minutes`、`revision`）。
- 交互奖励规则（与深学台逻辑对齐）：
  - 首次初始化：`pet_mood = 82`、`pet_snacks = 3`、`total_xp = 0`（Lv.1 初见奶娃）。
  - 每日首次打开：自动更新连续陪伴天数（`streak_days`）并补充 1 份零食（上限 99）。
  - 摸肚皮（`pet_pat`）：带冷却加心情 +2、XP +3。
  - 投喂零食（`pet_feed`）：消耗 1 份零食，心情 +15（上限 100）、XP +20；零食为 0 时气泡提示完成一次 5 分钟微专注可补充。
  - 5 分钟微专注完成（`focus_complete`）：XP +30、心情 +10、零食 +1，并触发奶蛙 `focus:complete` 庆祝动画与气泡。
  - 换古诗（`nextPoem`）：从内置 48 首古诗中按不重复轮换返回；支持在成长弹窗中收藏/取消收藏并导出精美的今日学习诗签 SVG。

### 6.4 打包、压缩包与开源发布流水线

1. **源码压缩包**：
   - 运行 `pnpm package:zip`（`scripts/package-source-zip.mjs`）输出 `release/naiwa-desktop-pet-src-v1.0.0.zip`，只包含源码、静态资源、构建脚本、CI 配置、测试与文档，严格排除 `node_modules/`、`dist/`、`dist-electron/`、`release/`、`.git/`、`.DS_Store`。
2. **双端安装包**：
   - `electron-builder.yml` 配置：
     - `appId: io.github.ryan6186.naiwa-desktop-pet`
     - `productName: 奶蛙桌宠`（桌面/开始菜单/应用程序中显示中文名；Release 文件名显式使用 ASCII 模板 `Naiwa-Desktop-Pet-${version}-...`，保证下载链接与脚本跨平台无编码问题）
     - 仓库协议与可见性：开源公开仓库（`public`）+ MIT License，完整保留 `THIRD_PARTY_LICENSE.txt` 上游归属声明。
     - macOS：`target: dmg`（`arm64` + `x64`，因无原生 C++/Rust 模块，单个 `macos-latest` Runner 即可同时编出双架构），`category: public.app-category.utilities`，`identity: null`（显式无签名构建，避免无证书时 CI 失败）
     - Windows：`target: [nsis, portable]`（`x64`），NSIS 开启 `oneClick: false`、`allowToChangeInstallationDirectory: true`、`createDesktopShortcut: true`、`createStartMenuShortcut: true`
   - 本地立刻执行 `pnpm build:mac` 编译出本机可用的 `Naiwa-Desktop-Pet-1.0.0-arm64.dmg` 并做真机启动验证。
   - GitHub Actions `.github/workflows/release.yml`：推送 tag `v1.0.0` 时，并行在 `macos-latest`（编 `arm64` + `x64` `.dmg`）和 `windows-latest`（编 `Setup.exe` + `portable.exe`）构建，连同源码 `.zip` 自动上传至 GitHub Release 页面。
3. **傻瓜安装体验（三层覆盖）**：
   - **第一优先（直接下载安装）**：GitHub Releases 页面顶部的中文下载指引表——Mac 芯片选 `arm64.dmg`、Intel Mac 选 `x64.dmg`、Windows 选 `Setup.exe`（或免安装 `portable.exe`），并附清晰的 2 步首次放行说明。
   - **第二补充（一行命令自动装）**：README/INSTALL 提供 macOS `curl ... | bash`（自动下载对应架构 `.dmg`、安装至 `/Applications` 并解除 quarantine 提示）与 Windows PowerShell 一行安装命令。
   - **第三补充（AI 一键帮装）**：在 `INSTALL.md` 提供一段可直接复制给任意 AI 编程助手（Antigravity / Claude Code / Codex / Cursor）的简短提示词，由用户的 AI 自动检测系统架构、下载并完成安装。

---

## 7. 交由实现阶段自行决定的细节（Left to the Builder）

- `localStorage` 键名版本迁移与异常处理细节。
- 系统托盘右键菜单项的具体分组顺序、分隔线与快捷键（如是否加全局快捷键）。
- 图标裁剪边距与透明度抗锯齿微调（以 Row 0 Col 0 精灵帧清晰居中为准）。
- `LocalFocusPill`、`LocalGrowthModal`、`LocalSettingsModal` 的内部组件拆分与 Tailwind 类名组织（保持与现有 Apple Liquid Glass 视觉语言统一）。
- Vitest 测试环境（jsdom / mock AudioContext / mock `desktopBridge`）的具体夹具实现。

---

## 8. 验证与验收标准（Verification Criteria）

1. **自动化测试**：`pnpm typecheck` 与 `pnpm test` 100% 通过（覆盖 10 个待机动作 40 拍闭合曲线、360° 眼神追踪与迟滞、弹簧物理、缩放边界钳位、雷霆笑声冷却与静音守卫、隐藏与撤销、本地成长/投喂/古诗引擎）。
2. **Web 与 Electron 构建**：`pnpm build`（前端 + Electron 主进程/预加载脚本）零报错；且 `pnpm preview` 下可在纯浏览器中正常预览互动。
3. **本机真机打包与冒烟验证**：`pnpm build:mac` 成功产出 `.dmg`；实际启动打包后的 `.app` 验证无报错、精灵图与音频资源正确加载、窗口透明置顶且托盘注册正常。
4. **源码压缩包校验**：`pnpm package:zip` 产出 `.zip`，解压检查不包含 `node_modules` / `.git` / 构建缓存，且在新目录 `pnpm install && pnpm test && pnpm build` 可独立复现。
5. **GitHub 开源与双端 Release**：用户完成 GitHub 授权后，成功创建公开仓库 `https://github.com/Ryan6186/naiwa-desktop-pet`、推送源码与 `v1.0.0` tag，并确认 GitHub Actions 双端构建成功生成 macOS + Windows 安装包。
