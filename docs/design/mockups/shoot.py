#!/usr/bin/env python3
"""Tira os prints dos mockups e recorta na altura exata do conteúdo."""
import subprocess, pathlib
from PIL import Image

OUT = pathlib.Path("/workspace/work/shots")
PAGES = ["overview", "reports", "calendar", "tasks", "dark", "modal"]
FRAME = (10, 10, 10)  # moldura clara
FRAME_DARK = (5, 5, 6)

def shoot(name, theme_dark=False):
    raw = OUT / f"{name}-raw.png"
    subprocess.run([
        "google-chrome", "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
        "--force-device-scale-factor=2", "--window-size=1600,2200",
        "--virtual-time-budget=3000", f"--screenshot={raw}",
        f"file:///workspace/work/mockups/{name}.html",
    ], capture_output=True)
    im = Image.open(raw).convert("RGB")
    bg = FRAME_DARK if theme_dark else FRAME
    w, h = im.size
    px = im.load()
    # última linha (de baixo pra cima) com algum pixel diferente do fundo na área de conteúdo
    last = 0
    for y in range(h - 1, 0, -4):
        diff = False
        for x in range(int(300 * 2), w, 12):
            if abs(px[x, y][0] - bg[0]) > 6 or abs(px[x, y][1] - bg[1]) > 6 or abs(px[x, y][2] - bg[2]) > 6:
                diff = True
                break
        if diff:
            last = y
            break
    crop_h = min(h, last + 18)
    im.crop((0, 0, w, crop_h)).save(OUT / f"{name}.png")
    raw.unlink()
    print(f"{name}: {w}x{crop_h}")

for p in PAGES:
    shoot(p, theme_dark=(p == "dark"))
