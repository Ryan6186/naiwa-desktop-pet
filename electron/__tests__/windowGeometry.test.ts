import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildProtocolResponseHeaders,
  isAllowedIpcSender,
  resolveProtocolFilePath,
  toWindowLocalCursor,
} from '../windowGeometry';

describe('electron windowGeometry & naiwa:// protocol path resolver (Review Focus #2)', () => {
  it('converts global screen cursor coordinates into window-local client coordinates', () => {
    expect(toWindowLocalCursor({ x: 500, y: 300 }, { x: 0, y: 25 })).toEqual({
      x: 500,
      y: 275,
    });
    expect(toWindowLocalCursor({ x: 1440, y: 900 }, { x: 100, y: 40 })).toEqual({
      x: 1340,
      y: 860,
    });
  });

  it('resolves naiwa://app/ root, sprite webp, thunder laugh mp3, and JS/CSS assets with exact MIME types', () => {
    const distRoot = path.resolve('/tmp/naiwa-test-dist');

    expect(resolveProtocolFilePath(distRoot, 'naiwa://app/')).toEqual({
      filePath: path.join(distRoot, 'index.html'),
      mimeType: 'text/html; charset=utf-8',
    });

    expect(resolveProtocolFilePath(distRoot, 'naiwa://app/assets/pet/naifrog-sheet.webp')).toEqual({
      filePath: path.join(distRoot, 'assets', 'pet', 'naifrog-sheet.webp'),
      mimeType: 'image/webp',
    });

    expect(resolveProtocolFilePath(distRoot, 'naiwa://app/assets/pet/naifrog-laugh.mp3')).toEqual({
      filePath: path.join(distRoot, 'assets', 'pet', 'naifrog-laugh.mp3'),
      mimeType: 'audio/mpeg',
    });

    expect(resolveProtocolFilePath(distRoot, 'naiwa://app/assets/index-abc.js?v=1')).toEqual({
      filePath: path.join(distRoot, 'assets', 'index-abc.js'),
      mimeType: 'application/javascript; charset=utf-8',
    });

    expect(resolveProtocolFilePath(distRoot, 'naiwa://app/assets/index-abc.css')).toEqual({
      filePath: path.join(distRoot, 'assets', 'index-abc.css'),
      mimeType: 'text/css; charset=utf-8',
    });
  });

  it('blocks directory traversal and non-naiwa schemes cleanly', () => {
    const distRoot = path.resolve('/tmp/naiwa-test-dist');
    expect(resolveProtocolFilePath(distRoot, 'naiwa://app/../../etc/passwd')).toBeNull();
    expect(resolveProtocolFilePath(distRoot, 'naiwa://app/%2e%2e/%2e%2e/secret.txt')).toBeNull();
    expect(resolveProtocolFilePath(distRoot, 'https://example.com/index.html')).toBeNull();
    expect(resolveProtocolFilePath(distRoot, 'not-a-valid-url')).toBeNull();
  });

  it('sets Accept-Ranges: none and applies offline CSP header on HTML responses (Review Fix #6 & #8)', () => {
    const htmlHeaders = buildProtocolResponseHeaders('text/html; charset=utf-8', 512);
    expect(htmlHeaders['Accept-Ranges']).toBe('none');
    expect(htmlHeaders['Content-Security-Policy']).toContain("default-src 'self' naiwa:");
    expect(htmlHeaders['Content-Security-Policy']).toContain("object-src 'none'");

    const mp3Headers = buildProtocolResponseHeaders('audio/mpeg', 41800);
    expect(mp3Headers['Accept-Ranges']).toBe('none');
    expect(mp3Headers['Content-Length']).toBe('41800');
    expect(mp3Headers['Content-Security-Policy']).toBeUndefined();
  });

  it('validates IPC senderFrame origin strictly against allowedOrigin (Review Fix #8)', () => {
    expect(isAllowedIpcSender('naiwa://app/', 'naiwa://app')).toBe(true);
    expect(isAllowedIpcSender('naiwa://app/index.html', 'naiwa://app')).toBe(true);
    expect(isAllowedIpcSender('http://127.0.0.1:5173/', 'http://127.0.0.1:5173')).toBe(true);
    expect(isAllowedIpcSender('https://evil.example/page', 'naiwa://app')).toBe(false);
    expect(isAllowedIpcSender(undefined, 'naiwa://app')).toBe(false);
    expect(isAllowedIpcSender('not-a-url', 'naiwa://app')).toBe(false);
  });
});
