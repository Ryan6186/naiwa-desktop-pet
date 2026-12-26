export type DesktopThemeMode = 'light' | 'sepia' | 'dark';

export interface DesktopCursorPoint {
  x: number;
  y: number;
}

export interface DesktopTrayState {
  visible: boolean;
  theme: DesktopThemeMode;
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
  theme?: DesktopThemeMode;
}

export interface NaiwaDesktopApi {
  readonly isElectron: boolean;
  setIgnoreMouseEvents(ignore: boolean, forward?: boolean): void;
  focusWindow(): void;
  syncTrayState(state: DesktopTrayState): void;
  getAutoLaunch(): Promise<boolean>;
  setAutoLaunch(enabled: boolean): Promise<boolean>;
  onGlobalCursor(cb: (pt: DesktopCursorPoint) => void): () => void;
  onTrayCommand(cb: (cmd: DesktopTrayCommand) => void): () => void;
}

declare global {
  interface Window {
    naiwaDesktop?: NaiwaDesktopApi;
  }
}

const NOOP_BRIDGE: NaiwaDesktopApi = {
  isElectron: false,
  setIgnoreMouseEvents: () => undefined,
  focusWindow: () => undefined,
  syncTrayState: () => undefined,
  getAutoLaunch: async () => false,
  setAutoLaunch: async () => false,
  onGlobalCursor: () => () => undefined,
  onTrayCommand: () => () => undefined,
};

export function isElectronDesktop(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.naiwaDesktop === 'object' &&
    window.naiwaDesktop !== null &&
    window.naiwaDesktop.isElectron === true
  );
}

export function getDesktopBridge(): NaiwaDesktopApi {
  if (isElectronDesktop() && window.naiwaDesktop) {
    return window.naiwaDesktop;
  }
  return NOOP_BRIDGE;
}
