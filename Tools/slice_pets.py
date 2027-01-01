#!/usr/bin/env python3
"""Slice two 2x6 pixel-art character sheets into 24 transparent PNGs + catalog.json.

Uses BFS flood-fill from cell edges to remove the black JPEG background while
preserving black hair, eyes, outlines, and clothes inside each character.
"""

from __future__ import annotations

import json
import sys
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

PROJECT_ROOT = Path(__file__).resolve().parent.parent
RESOURCES_DIR = PROJECT_ROOT / "Resources" / "PixelPet"
CHARS_DIR = RESOURCES_DIR / "characters"
PREVIEW_PATH = PROJECT_ROOT / "Tools" / "preview_grid.png"

SHEET_1 = Path(r"C:/Users/hepuv/.gemini/antigravity/brain/ab62920b-9e9f-404c-9909-7e23a91c42cc/.user_uploaded/media_1798816056356_61fae362.jpg")
SHEET_2 = Path(r"C:/Users/hepuv/.gemini/antigravity/brain/ab62920b-9e9f-404c-9909-7e23a91c42cc/.user_uploaded/media_1798816059849_19e738e1.jpg")

CHARACTERS_SHEET_1 = [
    # Row 0: Boys (6)
    ("boy_black", "Кай (чёрный)", "boys"),
    ("boy_white_glasses", "Рэй (очки)", "boys"),
    ("boy_cat", "Мики (нэко)", "boys"),
    ("boy_headphones", "Сэн (наушники)", "boys"),
    ("boy_blond_heart", "Юки (сердечко)", "boys"),
    ("boy_demon", "Аки (демон)", "boys"),
    # Row 1: Animals (6)
    ("animal_cat", "Котёнок", "animals"),
    ("animal_dog", "Щенок", "animals"),
    ("animal_bunny", "Кролик", "animals"),
    ("animal_penguin", "Пингвин", "animals"),
    ("animal_fox", "Лисёнок", "animals"),
    ("animal_panda", "Панда", "animals"),
]

CHARACTERS_SHEET_2 = [
    # Row 0: Girls (6)
    ("girl_black_bow", "Мия (бант)", "girls"),
    ("girl_white_cat", "Юна (белая нэко)", "girls"),
    ("girl_brown_wolf", "Айри (волчица)", "girls"),
    ("girl_headphones", "Хина (наушники)", "girls"),
    ("girl_pink_cat", "Момо (розовая нэко)", "girls"),
    ("girl_goth_cross", "Рин (гот)", "girls"),
    # Row 1: Girls (6)
    ("girl_white_sweater", "Сора (свитер)", "girls"),
    ("girl_blonde_headphones", "Эми (наушники)", "girls"),
    ("girl_black_bunny", "Куро (кролик)", "girls"),
    ("girl_silver_bow", "Луна (серебро)", "girls"),
    ("girl_brown_jeans", "Кира (джинсы)", "girls"),
    ("girl_white_bunny_pink", "Хана (розовый свитер)", "girls"),
]


def is_bg_pixel(r: int, g: int, b: int, threshold: int) -> bool:
    """True when pixel is dark enough to be JPEG-compressed pure black background."""
    return r <= threshold and g <= threshold and b <= threshold


def remove_bg_flood_fill(img: Image.Image, threshold: int = 24) -> Image.Image:
    """Flood-fill background from all four borders and zero alpha."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    queue: deque[tuple[int, int]] = deque()

    def try_seed(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, _ = px[x, y]
        if is_bg_pixel(r, g, b, threshold):
            visited[idx] = 1
            queue.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while queue:
        x, y = queue.popleft()
        px[x, y] = (0, 0, 0, 0)

        if x > 0:
            try_seed(x - 1, y)
        if x + 1 < w:
            try_seed(x + 1, y)
        if y > 0:
            try_seed(x, y - 1)
        if y + 1 < h:
            try_seed(x, y + 1)

    return rgba


def crop_to_content(img: Image.Image, pad: int = 4) -> Image.Image:
    bbox = img.getbbox()
    if bbox is None:
        return img
    x0, y0, x1, y1 = bbox
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(img.width, x1 + pad)
    y1 = min(img.height, y1 + pad)
    return img.crop((x0, y0, x1, y1))


def find_split_positions(sums: list[int], expected: int, search_radius: int = 80) -> list[int]:
    """Find the lowest-brightness row/col near each evenly spaced split."""
    n = len(sums)
    splits: list[int] = [0]
    for i in range(1, expected):
        center = int(round(i * n / expected))
        lo = max(0, center - search_radius)
        hi = min(n, center + search_radius)
        best_pos = min(range(lo, hi), key=lambda idx: sums[idx])
        splits.append(best_pos)
    splits.append(n)
    return splits


def find_grid_bounds(img: Image.Image, rows: int = 2, cols: int = 6) -> list[tuple[int, int, int, int]]:
    """Split sheet into (rows * cols) cells along the actual dark gaps between sprites."""
    gray = img.convert("L")
    w, h = gray.size
    px = gray.load()

    row_energy = [sum(1 for x in range(w) if px[x, y] > 28) for y in range(h)]
    col_energy = [sum(1 for y in range(h) if px[x, y] > 28) for x in range(w)]

    y_splits = find_split_positions(row_energy, rows, search_radius=int(h * 0.15))
    x_splits = find_split_positions(col_energy, cols, search_radius=int(w * 0.06))

    bounds: list[tuple[int, int, int, int]] = []
    for r in range(rows):
        for c in range(cols):
            bounds.append((x_splits[c], y_splits[r], x_splits[c + 1], y_splits[r + 1]))
    return bounds


def process_sheet(sheet_path: Path, specs: list[tuple[str, str, str]]) -> tuple[list[dict], list[Image.Image]]:
    if not sheet_path.exists():
        raise FileNotFoundError(f"Missing sheet: {sheet_path}")

    sheet = Image.open(sheet_path).convert("RGB")
    cells = find_grid_bounds(sheet, rows=2, cols=6)
    entries: list[dict] = []
    previews: list[Image.Image] = []

    for (char_id, display_name, category), box in zip(specs, cells):
        cell_img = sheet.crop(box)
        transparent = remove_bg_flood_fill(cell_img, threshold=14)
        cropped = crop_to_content(transparent, pad=6)

        char_dir = CHARS_DIR / char_id
        char_dir.mkdir(parents=True, exist_ok=True)
        out_path = char_dir / "base.png"
        cropped.save(out_path, "PNG", optimize=True)

        cw, ch = cropped.size
        entries.append({
            "id": char_id,
            "name": display_name,
            "category": category,
            "image": f"characters/{char_id}/base.png",
            "width": cw,
            "height": ch,
            "aspectRatio": round(cw / max(ch, 1), 4),
        })
        previews.append(cropped)
        print(f"  [ok] {char_id:24s} {cw:3d}x{ch:3d}  ({category})")

    return entries, previews


def build_contact_sheet(images: list[Image.Image], labels: list[str], out_path: Path) -> None:
    cols = 6
    rows = (len(images) + cols - 1) // cols
    cell_w, cell_h = 220, 260
    sheet = Image.new("RGBA", (cols * cell_w, rows * cell_h), (68, 74, 86, 255))
    draw = ImageDraw.Draw(sheet)

    for idx, (img, label) in enumerate(zip(images, labels)):
        r = idx // cols
        c = idx % cols
        ox = c * cell_w
        oy = r * cell_h

        # Subtle checkerboard behind sprite to confirm true transparency
        tile = 16
        for ty in range(0, cell_h - 32, tile):
            for tx in range(0, cell_w, tile):
                col = (84, 90, 104, 255) if ((tx // tile) + (ty // tile)) % 2 == 0 else (66, 72, 84, 255)
                draw.rectangle([ox + tx, oy + ty, ox + min(tx + tile, cell_w), oy + min(ty + tile, cell_h - 32)], fill=col)

        # Fit keeping crisp pixel edges
        scale = min((cell_w - 24) / img.width, (cell_h - 56) / img.height)
        nw = max(1, int(img.width * scale))
        nh = max(1, int(img.height * scale))
        resized = img.resize((nw, nh), Image.Resampling.NEAREST)
        px = ox + (cell_w - nw) // 2
        py = oy + (cell_h - 32 - nh) // 2
        sheet.alpha_composite(resized, (px, py))
        draw.text((ox + 8, oy + cell_h - 24), label, fill=(245, 247, 250, 255))

    sheet.convert("RGB").save(out_path, "PNG")
    print(f"[ok] Preview saved to {out_path}")


def main() -> int:
    CHARS_DIR.mkdir(parents=True, exist_ok=True)
    all_entries: list[dict] = []
    all_previews: list[Image.Image] = []

    print("Processing sheet 1 (boys + animals)...")
    e1, p1 = process_sheet(SHEET_1, CHARACTERS_SHEET_1)
    all_entries.extend(e1)
    all_previews.extend(p1)

    print("Processing sheet 2 (girls)...")
    e2, p2 = process_sheet(SHEET_2, CHARACTERS_SHEET_2)
    all_entries.extend(e2)
    all_previews.extend(p2)

    catalog = {
        "version": 1,
        "defaultCharacterId": "animal_cat",
        "categories": [
            {"id": "boys", "title": "Парни"},
            {"id": "animals", "title": "Животные"},
            {"id": "girls", "title": "Девушки"},
        ],
        "characters": all_entries,
    }
    catalog_path = RESOURCES_DIR / "catalog.json"
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[ok] Catalog saved to {catalog_path} ({len(all_entries)} characters)")

    build_contact_sheet(all_previews, [e["id"] for e in all_entries], PREVIEW_PATH)
    return 0


if __name__ == "__main__":
    sys.exit(main())
