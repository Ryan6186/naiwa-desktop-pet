import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const petSrc = readFileSync(new URL('../NaiwaDesktopPet.tsx', import.meta.url), 'utf8');
const mainSrc = readFileSync(new URL('../../../electron/main.ts', import.meta.url), 'utf8');
const ciSrc = readFileSync(new URL('../../../.github/workflows/ci.yml', import.meta.url), 'utf8');
const releaseSrc = readFileSync(new URL('../../../.github/workflows/release.yml', import.meta.url), 'utf8');
const installMacSrc = readFileSync(new URL('../../../scripts/install-mac.sh', import.meta.url), 'utf8');
const installWinSrc = readFileSync(new URL('../../../scripts/install-win.ps1', import.meta.url), 'utf8');

describe('Final Review Important Fixes #2, #3, #4, #7, #8, #9, #10', () => {
  it('Fix #2 & #4: uses offline/tray copy and dismisses Electron popover on window blur', () => {
    expect(petSrc).toContain('奶娃已隐藏至系统托盘，随时点击托盘图标恢复');
    expect(petSrc).not.toContain('请检查网络连接后重试');
    expect(petSrc).toContain("window.addEventListener('blur', handleWindowBlur)");
    expect(petSrc).toContain('focusWindow()');
  });

  it('Fix #3, #7, #8: hardens Electron main process with sandbox:true, resizable toggle for setBounds, focus on tray modals, and IPC sender validation', () => {
    expect(mainSrc).toContain('sandbox: true');
    expect(mainSrc).not.toContain('sandbox: false');
    expect(mainSrc).toContain('overlayWindow.setResizable(true)');
    expect(mainSrc).toContain('overlayWindow.setResizable(false)');
    expect(mainSrc).toContain('overlayWindow.focus()');
    expect(mainSrc).toContain('isAllowedIpcSender(');
    expect(mainSrc).toContain('buildProtocolResponseHeaders(');
  });

  it('Fix #9: enforces strict --frozen-lockfile in CI and Release workflows without fallback masking', () => {
    expect(ciSrc).toContain('pnpm install --frozen-lockfile');
    expect(ciSrc).not.toContain('|| pnpm install');
    expect(releaseSrc).toContain('pnpm install --frozen-lockfile');
    expect(releaseSrc).not.toContain('|| pnpm install');
  });

  it('Fix #10: hardens macOS and Windows installer scripts (URL allowlist, ditto atomic swap, scoped PowerShell block)', () => {
    expect(installMacSrc).toContain('https://github.com/Ryan6186/naiwa-desktop-pet/releases/download/');
    expect(installMacSrc).toContain('ditto');
    expect(installMacSrc).toContain('pkill -x');
    expect(installWinSrc).toContain('& {');
    expect(installWinSrc).toContain("ProgressPreference = 'SilentlyContinue'");
    expect(installWinSrc).toContain('https://github.com/Ryan6186/naiwa-desktop-pet/releases/download/');
    expect(installWinSrc).not.toContain('exit 1');
  });
});
