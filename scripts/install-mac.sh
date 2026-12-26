#!/usr/bin/env bash
set -euo pipefail

REPO="Ryan6186/naiwa-desktop-pet"
APP_NAME="奶蛙桌宠.app"
ARCH="$(uname -m)"

if [ "$ARCH" = "arm64" ]; then
  SUFFIX="arm64.dmg"
else
  SUFFIX="x64.dmg"
fi

echo "==> 正在获取 ${REPO} 最新版本 (${ARCH})..."
DOWNLOAD_URL="$(
  curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest" \
  | grep -Eo "https://[^\"]+${SUFFIX}" \
  | head -n 1
)"

if [ -z "${DOWNLOAD_URL}" ]; then
  echo "未找到适用于 ${ARCH} 的安装包，请前往 https://github.com/${REPO}/releases 手动下载。" >&2
  exit 1
fi

TMP_DIR="$(mktemp -d)"
MOUNT_DIR="${TMP_DIR}/mount"
DMG_PATH="${TMP_DIR}/naiwa.dmg"
cleanup() {
  if [ -d "${MOUNT_DIR}" ]; then
    hdiutil detach "${MOUNT_DIR}" -quiet 2>/dev/null || true
  fi
  rm -rf "${TMP_DIR}"
}
trap cleanup EXIT

echo "==> 正在下载: ${DOWNLOAD_URL}"
curl -fL --progress-bar "${DOWNLOAD_URL}" -o "${DMG_PATH}"

echo "==> 正在挂载镜像并安装到 /Applications/${APP_NAME}..."
mkdir -p "${MOUNT_DIR}"
hdiutil attach "${DMG_PATH}" -mountpoint "${MOUNT_DIR}" -nobrowse -quiet

rm -rf "/Applications/${APP_NAME}"
cp -R "${MOUNT_DIR}/${APP_NAME}" "/Applications/${APP_NAME}"

echo "==> 正在解除未签名开源软件的 macOS 隔离标记..."
xattr -cr "/Applications/${APP_NAME}"

echo "==> 安装完成！正在启动奶蛙桌宠..."
open "/Applications/${APP_NAME}"
