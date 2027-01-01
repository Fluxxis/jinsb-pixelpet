#!/usr/bin/env python3
"""Decompose all 24 pixel-art characters into articulated parts + rig.json.

Each character is split into tightly-cropped RGBA PNG layers with exact
normalized coordinates and pivot anchors so the runtime animator can animate
head, torso, arms/hair-locks, legs/paws, and shadows independently at 60 FPS.
"""

from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "Resources" / "PixelPet"
CHARS_DIR = RES / "characters"
PREVIEW_PATH = ROOT / "Tools" / "rig_preview.png"


def opaque_bounds_in_band(im: Image.Image, y0: int, y1: int) -> tuple[int, int]:
    w, h = im.size
    px = im.load()
    min_x, max_x = w, 0
    for y in range(max(0, y0), min(h, y1)):
        for x in range(w):
            if px[x, y][3] > 20:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
    return (min_x, max_x) if min_x <= max_x else (0, w - 1)


def find_row_min_width(im: Image.Image, y0: int, y1: int) -> tuple[int, int, int]:
    w, h = im.size
    px = im.load()
    best_y = (y0 + y1) // 2
    best_count = 10**9
    best_span = (0, w - 1)
    for y in range(max(0, y0), min(h, y1)):
        xs = [x for x in range(w) if px[x, y][3] > 20]
        if xs and len(xs) < best_count:
            best_count = len(xs)
            best_y = y
            best_span = (min(xs), max(xs))
    return best_y, best_span[0], best_span[1]


def find_leg_split(im: Image.Image, y_start: int, y_end: int) -> tuple[int, int]:
    """Return (leg_y, split_x) where left and right legs separate."""
    w, h = im.size
    px = im.load()
    cx = w // 2
    # Search for clearest center gap in [0.68h .. 0.90h]
    best_y = int(h * 0.72)
    best_x = cx
    for y in range(max(0, y_start), min(h, y_end)):
        # Look for transparent gap near center [cx-18 .. cx+18]
        best_run = 0
        run_mid = cx
        cur_start = None
        for x in range(max(0, cx - 22), min(w, cx + 23)):
            if px[x, y][3] <= 20:
                if cur_start is None:
                    cur_start = x
            else:
                if cur_start is not None:
                    run_len = x - cur_start
                    if run_len > best_run:
                        best_run = run_len
                        run_mid = (cur_start + x) // 2
                    cur_start = None
        if cur_start is not None:
            run_len = min(w, cx + 23) - cur_start
            if run_len > best_run:
                best_run = run_len
                run_mid = (cur_start + min(w, cx + 23)) // 2

        left_ok = any(px[x, y][3] > 20 for x in range(0, run_mid - 2))
        right_ok = any(px[x, y][3] > 20 for x in range(run_mid + 2, w))
        if best_run >= 4 and left_ok and right_ok:
            best_y = y
            best_x = run_mid
            break
    return best_y, best_x


def mask_crop(im: Image.Image, mask_fn) -> tuple[Image.Image, tuple[int, int, int, int]] | None:
    """Keep pixels satisfying mask_fn(x, y), crop to tight bbox, return (crop, (x0,y0,w,h))."""
    w, h = im.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    src = im.load()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            a = src[x, y][3]
            if a > 0 and mask_fn(x, y):
                dst[x, y] = src[x, y]
    bbox = out.getbbox()
    if not bbox:
        return None
    x0, y0, x1, y1 = bbox
    return out.crop(bbox), (x0, y0, x1 - x0, y1 - y0)


def split_character(im: Image.Image, category: str, char_id: str) -> list[dict]:
    w, h = im.size
    parts_spec: list[tuple[str, tuple[float, float], callable]] = []

    if category == "animals":
        # Per-animal exact neck/collar split so eyes/tongue are never sliced
        animal_neck_ratio = {
            "animal_cat": 0.57,
            "animal_dog": 0.56,
            "animal_bunny": 0.55,
            "animal_penguin": 0.51,
            "animal_fox": 0.58,
            "animal_panda": 0.54,
        }
        neck_y = int(h * animal_neck_ratio.get(char_id, 0.55))
        leg_y = int(h * 0.80)
        mid_x = w // 2
        ov = 7

        # Split penguin flippers / cat-dog-fox side paws or tails gently
        side_l = int(w * 0.25)
        side_r = int(w * 0.75)

        parts_spec = [
            ("leg_l",  (0.60, 0.05), lambda x, y, ly=leg_y, mx=mid_x, o=ov: y >= (ly - o) and x < mx),
            ("leg_r",  (0.40, 0.05), lambda x, y, ly=leg_y, mx=mid_x, o=ov: y >= (ly - o) and x >= mx),
            ("arm_l",  (0.85, 0.15), lambda x, y, ny=neck_y, ly=leg_y, sl=side_l, o=ov: (ny - 2) <= y < (ly + 2) and x < sl),
            ("arm_r",  (0.15, 0.15), lambda x, y, ny=neck_y, ly=leg_y, sr=side_r, o=ov: (ny - 2) <= y < (ly + 2) and x > sr),
            ("torso",  (0.50, 0.55), lambda x, y, ny=neck_y, ly=leg_y, sl=side_l, sr=side_r, o=ov: (ny - o) <= y < (ly + o) and (sl - o) <= x <= (sr + o)),
            ("head",   (0.50, 0.90), lambda x, y, ny=neck_y, o=ov: y <= (ny + o)),
        ]

    elif category == "boys":
        # Boys have crisp necks (~0.41-0.44h), distinct shoulders/arms, and clear leg split (~0.72h)
        neck_y, _, _ = find_row_min_width(im, int(h * 0.38), int(h * 0.48))
        leg_y, split_x = find_leg_split(im, int(h * 0.68), int(h * 0.85))
        hip_y = max(neck_y + 20, leg_y - 12)
        torso_l, torso_r = opaque_bounds_in_band(im, neck_y + int(h * 0.08), hip_y)
        tw = torso_r - torso_l
        arm_cut_l = torso_l + int(tw * 0.22)
        arm_cut_r = torso_r - int(tw * 0.22)
        ov = 7

        parts_spec = [
            ("leg_l", (0.55, 0.08), lambda x, y, ly=leg_y, sx=split_x, o=ov: y >= (ly - o) and x < sx),
            ("leg_r", (0.45, 0.08), lambda x, y, ly=leg_y, sx=split_x, o=ov: y >= (ly - o) and x >= sx),
            ("arm_l", (0.85, 0.12), lambda x, y, ny=neck_y, ly=leg_y, al=arm_cut_l, o=ov: (ny + 4) <= y < (ly - 2) and x < al),
            ("arm_r", (0.15, 0.12), lambda x, y, ny=neck_y, ly=leg_y, ar=arm_cut_r, o=ov: (ny + 4) <= y < (ly - 2) and x > ar),
            ("torso", (0.50, 0.60), lambda x, y, ny=neck_y, ly=leg_y, al=arm_cut_l, ar=arm_cut_r, o=ov: (ny - o) <= y < (ly + o) and (al - o) <= x <= (ar + o)),
            ("head",  (0.50, 0.90), lambda x, y, ny=neck_y, o=ov: y <= (ny + o)),
        ]

    else:  # girls (chibi head + flowing side hair locks + torso/arms + legs)
        chin_y = int(h * 0.445)
        leg_y, split_x = find_leg_split(im, int(h * 0.72), int(h * 0.89))
        body_l, body_r = opaque_bounds_in_band(im, int(h * 0.50), int(h * 0.66))
        bw = body_r - body_l
        side_l = body_l + int(bw * 0.24)
        side_r = body_r - int(bw * 0.24)
        ov = 7

        parts_spec = [
            ("leg_l",  (0.55, 0.08), lambda x, y, ly=leg_y, sx=split_x, o=ov: y >= (ly - o) and x < sx),
            ("leg_r",  (0.45, 0.08), lambda x, y, ly=leg_y, sx=split_x, o=ov: y >= (ly - o) and x >= sx),
            ("side_l", (0.85, 0.10), lambda x, y, cy=chin_y, ly=leg_y, sl=side_l, o=ov: (cy - o) <= y < (ly + o) and x < sl),
            ("side_r", (0.15, 0.10), lambda x, y, cy=chin_y, ly=leg_y, sr=side_r, o=ov: (cy - o) <= y < (ly + o) and x > sr),
            ("torso",  (0.50, 0.55), lambda x, y, cy=chin_y, ly=leg_y, sl=side_l, sr=side_r, o=ov: (cy - o) <= y < (ly + o) and (sl - o) <= x <= (sr + o)),
            ("head",   (0.50, 0.90), lambda x, y, cy=chin_y, o=ov: y <= (cy + o)),
        ]

    part_entries: list[dict] = []
    char_dir = CHARS_DIR / char_id
    char_dir.mkdir(parents=True, exist_ok=True)
    # Clean old part files if re-running
    for old in char_dir.glob("part_*.png"):
        old.unlink()

    for pname, pivot, fn in parts_spec:
        res = mask_crop(im, fn)
        if not res:
            continue
        crop_img, (px, py, pw, ph) = res
        out_name = f"part_{pname}.png"
        crop_img.save(char_dir / out_name, "PNG", optimize=True)
        part_entries.append({
            "name": pname,
            "image": f"characters/{char_id}/{out_name}",
            "nx": round(px / w, 5),
            "ny": round(py / h, 5),
            "nw": round(pw / w, 5),
            "nh": round(ph / h, 5),
            "ax": pivot[0],
            "ay": pivot[1],
        })

    return part_entries


def build_rig_preview(catalog: dict) -> None:
    """Render an exploded-parts preview grid to visually verify every cut."""
    chars = catalog["characters"]
    cols = 6
    rows = (len(chars) + cols - 1) // cols
    cell_w, cell_h = 220, 270
    canvas = Image.new("RGBA", (cols * cell_w, rows * cell_h), (44, 48, 60, 255))
    draw = ImageDraw.Draw(canvas)

    offsets = {
        "head": (0, -14),
        "torso": (0, 0),
        "arm_l": (-12, 2),
        "arm_r": (12, 2),
        "side_l": (-12, 2),
        "side_r": (12, 2),
        "leg_l": (-7, 14),
        "leg_r": (7, 14),
    }

    for idx, ch in enumerate(chars):
        r, c = divmod(idx, cols)
        ox, oy = c * cell_w, r * cell_h
        cw, ch_px = ch["width"], ch["height"]
        scale = min((cell_w - 50) / cw, (cell_h - 68) / ch_px)
        base_ox = ox + (cell_w - int(cw * scale)) // 2
        base_oy = oy + (cell_h - 28 - int(ch_px * scale)) // 2

        for part in ch["parts"]:
            pim = Image.open(RES / part["image"]).convert("RGBA")
            pw = max(1, int(round(part["nw"] * cw * scale)))
            ph = max(1, int(round(part["nh"] * ch_px * scale)))
            dx, dy = offsets.get(part["name"], (0, 0))
            px = base_ox + int(round(part["nx"] * cw * scale)) + dx
            py = base_oy + int(round(part["ny"] * ch_px * scale)) + dy
            resized = pim.resize((pw, ph), Image.Resampling.NEAREST)
            canvas.alpha_composite(resized, (px, py))

        draw.text((ox + 8, oy + cell_h - 20), f"{ch['id']} ({len(ch['parts'])})", fill=(235, 240, 248, 255))

    canvas.convert("RGB").save(PREVIEW_PATH, "PNG")
    print(f"[ok] Saved exploded rig preview: {PREVIEW_PATH}")


def main() -> None:
    cat_path = RES / "catalog.json"
    catalog = json.loads(cat_path.read_text(encoding="utf-8"))

    for ch in catalog["characters"]:
        im = Image.open(RES / ch["image"]).convert("RGBA")
        parts = split_character(im, ch["category"], ch["id"])
        ch["parts"] = parts
        print(f"  [rig] {ch['id']:24s} -> {[p['name'] for p in parts]}")

    cat_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[ok] Updated {cat_path} with articulated parts for all {len(catalog['characters'])} characters")
    build_rig_preview(catalog)


if __name__ == "__main__":
    main()
