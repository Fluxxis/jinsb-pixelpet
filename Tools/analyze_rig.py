#!/usr/bin/env python3
"""Analyze pixel anatomy (head/neck/torso/arms/legs/tail) of all 24 sprites."""

from __future__ import annotations

import json
from pathlib import Path
from PIL import Image

ROOT = Path(r"c:\Users\hepuv\Desktop\BO\jinsb_pixelpet\Resources\PixelPet")
OUT = Path(r"c:\Users\hepuv\Desktop\BO\jinsb_pixelpet\Tools\anatomy_debug.png")


def row_widths(im: Image.Image) -> list[tuple[int, int, int]]:
    w, h = im.size
    px = im.load()
    res = []
    for y in range(h):
        xs = [x for x in range(w) if px[x, y][3] > 20]
        if xs:
            res.append((min(xs), max(xs), len(xs)))
        else:
            res.append((w, 0, 0))
    return res


def analyze() -> None:
    cat = json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))
    for c in cat["characters"]:
        im = Image.open(ROOT / c["image"]).convert("RGBA")
        w, h = im.size
        rw = row_widths(im)
        # Look for neck minimum width between 28% and 55% height
        y_lo = int(h * 0.28)
        y_hi = int(h * 0.58)
        neck_y = min(range(y_lo, y_hi), key=lambda y: rw[y][2] if rw[y][2] > 0 else 9999)
        # Look for leg split: two separate opaque runs in bottom 30%
        px = im.load()
        leg_y = int(h * 0.72)
        for y in range(int(h * 0.62), int(h * 0.90)):
            # check if center column near median x is transparent while both sides opaque
            mid_x = w // 2
            left_has = any(px[x, y][3] > 20 for x in range(0, mid_x - 3))
            right_has = any(px[x, y][3] > 20 for x in range(mid_x + 3, w))
            gap = all(px[x, y][3] <= 20 for x in range(mid_x - 3, mid_x + 4))
            if left_has and right_has and gap:
                leg_y = y
                break
        print(f"{c['id']:24s} {w:3d}x{h:3d}  neck_y={neck_y:3d} ({neck_y/h:.2f}) w={rw[neck_y][2]:3d}  leg_y={leg_y:3d} ({leg_y/h:.2f})")


if __name__ == "__main__":
    analyze()
