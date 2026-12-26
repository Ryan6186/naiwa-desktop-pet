import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getDesktopBridge, isElectronDesktop } from '../../lib/desktopBridge';

describe('standalone assets, MIT attribution, desktop CSS transparency & bridge fallback', () => {
  it('bundles spritesheet, thunder laugh mp3, and MIT license files', () => {
    expect(existsSync(new URL('../../../public/assets/pet/naifrog-sheet.webp', import.meta.url))).toBe(true);
    expect(existsSync(new URL('../../../public/assets/pet/naifrog-laugh.mp3', import.meta.url))).toBe(true);
    expect(existsSync(new URL('../../../public/assets/pet/THIRD_PARTY_LICENSE.txt', import.meta.url))).toBe(true);
    expect(existsSync(new URL('../../../THIRD_PARTY_LICENSE.txt', import.meta.url))).toBe(true);
    expect(existsSync(new URL('../../../LICENSE', import.meta.url))).toBe(true);
  });

  it('preserves .ds-naiwa-* & .ds-naiwa-idle-fx rules and transparent Electron root mode in naiwa.css', () => {
    const css = readFileSync(new URL('../../styles/naiwa.css', import.meta.url), 'utf8');
    expect(css).toContain('.ds-naiwa-stage');
    expect(css).toContain('.ds-naiwa-idle-fx');
    expect(css).toContain('.ds-naiwa-size-slider');
    expect(css).toContain('.ds-liquid-glass-pill');
    expect(css).toContain('data-desktop-mode="electron"');
    expect(css).toContain('background: transparent !important');
  });

  it('provides safe no-op desktopBridge fallback outside Electron', async () => {
    expect(isElectronDesktop()).toBe(false);
    const bridge = getDesktopBridge();
    expect(bridge.isElectron).toBe(false);
    expect(() => bridge.setIgnoreMouseEvents(true, true)).not.toThrow();
    expect(await bridge.getAutoLaunch()).toBe(false);
  });
});
