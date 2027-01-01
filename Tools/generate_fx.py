#!/usr/bin/env python3
"""Generate crisp pixel-art FX overlay icons for PixelPet states."""

from __future__ import annotations

from pathlib import Path
from PIL import Image

FX_DIR = Path(__file__).resolve().parent.parent / "Resources" / "PixelPet" / "fx"


def render_grid(rows: list[str], palette: dict[str, tuple[int, int, int, int]], scale: int = 1) -> Image.Image:
    h = len(rows)
    w = max(len(r) for r in rows)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in palette:
                px[x, y] = palette[ch]
    if scale > 1:
        img = img.resize((w * scale, h * scale), Image.Resampling.NEAREST)
    return img


def main() -> None:
    FX_DIR.mkdir(parents=True, exist_ok=True)
    S = 2  # 2x pixel scale keeps files tiny while crisp on Retina

    # 1. zZ sleep bubble
    zzz = render_grid(
        [
            "....OOOOO",
            "...OCCCCO",
            "......OCO",
            "OOOO.OCO.",
            "OCCOOCO..",
            "..OCOCCCC",
            ".OCOOOOOO",
            "OCCC.....",
            "OOOO.....",
        ],
        {"O": (20, 26, 46, 255), "C": (176, 212, 255, 255)},
        scale=S,
    )
    zzz.save(FX_DIR / "fx_zzz.png")

    # 2. Charging lightning bolt
    bolt = render_grid(
        [
            "....OO...",
            "...OYO...",
            "..OYYO...",
            ".OYYYO...",
            "OYYYYYYO.",
            "...OYYO..",
            "..OYYO...",
            "..OYO....",
            ".OO......",
        ],
        {"O": (40, 28, 8, 255), "Y": (255, 224, 72, 255)},
        scale=S,
    )
    bolt.save(FX_DIR / "fx_bolt.png")

    # 3. Heart (tap reaction)
    heart = render_grid(
        [
            ".OO...OO.",
            "OPPP.PPPO",
            "OPWPPPPPO",
            "OPPPPPPP0".replace("0", "O"),
            ".OPPPPPO.",
            "..OPPPO..",
            "...OPO...",
            "....O....",
        ],
        {
            "O": (70, 18, 36, 255),
            "P": (255, 114, 162, 255),
            "W": (255, 218, 232, 255),
        },
        scale=S,
    )
    heart.save(FX_DIR / "fx_heart.png")

    # 4. Alert / Notification (!)
    alert = render_grid(
        [
            ".OOO.",
            "ORWRO",
            "ORWRO",
            "ORRRO",
            ".ORO.",
            "..O..",
            ".ORO.",
            "..O..",
        ],
        {
            "O": (50, 12, 18, 255),
            "R": (255, 86, 86, 255),
            "W": (255, 232, 232, 255),
        },
        scale=S,
    )
    alert.save(FX_DIR / "fx_alert.png")

    # 5. Silent-mode sulking muted speech bubble (...) with red X
    mute = render_grid(
        [
            ".OOOOOOOOOOO.",
            "OWWWWWWWWWWW0".replace("0", "O"),
            "OW.D.D.D.R.RO",
            "OWWWWWWWWW.RO",
            "OW.D.D.D.R.RO",
            "OWWWWWWWWWWW0".replace("0", "O"),
            "..OOO.OOOOOO.",
            "..OWO........",
            "...O.........",
        ],
        {
            "O": (36, 36, 48, 255),
            "W": (248, 248, 252, 255),
            "D": (88, 92, 112, 255),
            "R": (236, 68, 88, 255),
        },
        scale=S,
    )
    mute.save(FX_DIR / "fx_mute_bubble.png")

    # 6. Low battery icon
    lowbat = render_grid(
        [
            ".OOOOOOOOO..",
            "O..........O",
            "O.RR.......OO",
            "O.RR.......OO",
            "O.RR.......OO",
            "O..........O",
            ".OOOOOOOOO..",
        ],
        {
            "O": (34, 24, 28, 255),
            "R": (248, 66, 66, 255),
        },
        scale=S,
    )
    lowbat.save(FX_DIR / "fx_lowbat.png")

    # 7. Music note
    note = render_grid(
        [
            "...OOOOOO",
            "...OMMMMO",
            "...O...MO",
            "...O...MO",
            "...O...MO",
            ".OOO..OOO",
            "OMMO.OMMO",
            "OMMO.OMMO",
            ".OO...OO.",
        ],
        {
            "O": (26, 20, 56, 255),
            "M": (122, 212, 255, 255),
        },
        scale=S,
    )
    note.save(FX_DIR / "fx_note.png")

    print(f"[ok] Generated {len(list(FX_DIR.glob('*.png')))} FX icons in {FX_DIR}")


if __name__ == "__main__":
    main()
