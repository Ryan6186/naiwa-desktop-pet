#!/usr/bin/env bash
set -euo pipefail

REPO="Ryan6186/naiwa-desktop-pet"
ALLOWED_PREFIX="https://github.com/Ryan6186/naiwa-desktop-pet/releases/download/"
APP_NAME="奶蛙桌宠.app"
APP_PROCESS="奶蛙桌宠"
ARCH="$(uname -m)"

if [ "$ARCH" = "arm64" ]; then
  SUFFIX="-arm64.dmg"
else
  SUFFIX="-x64.dmg"
fi

echo "==> 正在获取 ${REPO} 最新版本 (${ARCH})..."
RELEASE_JSON="$(curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest")"

if command -v python3 >/dev/null 2>&1; then
  DOWNLOAD_URL="$(
    RELEASE_JSON="$RELEASE_JSON" SUFFIX="$SUFFIX" ALLOWED_PREFIX="$ALLOWED_PREFIX" python3 - <<'PY'
import json, os
data = json.loads(os.environ["RELEASE_JSON"])
suffix = os.environ["SUFFIX"]
prefix = os.environ["ALLOWED_PREFIX"]
for asset in data.get("assets", []):
    url = asset.get("browser_download_url", "")
    if url.startswith(prefix) and url.endswith(suffix):
        print(url)
        break
PY
  )"
else
  DOWNLOAD_URL="$(
    printf '%s' "$RELEASE_JSON" \
    | grep -Eo "https://github\.com/Ryan6186/naiwa-desktop-pet/releases/download/[^\"]+${SUFFIX//./\\.}" \
    | head -n 1 || true
  )"
fi

if [ -z "${DOWNLOAD_URL}" ] || [[ "${DOWNLOAD_URL}" != "${ALLOWED_PREFIX}"* ]]; then
  echo "未找到合法的 ${ARCH} 安装包，请前往 https://github.com/${REPO}/releases 手动下载。" >&2
  exit 1
fi

TMP_DIR="$(mktemp -d)"
MOUNT_DIR="${TMP_DIR}/mount"
DMG_PATH="${TMP_DIR}/naiwa.dmg"
STAGE_APP="/Applications/.${APP_NAME}.new.$$"

cleanup() {
  if [ -d "${MOUNT_DIR}" ]; then
    hdiutil detach "${MOUNT_DIR}" -quiet 2>/dev/null || true
  fi
  rm -rf "${STAGE_APP}" "${TMP_DIR}"
}
trap cleanup EXIT

echo "==> 正在下载: ${DOWNLOAD_URL}"
curl -fL --progress-bar "${DOWNLOAD_URL}" -o "${DMG_PATH}"

echo "==> 正在挂载镜像..."
mkdir -p "${MOUNT_DIR}"
hdiutil attach "${DMG_PATH}" -mountpoint "${MOUNT_DIR}" -nobrowse -quiet

if [ ! -d "${MOUNT_DIR}/${APP_NAME}" ]; then
  echo "镜像中未找到 ${APP_NAME}，安装中止。" >&2
  exit 1
fi

echo "==> 正在复制应用并安全替换 /Applications/${APP_NAME}..."
pkill -x "${APP_PROCESS}" 2>/dev/null || true
ditto "${MOUNT_DIR}/${APP_NAME}" "${STAGE_APP}"
xattr -cr "${STAGE_APP}"

rm -rf "/Applications/${APP_NAME}"
mv "${STAGE_APP}" "/Applications/${APP_NAME}"

echo "==> 安装完成！正在启动奶蛙桌宠..."
open "/Applications/${APP_NAME}"
