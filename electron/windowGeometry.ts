import path from 'node:path';

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface WindowOrigin {
  x: number;
  y: number;
}

export interface ResolvedProtocolFile {
  filePath: string;
  mimeType: string;
}

const MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

const OFFLINE_APP_CSP =
  "default-src 'self' naiwa:; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: naiwa:; media-src 'self' blob: naiwa:; connect-src 'self' naiwa:; font-src 'self' data: naiwa:; object-src 'none'; base-uri 'self'";

export function toWindowLocalCursor(
  screenPt: ScreenPoint,
  windowOrigin: WindowOrigin,
): ScreenPoint {
  return {
    x: screenPt.x - windowOrigin.x,
    y: screenPt.y - windowOrigin.y,
  };
}

/**
 * Builds deterministic response headers for the `naiwa://app/` custom protocol.
 * Explicitly sets `Accept-Ranges: none` so HTML5 `<audio>` fallback never expects 206 partial ranges,
 * and attaches strict offline CSP to HTML documents.
 */
export function buildProtocolResponseHeaders(
  mimeType: string,
  byteLength: number,
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': mimeType,
    'Content-Length': String(byteLength),
    'Accept-Ranges': 'none',
    'Cache-Control': 'no-cache',
  };
  if (mimeType.startsWith('text/html')) {
    headers['Content-Security-Policy'] = OFFLINE_APP_CSP;
  }
  return headers;
}

/**
 * Verifies an Electron IPC senderFrame URL belongs strictly to `allowedOrigin`.
 */
export function isAllowedIpcSender(
  senderUrl: string | undefined,
  allowedOrigin: string,
): boolean {
  if (!senderUrl) return false;
  try {
    const sender = new URL(senderUrl);
    const allowed = new URL(allowedOrigin);
    // WHATWG URL.origin returns "null" for custom schemes like naiwa:, so compare protocol + host explicitly
    return sender.protocol === allowed.protocol && sender.host === allowed.host;
  } catch {
    return false;
  }
}

/**
 * Safely maps `naiwa://app/...` URLs onto files inside `distRoot`, rejecting
 * non-`naiwa:` schemes and any directory traversal attempts outside `distRoot`.
 */
export function resolveProtocolFilePath(
  distRoot: string,
  requestUrl: string,
): ResolvedProtocolFile | null {
  let parsed: URL;
  try {
    parsed = new URL(requestUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'naiwa:' || parsed.hostname !== 'app') {
    return null;
  }

  // Reject explicit dot-segment traversal before or after percent-decoding (URL parser normalizes raw `..`)
  const rawAfterOrigin = requestUrl.slice(requestUrl.indexOf('://app') + '://app'.length).split(/[?#]/)[0];
  let decodedRaw: string;
  try {
    decodedRaw = decodeURIComponent(rawAfterOrigin);
  } catch {
    return null;
  }
  if (
    decodedRaw.includes('\\') ||
    decodedRaw.includes('\0') ||
    decodedRaw.split('/').some((seg) => seg === '..')
  ) {
    return null;
  }

  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }

  const normalizedRel =
    decodedPathname === '/' || decodedPathname === ''
      ? 'index.html'
      : decodedPathname.replace(/^\/+/, '');

  const resolvedRoot = path.resolve(distRoot);
  const candidate = path.resolve(resolvedRoot, normalizedRel);
  const relative = path.relative(resolvedRoot, candidate);

  if (
    relative === '' ||
    relative.startsWith('..') ||
    path.isAbsolute(relative)
  ) {
    return null;
  }

  const ext = path.extname(candidate).toLowerCase();
  const mimeType = MIME_BY_EXT[ext] ?? 'application/octet-stream';
  return { filePath: candidate, mimeType };
}
