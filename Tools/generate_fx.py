#!/usr/bin/env python3
"""Generate crisp RPG-style pixel-art emotion speech bubbles for PixelPet."""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw

FX_DIR = Path(__file__).resolve().parent.parent / "Resources" / "PixelPet" / "fx"
PREVIEW_PATH = Path(__file__).resolve().parent / "fx_preview.png"

PALETTE: dict[str, tuple[int, int, int, int]] = {
    ".": (0, 0, 0, 0),
    "O": (42, 34, 56, 255),        # Soft dark plum outline
    "W": (255, 252, 248, 255),     # Warm cream bubble fill
    "S": (226, 222, 236, 255),     # Bubble inner bottom shadow
    # Pinks / Reds (heart, alert, anger, mute)
    "P": (255, 118, 166, 255),     # Pink
    "p": (224, 72, 128, 255),      # Deep pink shadow
    "H": (255, 255, 255, 255),     # Pure white highlight
    "R": (255, 86, 102, 255),      # Coral red
    "r": (204, 44, 68, 255),       # Dark red
    # Yellows / Gold (bolt, sparkle)
    "Y": (255, 222, 74, 255),      # Bright gold
    "y": (240, 166, 36, 255),      # Amber shadow
    # Blues / Purples (music, zzz, sweat)
    "B": (110, 198, 255, 255),     # Sky blue
    "b": (64, 140, 230, 255),      # Deep sky blue
    "N": (36, 44, 78, 255),        # Night bubble fill
    "n": (54, 68, 116, 255),       # Night bubble highlight
    "Z": (178, 220, 255, 255),     # Soft ice Z
    "V": (166, 124, 255, 255),     # Lavender note
    "v": (124, 82, 218, 255),      # Deep lavender
    # Muted slate dots
    "G": (106, 112, 138, 255),
}


def render_grid(rows: list[str], scale: int = 2) -> Image.Image:
    h = len(rows)
    w = max(len(r) for r in rows)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            col = PALETTE.get(ch)
            if col and col[3] > 0:
                px[x, y] = col
    if scale > 1:
        img = img.resize((w * scale, h * scale), Image.Resampling.NEAREST)
    return img


def make_bubbles() -> dict[str, list[str]]:
    return {
        # 1. Tap -> Cute speech bubble with shaded heart (+ sparkle frame)
        "fx_heart": [
            "..OOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWO.",
            "OWWPPWWWWPPWWWWO",
            "OWPHPPWWPPPPWWWO",
            "OWPPPPPPPPPPWWWO",
            "OWWPPPPPPPPWWWWO",
            "OWWWPPPPppWWWWWO",
            "OWWWWPPppWWWWWWO",
            "OSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOO.",
            "...OWO..........",
            "....O...........",
        ],
        "fx_heart_1": [
            "..OOOOOOOOOOOO..",
            ".OWYWWWWWWWWYWO.",
            "OWWWPPWWWWPPWWWO",
            "OWWPHPPWWPPPPWWO",
            "OWWPPPPPPPPPPWWO",
            "OWWWPPPPPPPPWWWO",
            "OWWWWPPPPppWWWWO",
            "OWWWWWPPppWWWWWO",
            "OSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOO.",
            "...OWO..........",
            "....O...........",
        ],

        # 2. Silent Mode -> Sulking bubble trying to speak ("." -> ".." -> "...") + red anger mark
        "fx_mute_bubble": [
            "..OOOOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWWWO.",
            "OWWWWWWWWWWRWWRWWO",
            "OWWWWWWWWWWRRWRWWO",
            "OWWGGWWWWWWWRWWWWO",
            "OWWGGWWWWWWWWWWWWO",
            "OWWWWWWWWWWWWWWWWO",
            "OSSSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOOOO.",
            "...OWO............",
            "....O.............",
        ],
        "fx_mute_bubble_1": [
            "..OOOOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWWWO.",
            "OWWWWWWWWWWRWWRWWO",
            "OWWWWWWWWWWRRWRWWO",
            "OWWGGWGGWWWWRWWWWO",
            "OWWGGWGGWWWWWWWWWO",
            "OWWWWWWWWWWWWWWWWO",
            "OSSSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOOOO.",
            "...OWO............",
            "....O.............",
        ],
        "fx_mute_bubble_2": [
            "..OOOOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWWWO.",
            "OWWWWWWWWWWRWWRWWO",
            "OWWWWWWWWWWRRWRWWO",
            "OWWGGWGGWGGWRWWWWO",
            "OWWGGWGGWGGWWWWWWO",
            "OWWWWWWWWWWWWWWWWO",
            "OSSSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOOOO.",
            "...OWO............",
            "....O.............",
        ],

        # 3. Music -> Cute speech bubble with bouncing eighth notes (blue <-> lavender)
        "fx_note": [
            "..OOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWO.",
            "OWWWWWBBBBBBBWO.",
            "OWWWWWBWWWWWBWWO",
            "OWWWWWBWWWWWBWWO",
            "OWWWBBBWWWBBBWWO",
            "OWWBBbBWWBBbBWWO",
            "OWWWBBWWWWBBWWWO",
            "OSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOO.",
            "...OWO..........",
            "....O...........",
        ],
        "fx_note_1": [
            "..OOOOOOOOOOOO..",
            ".OWYWWWWWWWWWWWO",
            "OWWWVVVVVVVWWWWO",
            "OWWWVWWWWWVWWWWO",
            "OWWVVVWWWVVVWWWO",
            "OWVVvVWWVVvVWWWO",
            "OWWVVWWWWVVWWWWO",
            "OWWWWWWWWWWWWWWO",
            "OSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOO.",
            "...OWO..........",
            "....O...........",
        ],

        # 4. Charging -> Bright golden bolt inside clean speech bubble
        "fx_bolt": [
            "..OOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWO.",
            "OWWWWWWWYYYWWWWO",
            "OWWWWWWYYYWWWWWO",
            "OWWWWWYYYYYYWWWO",
            "OWWWWWWWYYYWWWWO",
            "OWWWWWWYYyWWWWWO",
            "OWWWWWYYyWWWWWWO",
            "OSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOO.",
            "...OWO..........",
            "....O...........",
        ],
        "fx_bolt_1": [
            "..OOOOOOOOOOOO..",
            ".OWYWWWWWWWWWWWO",
            "OWWWWWWWYYYWWWWO",
            "OWWWWWWYYYWWWWWO",
            "OWWWWWYYYYYYWWWO",
            "OWWWWWWWYYYWWWWO",
            "OWWWWWWYYyWWWWWO",
            "OWWWWWYYyWWYWWWO",
            "OSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOO.",
            "...OWO..........",
            "....O...........",
        ],

        # 5. Low battery -> Speech bubble with blinking red battery
        "fx_lowbat": [
            "..OOOOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWWWO.",
            "OWWOOOOOOOOOOOWWWO",
            "OWWORRWWWWWWOWWWWO",
            "OWWORRWWWWWWOOOWWO",
            "OWWORRWWWWWWOWWWWO",
            "OWWOOOOOOOOOOOWWWO",
            "OSSSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOOOO.",
            "...OWO............",
            "....O.............",
        ],
        "fx_lowbat_1": [
            "..OOOOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWWWO.",
            "OWWOOOOOOOOOOOWWWO",
            "OWWOWWWWWWWWOWWWWO",
            "OWWOWWWWWWWWOOOWWO",
            "OWWOWWWWWWWWOWWWWO",
            "OWWOOOOOOOOOOOWWWO",
            "OSSSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOOOO.",
            "...OWO............",
            "....O.............",
        ],

        # 6. Sleep -> Night-blue rounded bubble with rising Zz
        "fx_zzz": [
            "..OOOOOOOOOOOO..",
            ".ONNNNNNNNNNNNO.",
            "ONNNNNNZZZZZZNNO",
            "ONNZZZZNNNNZNNNO",
            "ONNNNNZNNNZNNNNO",
            "ONNNNZNNNZZZZNNO",
            "ONNNZZZZNNNNNNNO",
            "ONNNNNNNNNNNNNNO",
            "ONnnnnnnnnnnnnNO",
            ".OOONNOOOOOOOOO.",
            "...ONO..........",
            "....O...........",
        ],
        "fx_zzz_1": [
            "..OOOOOOOOOOOO..",
            ".ONNZZZZNNNNNNO.",
            "ONNNNNZNNNNNNNNO",
            "ONNNNZNNNZZZZNNO",
            "ONNNZZZZNNNNZNNO",
            "ONNNNNNNNNNZNNNO",
            "ONNNNNNNNZZZZNNO",
            "ONNNNNNNNNNNNNNO",
            "ONnnnnnnnnnnnnNO",
            ".OOONNOOOOOOOOO.",
            "...ONO..........",
            "....O...........",
        ],

        # 7. Notification / Volume -> Classic RPG "!" bubble
        "fx_alert": [
            "..OOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWO.",
            "OWWWWWWRRWWWWWWO",
            "OWWWWWWRrWWWWWWO",
            "OWWWWWWRrWWWWWWO",
            "OWWWWWWRRWWWWWWO",
            "OWWWWWWWWWWWWWWO",
            "OWWWWWWRrWWWWWWO",
            "OSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOO.",
            "...OWO..........",
            "....O...........",
        ],
        "fx_alert_1": [
            "..OOOOOOOOOOOO..",
            ".OWWYWWWWWWYWWWO",
            "OWWWWWWRRWWWWWWO",
            "OWWWWWWRrWWWWWWO",
            "OWWWWWWRrWWWWWWO",
            "OWWWWWWRRWWWWWWO",
            "OWWWWWWWWWWWWWWO",
            "OWWWWWWRrWWWWWWO",
            "OSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOO.",
            "...OWO..........",
            "....O...........",
        ],

        # 8. Drag / Fling -> Cute >_< panic expression bubble
        "fx_dizzy": [
            "..OOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWO.",
            "OWWBBWWWWWWBBWWO",
            "OWWWBBWWWWBBWWWO",
            "OWWBBWWWWWWBBWWO",
            "OWWWWWBBBBWWWWWO",
            "OWWWWBWWWWBWWWWO",
            "OWWWWWWWWWWWWWWO",
            "OSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOO.",
            "...OWO..........",
            "....O...........",
        ],
        "fx_dizzy_1": [
            "..OOOOOOOOOOOO..",
            ".OWWWWWWWWWWWWO.",
            "OWWRRWWWWWWRRWWO",
            "OWWWRRWWWWRRWWWO",
            "OWWRRWWWWWWRRWWO",
            "OWWWWWWWWWWWWWWO",
            "OWWWWRRRRRRWWWWO",
            "OWWWWWWWWWWWWWWO",
            "OSSSSSSSSSSSSSSO",
            ".OOOWWOOOOOOOOO.",
            "...OWO..........",
            "....O...........",
        ],
    }


def build_preview(images: list[tuple[str, Image.Image]]) -> None:
    cols = 4
    rows = (len(images) + cols - 1) // cols
    cell_w, cell_h = 150, 110
    canvas = Image.new("RGBA", (cols * cell_w, rows * cell_h), (48, 52, 66, 255))
    draw = ImageDraw.Draw(canvas)

    for i, (name, img) in enumerate(images):
        r, c = divmod(i, cols)
        ox, oy = c * cell_w, r * cell_h
        for ty in range(0, cell_h - 24, 12):
            for tx in range(0, cell_w, 12):
                col = (64, 70, 88, 255) if ((tx // 12 + ty // 12) % 2 == 0) else (52, 56, 72, 255)
                draw.rectangle([ox + tx, oy + ty, ox + min(tx + 12, cell_w), oy + min(ty + 12, cell_h - 24)], fill=col)

        big = img.resize((img.width * 2, img.height * 2), Image.Resampling.NEAREST)
        px = ox + (cell_w - big.width) // 2
        py = oy + (cell_h - 24 - big.height) // 2
        canvas.alpha_composite(big, (px, py))
        draw.text((ox + 8, oy + cell_h - 18), name, fill=(240, 244, 250, 255))

    canvas.convert("RGB").save(PREVIEW_PATH, "PNG")
    print(f"[ok] Saved FX preview: {PREVIEW_PATH}")


def main() -> None:
    FX_DIR.mkdir(parents=True, exist_ok=True)
    for old in FX_DIR.glob("*.png"):
        old.unlink()

    bubbles = make_bubbles()
    rendered: list[tuple[str, Image.Image]] = []
    for name, rows in bubbles.items():
        img = render_grid(rows, scale=2)
        img.save(FX_DIR / f"{name}.png", "PNG", optimize=True)
        rendered.append((name, img))

    build_preview(rendered)
    print(f"[ok] Generated {len(rendered)} crisp FX emotion frames in {FX_DIR}")


if __name__ == "__main__":
    main()
