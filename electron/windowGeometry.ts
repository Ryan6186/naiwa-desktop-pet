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
