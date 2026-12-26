#!/usr/bin/env node
/**
 * Builds a clean, reproducible source archive `release/naiwa-desktop-pet-src-v<version>.zip`
 * containing only tracked/clean source files (strictly excluding node_modules, .git, dist, release, .DS_Store).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version || '1.0.0';
const releaseDir = path.join(rootDir, 'release');
const zipName = `naiwa-desktop-pet-src-v${version}.zip`;
const zipPath = path.join(releaseDir, zipName);
const stageRootName = `naiwa-desktop-pet-${version}`;

const EXCLUDED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'dist-electron',
  'release',
  '.superpowers',
  'coverage',
  '.vite',
]);

const EXCLUDED_FILES = new Set(['.DS_Store', 'Thumbs.db']);

function copyCleanTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      copyCleanTree(path.join(src, entry.name), path.join(dst, entry.name));
    } else if (entry.isFile()) {
      if (EXCLUDED_FILES.has(entry.name) || entry.name.endsWith('.log')) continue;
      fs.copyFileSync(path.join(src, entry.name), path.join(dst, entry.name));
    }
  }
}

fs.mkdirSync(releaseDir, { recursive: true });
if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}

const tmpBase = fs.mkdtempSync(path.join(releaseDir, '.src-zip-stage-'));
try {
  const stageDir = path.join(tmpBase, stageRootName);
  copyCleanTree(rootDir, stageDir);

  if (process.platform === 'win32') {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Compress-Archive -Path '${stageDir}' -DestinationPath '${zipPath}' -Force`,
      ],
      { stdio: 'inherit' },
    );
  } else {
    execFileSync('zip', ['-r', '-q', zipPath, stageRootName], {
      cwd: tmpBase,
      stdio: 'inherit',
    });
  }

  const stat = fs.statSync(zipPath);
  console.log(`Created source archive: ${zipPath} (${(stat.size / 1024).toFixed(1)} KiB)`);
} finally {
  fs.rmSync(tmpBase, { recursive: true, force: true });
}
