import { contextBridge, ipcRenderer } from 'electron';

export interface DesktopCursorPoint {
  x: number;
  y: number;
}

export interface DesktopTrayState {
  visible: boolean;
  theme: 'light' | 'sepia' | 'dark';
  soundEnabled: boolean;
  style: 'quiet' | 'lively';
  autoLaunch: boolean;
}

export interface DesktopTrayCommand {
  type:
    | 'toggle-visible'
    | 'show'
    | 'hide'
    | 'reset-position'
    | 'set-theme'
    | 'toggle-sound'
    | 'toggle-style'
    | 'open-settings'
    | 'open-growth';
  theme?: 'light' | 'sepia' | 'dark';
}

const api = {
  isElectron: true,

  setIgnoreMouseEvents(ignore: boolean, forward = true): void {
    ipcRenderer.send('desktop:set-ignore-mouse', {
      ignore: Boolean(ignore),
      forward: Boolean(forward),
    });
  },

  focusWindow(): void {
    ipcRenderer.send('desktop:focus-window');
  },

  syncTrayState(state: DesktopTrayState): void {
    ipcRenderer.send('desktop:sync-tray', state);
  },

  getAutoLaunch(): Promise<boolean> {
    return ipcRenderer.invoke('desktop:get-auto-launch') as Promise<boolean>;
  },

  setAutoLaunch(enabled: boolean): Promise<boolean> {
    return ipcRenderer.invoke('desktop:set-auto-launch', Boolean(enabled)) as Promise<boolean>;
  },

  onGlobalCursor(cb: (pt: DesktopCursorPoint) => void): () => void {
    const handler = (_event: Electron.IpcRendererEvent, pt: DesktopCursorPoint) => {
      cb(pt);
    };
    ipcRenderer.on('desktop:cursor', handler);
    return () => {
      ipcRenderer.removeListener('desktop:cursor', handler);
    };
  },

  onTrayCommand(cb: (cmd: DesktopTrayCommand) => void): () => void {
    const handler = (_event: Electron.IpcRendererEvent, cmd: DesktopTrayCommand) => {
      cb(cmd);
    };
    ipcRenderer.on('desktop:tray-command', handler);
    return () => {
      ipcRenderer.removeListener('desktop:tray-command', handler);
    };
  },
};

contextBridge.exposeInMainWorld('naiwaDesktop', api);
