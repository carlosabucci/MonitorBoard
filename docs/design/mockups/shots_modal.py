#!/usr/bin/env python3
"""Shots do modal (claro/escuro), comparacao em escala 1:1 e zoom do botao Salvar."""
import subprocess, pathlib
from PIL import Image, ImageDraw
import numpy as np

MK = pathlib.Path("/workspace/work/mockups")
OUT = pathlib.Path("/workspace/work/shots")
DL = pathlib.Path("/downloads/mockups")
REF = "/downloads/image-707fb70f.jpg"

def shoot(name):
    raw = OUT / f"{name}-raw.png"
    subprocess.run(["google-chrome","--headless=new","--disable-gpu","--no-sandbox","--hide-scrollbars",
        "--force-device-scale-factor=2","--window-size=1600,2200","--virtual-time-budget=3000",
        f"--screenshot={raw}", f"file://{MK}/{name}.html"], capture_output=True)
    return Image.open(raw).convert("RGB")

def card_box(im, dark=False):
    g = np.asarray(im).astype(int).mean(2)
    H, W = g.shape
    if not dark:
        mask = g > 250
    else:
        mask = np.abs(g - 26.5) < 7
    rows = mask.sum(1); cols = mask.sum(0)
    rt = rows > 0.5 * rows.max(); ct = cols > 0.5 * cols.max()
    t, bt = np.nonzero(rt)[0][[0,-1]]
    l, r = np.nonzero(ct)[0][[0,-1]]
    return int(l), int(t), int(r), int(bt)

def crop_card(name, dark=False):
    im = shoot(name)
    l, t, r, bt = card_box(im, dark)
    m = 26
    c = im.crop((l-m, t-m, r+1+m, bt+1+m))
    c.save(DL / f"{name}.png")
    print(name, "card", r-l+1, bt-t+1, "crop", c.size)
    return c

mine = crop_card("modal")
crop_card("modal-dark", dark=True)

ref = Image.open(REF).convert("RGB")
RL, RT, RR, RB = 72, 52, 1317, 1338
M = 26
refc = ref.crop((RL-M, RT-M, RR+1+M, RB+1+M))

pad, top = 24, 34
H = top + max(refc.height, mine.height) + pad
W = pad + refc.width + pad + mine.width + pad
c = Image.new("RGB", (W, H), (245,245,246))
c.paste(refc, (pad, top)); c.paste(mine, (pad + refc.width + pad, top))
d = ImageDraw.Draw(c)
d.text((pad+2, 12), "Shopify (referencia)", fill=(70,70,70))
d.text((pad + refc.width + pad + 2, 12), "MonitorBoard (novo)", fill=(70,70,70))
c.save(DL / "compare-modal.png")
print("compare-modal", c.size)

g = np.asarray(Image.open(DL/"modal.png").convert("RGB")).astype(int).mean(2)
CW, CH, MM = 1240, 1286, 26
x_lo, x_hi = MM + 60, MM + CW - 40
y_lo, y_hi = MM + CH - 120, MM + CH - 24
im_mine = Image.open(DL/"modal.png").convert("RGB")
px1 = MM + CW - 40
py0, py1 = MM + CH - 96, MM + CH - 40
mine_save = im_mine.crop((px1-140, py0-16, px1+16, py1+14))
ref_save = ref.crop((1181-22, 1251-18, 1286+16, 1306+16))
Z = 3
mine_save = mine_save.resize((mine_save.width*Z, mine_save.height*Z), Image.LANCZOS)
ref_save = ref_save.resize((ref_save.width*Z, ref_save.height*Z), Image.LANCZOS)
pad2, top2 = 18, 30
W2 = pad2*3 + mine_save.width + ref_save.width
H2 = top2 + max(mine_save.height, ref_save.height) + pad2
z = Image.new("RGB", (W2, H2), (255,255,255))
z.paste(mine_save, (pad2, top2)); z.paste(ref_save, (pad2*2 + mine_save.width, top2))
d2 = ImageDraw.Draw(z)
d2.text((pad2+2, 10), "MonitorBoard", fill=(70,70,70))
d2.text((pad2*2 + mine_save.width + 2, 10), "Shopify (referencia)", fill=(70,70,70))
z.save(DL/"zoom-save.png")
print("zoom-save", z.size)
