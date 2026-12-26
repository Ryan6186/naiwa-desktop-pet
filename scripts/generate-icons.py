#!/usr/bin/env python3
"""Generate macOS (.icns), Windows (.ico), PNG (512x512), and Tray icons from naifrog-sheet.webp."""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SHEET = ROOT / "public" / "assets" / "pet" / "naifrog-sheet.webp"
BUILD_DIR = ROOT / "build"

CELL_W = 144
CELL_H = 156


def render_centered_square(sprite: Image.Image, size: int, padding_ratio: float = 0.08) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    usable = max(1, int(round(size * (1 - padding_ratio * 2))))
    bbox = sprite.getbbox()
    trimmed = sprite.crop(bbox) if bbox else sprite
    scale = min(usable / trimmed.width, usable / trimmed.height)
    new_w = max(1, int(round(trimmed.width * scale)))
    new_h = max(1, int(round(trimmed.height * scale)))
    resized = trimmed.resize((new_w, new_h), Image.Resampling.LANCZOS)
    x = (size - new_w) // 2
    y = (size - new_h) // 2
    canvas.paste(resized, (x, y), resized)
    return canvas


def main() -> None:
    if not SHEET.exists():
        raise FileNotFoundError(f"Spritesheet not found: {SHEET}")

    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    sheet = Image.open(SHEET).convert("RGBA")
    # Row 0, Col 0 — native front-facing idle Naiwa pose
    cell = sheet.crop((0, 0, CELL_W, CELL_H))

    # 1. Master 512x512 PNG & 1024x1024 base
    icon_512 = render_centered_square(cell, 512, padding_ratio=0.07)
    icon_512.save(BUILD_DIR / "icon.png", format="PNG")

    # 2. Multi-size Windows .ico
    icon_256 = render_centered_square(cell, 256, padding_ratio=0.07)
    icon_256.save(
        BUILD_DIR / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )

    # 3. Tray icons (1x 22px, 2x 44px)
    render_centered_square(cell, 22, padding_ratio=0.04).save(BUILD_DIR / "tray.png", format="PNG")
    render_centered_square(cell, 44, padding_ratio=0.04).save(BUILD_DIR / "tray@2x.png", format="PNG")

    # 4. macOS .icns via iconutil (fallback to Pillow ICNS on non-macOS)
    iconutil = shutil.which("iconutil")
    if sys.platform == "darwin" and iconutil:
        with tempfile.TemporaryDirectory() as tmp:
            iconset = Path(tmp) / "naiwa.iconset"
            iconset.mkdir()
            specs = [
                ("icon_16x16.png", 16),
                ("icon_16x16@2x.png", 32),
                ("icon_32x32.png", 32),
                ("icon_32x32@2x.png", 64),
                ("icon_128x128.png", 128),
                ("icon_128x128@2x.png", 256),
                ("icon_256x256.png", 256),
                ("icon_256x256@2x.png", 512),
                ("icon_512x512.png", 512),
                ("icon_512x512@2x.png", 1024),
            ]
            for name, px in specs:
                render_centered_square(cell, px, padding_ratio=0.07).save(iconset / name, format="PNG")
            subprocess.run(
                [iconutil, "-c", "icns", str(iconset), "-o", str(BUILD_DIR / "icon.icns")],
                check=True,
            )
    else:
        icon_512.save(BUILD_DIR / "icon.icns", format="ICNS")

    for p in sorted(BUILD_DIR.iterdir()):
        print(f"Generated {p.name}: {p.stat().st_size} bytes")


if __name__ == "__main__":
    main()
