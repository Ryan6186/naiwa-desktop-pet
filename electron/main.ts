import fs from 'node:fs';
import path from 'node:path';
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  powerMonitor,
  protocol,
  screen,
  Tray,
} from 'electron';
import {
  buildProtocolResponseHeaders,
  isAllowedIpcSender,
  resolveProtocolFilePath,
  toWindowLocalCursor,
} from './windowGeometry';

type DesktopThemeMode = 'light' | 'sepia' | 'dark';

interface DesktopTrayState {
  visible: boolean;
  theme: DesktopThemeMode;
  soundEnabled: boolean;
  style: 'quiet' | 'lively';
  autoLaunch: boolean;
}

const APP_SCHEME = 'naiwa';
const APP_URL = `${APP_SCHEME}://app/`;
const CURSOR_POLL_MS = 33;

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const isSmokeTest =
  process.argv.includes('--smoke-test') || process.env.NAIWA_SMOKE_TEST === '1';

const hasSingleInstanceLock = isSmokeTest ? true : app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
}

const devUrl = process.env.VITE_DEV_SERVER_URL;
const allowedOrigin = devUrl ? new URL(devUrl).origin : `${APP_SCHEME}://app`;

let overlayWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let cursorTimer: ReturnType<typeof setInterval> | null = null;
let systemPaused = false;
let lastSentCursor: { x: number; y: number } | null = null;
let lastIgnoreState: boolean | null = null;

let trayState: DesktopTrayState = {
  visible: true,
  theme: 'light',
  soundEnabled: true,
  style: 'lively',
  autoLaunch: false,
};

function getDistRoot(): string {
  return path.resolve(__dirname, '..', 'dist');
}

function getTrayIcon(): Electron.NativeImage {
  const candidates = [
    path.resolve(__dirname, '..', 'build', 'tray@2x.png'),
    path.resolve(__dirname, '..', 'build', 'tray.png'),
    path.resolve(__dirname, '..', 'build', 'icon.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const img = nativeImage.createFromPath(candidate);
      if (!img.isEmpty()) {
        const size = process.platform === 'darwin' ? 18 : 16;
        return img.resize({ width: size, height: size, quality: 'best' });
      }
    }
  }
  return nativeImage.createEmpty();
}

function sendTrayCommand(cmd: { type: string; theme?: DesktopThemeMode }): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  overlayWindow.webContents.send('desktop:tray-command', cmd);
}

function ensureOverlayShownInactive(): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (!overlayWindow.isVisible()) {
    overlayWindow.showInactive();
  }
}

function focusOverlayForModal(): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  applyIgnoreMouse(false);
  overlayWindow.show();
  overlayWindow.focus();
}

function syncWindowToPrimaryWorkArea(): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const workArea = screen.getPrimaryDisplay().workArea;
  // Temporarily allow resize so Windows honors setBounds on display/DPI changes
  overlayWindow.setResizable(true);
  overlayWindow.setBounds(workArea, false);
  overlayWindow.setResizable(false);
  lastSentCursor = null;
}

function applyIgnoreMouse(ignore: boolean, forward = true): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (lastIgnoreState === ignore) return;
  lastIgnoreState = ignore;
  if (ignore) {
    overlayWindow.setIgnoreMouseEvents(true, { forward });
  } else {
    overlayWindow.setIgnoreMouseEvents(false);
  }
}

function rebuildTrayMenu(): void {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: trayState.visible ? '隐藏奶蛙' : '召唤奶蛙',
      click: () => {
        if (!trayState.visible) {
          ensureOverlayShownInactive();
        }
        sendTrayCommand({ type: 'toggle-visible' });
      },
    },
    {
      label: '重置位置到右下角',
      click: () => {
        ensureOverlayShownInactive();
        sendTrayCommand({ type: 'reset-position' });
      },
    },
    { type: 'separator' },
    {
      label: '外观主题',
      submenu: [
        {
          label: '浅色玻璃',
          type: 'radio',
          checked: trayState.theme === 'light',
          click: () => sendTrayCommand({ type: 'set-theme', theme: 'light' }),
        },
        {
          label: '护眼纸感',
          type: 'radio',
          checked: trayState.theme === 'sepia',
          click: () => sendTrayCommand({ type: 'set-theme', theme: 'sepia' }),
        },
        {
          label: '深邃暗夜',
          type: 'radio',
          checked: trayState.theme === 'dark',
          click: () => sendTrayCommand({ type: 'set-theme', theme: 'dark' }),
        },
      ],
    },
    {
      label: '雷霆笑声',
      type: 'checkbox',
      checked: trayState.soundEnabled,
      click: () => sendTrayCommand({ type: 'toggle-sound' }),
    },
    {
      label: trayState.style === 'lively' ? '切至静默陪读' : '切至活力互动',
      click: () => sendTrayCommand({ type: 'toggle-style' }),
    },
    { type: 'separator' },
    {
      label: '成长档案与诗签',
      click: () => {
        focusOverlayForModal();
        sendTrayCommand({ type: 'open-growth' });
      },
    },
    {
      label: '打开设置',
      click: () => {
        focusOverlayForModal();
        sendTrayCommand({ type: 'open-settings' });
      },
    },
    {
      label: '开机自动启动',
      type: 'checkbox',
      checked: trayState.autoLaunch,
      click: () => {
        const next = !trayState.autoLaunch;
        app.setLoginItemSettings({ openAtLogin: next });
        trayState.autoLaunch = app.getLoginItemSettings().openAtLogin;
        rebuildTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: '退出奶蛙桌宠',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setToolTip('奶蛙桌宠 · Naiwa Desktop Pet');
  tray.setContextMenu(menu);
}

function startGlobalCursorPoller(): void {
  if (cursorTimer) return;
  cursorTimer = setInterval(() => {
    if (
      systemPaused ||
      !trayState.visible ||
      !overlayWindow ||
      overlayWindow.isDestroyed() ||
      !overlayWindow.isVisible()
    ) {
      return;
    }
    try {
      const screenPt = screen.getCursorScreenPoint();
      const bounds = overlayWindow.getBounds();
      const local = toWindowLocalCursor(screenPt, bounds);
      if (
        lastSentCursor &&
        Math.hypot(local.x - lastSentCursor.x, local.y - lastSentCursor.y) < 2
      ) {
        return;
      }
      lastSentCursor = local;
      overlayWindow.webContents.send('desktop:cursor', local);
    } catch {
      // Ignore transient cursor query errors during display transitions
    }
  }, CURSOR_POLL_MS);
}

function registerAppProtocol(): void {
  const distRoot = getDistRoot();
  protocol.handle(APP_SCHEME, async (request) => {
    const resolved = resolveProtocolFilePath(distRoot, request.url);
    if (!resolved) {
      return new Response('Forbidden', { status: 403 });
    }
    try {
      const data = await fs.promises.readFile(resolved.filePath);
      return new Response(data, {
        status: 200,
        headers: buildProtocolResponseHeaders(resolved.mimeType, data.byteLength),
      });
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  });
}

function createOverlayWindow(): BrowserWindow {
  const workArea = screen.getPrimaryDisplay().workArea;

  const win = new BrowserWindow({
    x: workArea.x,
    y: workArea.y,
    width: workArea.width,
    height: workArea.height,
    transparent: true,
    frame: false,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  if (process.platform === 'darwin') {
    win.setAlwaysOnTop(true, 'floating', 1);
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } else {
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setSkipTaskbar(true);
  }

  win.setIgnoreMouseEvents(true, { forward: true });
  lastIgnoreState = true;

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedIpcSender(targetUrl, allowedOrigin)) {
      event.preventDefault();
    }
  });

  win.once('ready-to-show', () => {
    if (!isSmokeTest) {
      win.showInactive();
    }
  });

  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadURL(APP_URL);
  }

  win.on('closed', () => {
    overlayWindow = null;
  });

  return win;
}

if (hasSingleInstanceLock) {
  app.on('second-instance', () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      ensureOverlayShownInactive();
      sendTrayCommand({ type: 'show' });
    }
  });

  void app.whenReady().then(async () => {
    if (process.platform === 'darwin') {
      app.dock?.hide();
    }

    trayState.autoLaunch = app.getLoginItemSettings().openAtLogin;

    registerAppProtocol();
    overlayWindow = createOverlayWindow();

    tray = new Tray(getTrayIcon());
    rebuildTrayMenu();
    tray.on('click', () => {
      if (process.platform !== 'darwin') {
        ensureOverlayShownInactive();
        sendTrayCommand({ type: 'show' });
      }
    });

    ipcMain.on(
      'desktop:set-ignore-mouse',
      (event, payload: { ignore?: boolean; forward?: boolean }) => {
        if (!isAllowedIpcSender(event.senderFrame?.url, allowedOrigin)) return;
        applyIgnoreMouse(Boolean(payload?.ignore), payload?.forward !== false);
      },
    );

    ipcMain.on('desktop:focus-window', (event) => {
      if (!isAllowedIpcSender(event.senderFrame?.url, allowedOrigin)) return;
      if (!overlayWindow || overlayWindow.isDestroyed()) return;
      overlayWindow.focus();
    });

    ipcMain.on('desktop:sync-tray', (event, next: Partial<DesktopTrayState>) => {
      if (!isAllowedIpcSender(event.senderFrame?.url, allowedOrigin)) return;
      trayState = {
        visible: typeof next.visible === 'boolean' ? next.visible : trayState.visible,
        theme:
          next.theme === 'dark' || next.theme === 'sepia' || next.theme === 'light'
            ? next.theme
            : trayState.theme,
        soundEnabled:
          typeof next.soundEnabled === 'boolean' ? next.soundEnabled : trayState.soundEnabled,
        style: next.style === 'quiet' || next.style === 'lively' ? next.style : trayState.style,
        autoLaunch:
          typeof next.autoLaunch === 'boolean' ? next.autoLaunch : trayState.autoLaunch,
      };
      rebuildTrayMenu();
    });

    ipcMain.handle('desktop:get-auto-launch', (event) => {
      if (!isAllowedIpcSender(event.senderFrame?.url, allowedOrigin)) return false;
      return app.getLoginItemSettings().openAtLogin;
    });

    ipcMain.handle('desktop:set-auto-launch', (event, enabled: boolean) => {
      if (!isAllowedIpcSender(event.senderFrame?.url, allowedOrigin)) return false;
      app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
      const actual = app.getLoginItemSettings().openAtLogin;
      trayState.autoLaunch = actual;
      rebuildTrayMenu();
      return actual;
    });

    screen.on('display-metrics-changed', syncWindowToPrimaryWorkArea);
    screen.on('display-added', syncWindowToPrimaryWorkArea);
    screen.on('display-removed', syncWindowToPrimaryWorkArea);

    powerMonitor.on('suspend', () => {
      systemPaused = true;
    });
    powerMonitor.on('lock-screen', () => {
      systemPaused = true;
    });
    powerMonitor.on('resume', () => {
      systemPaused = false;
    });
    powerMonitor.on('unlock-screen', () => {
      systemPaused = false;
    });

    startGlobalCursorPoller();

    if (isSmokeTest && overlayWindow) {
      overlayWindow.webContents.once('did-finish-load', async () => {
        try {
          await new Promise((r) => setTimeout(r, 600));
          const report = await overlayWindow?.webContents.executeJavaScript(`
            (async () => {
              const pet = document.querySelector('[data-naiwa-pet="true"]');
              const mode = document.documentElement.dataset.desktopMode;
              const spriteResp = await fetch('/assets/pet/naifrog-sheet.webp');
              const audioResp = await fetch('/assets/pet/naifrog-laugh.mp3');
              return {
                ok: Boolean(pet) && mode === 'electron' && spriteResp.ok && audioResp.ok,
                hasPet: Boolean(pet),
                mode,
                spriteStatus: spriteResp.status,
                spriteBytes: (await spriteResp.arrayBuffer()).byteLength,
                audioStatus: audioResp.status,
                audioBytes: (await audioResp.arrayBuffer()).byteLength,
              };
            })()
          `);
          console.log('NAIWA_SMOKE_RESULT=' + JSON.stringify(report));
          app.exit(report && report.ok ? 0 : 1);
        } catch (err) {
          console.error('NAIWA_SMOKE_ERROR=', err);
          app.exit(1);
        }
      });
    }
  });

  app.on('before-quit', () => {
    if (cursorTimer) {
      clearInterval(cursorTimer);
      cursorTimer = null;
    }
    if (tray) {
      tray.destroy();
      tray = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
