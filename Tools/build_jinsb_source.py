#!/usr/bin/env python3
"""Build public/ jinsb source folder matching 34306/jinsb/tools/make_source.py.

Also quantizes and embeds all 24 character PNGs + 7 FX PNGs directly inside the
generated package script so SpringBoard needs zero network calls.
"""

from __future__ import annotations

import base64
import hashlib
import io
import json
import shutil
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "source"
OUT = ROOT / "public"
RES = ROOT / "Resources" / "PixelPet"
CAT_ICON = RES / "characters" / "animal_cat" / "base.png"


def make_square_icon(src_path: Path, dst_path: Path, size: int = 128) -> None:
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.open(src_path).convert("RGBA")
    canvas = Image.new("RGBA", (size, size), (28, 30, 42, 255))
    scale = min((size - 16) / img.width, (size - 16) / img.height)
    nw = max(1, int(img.width * scale))
    nh = max(1, int(img.height * scale))
    resized = img.resize((nw, nh), Image.Resampling.NEAREST)
    canvas.alpha_composite(resized, ((size - nw) // 2, (size - nh) // 2))
    canvas.save(dst_path, "PNG", optimize=True)


def encode_sprite_b64(path: Path, scale: float = 1.0) -> str:
    img = Image.open(path).convert("RGBA")
    if scale < 1.0:
        nw = max(1, int(round(img.width * scale)))
        nh = max(1, int(round(img.height * scale)))
        img = img.resize((nw, nh), Image.Resampling.NEAREST)
    quantized = img.quantize(colors=96, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    buf = io.BytesIO()
    quantized.save(buf, "PNG", optimize=True)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def build_embedded_assets_block() -> str:
    catalog = json.loads((RES / "catalog.json").read_text(encoding="utf-8"))
    rigs: dict[str, dict] = {}
    char_order: list[str] = []
    for entry in catalog["characters"]:
        cid = entry["id"]
        char_order.append(cid)
        ch_h = max(1, entry["height"])
        scale = min(1.0, 108.0 / ch_h)
        parts_out = []
        for p in entry.get("parts", []):
            part_path = RES / p["image"]
            parts_out.append({
                "n": p["name"],
                "x": p["nx"],
                "y": p["ny"],
                "w": p["nw"],
                "h": p["nh"],
                "ax": p["ax"],
                "ay": p["ay"],
                "b64": encode_sprite_b64(part_path, scale=scale),
            })
        rigs[cid] = {
            "ar": entry["aspectRatio"],
            "parts": parts_out,
        }

    fx_b64: dict[str, str] = {}
    for fx_path in sorted((RES / "fx").glob("*.png")):
        fx_b64[fx_path.stem] = encode_sprite_b64(fx_path, scale=1.0)

    return (
        f"const CHARS_RIG = {json.dumps(rigs, separators=(',', ':'))};\n"
        f"const FX_B64 = {json.dumps(fx_b64, separators=(',', ':'))};\n"
        f"const CHAR_ORDER = {json.dumps(char_order, separators=(',', ':'))};"
    )


def inject_embedded_assets(tweak_js: str) -> str:
    placeholder = (
        "const CHARS_RIG = {};\n"
        "const FX_B64 = {};\n"
        "const CHAR_ORDER = [];"
    )
    if placeholder not in tweak_js:
        raise RuntimeError("Missing embedded assets placeholder in tweak.js")
    return tweak_js.replace(placeholder, build_embedded_assets_block(), 1)


def main() -> None:
    make_square_icon(CAT_ICON, SRC / "icon.png", 128)
    make_square_icon(CAT_ICON, SRC / "tweaks" / "PixelPet" / "icon.png", 128)

    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "packages").mkdir(parents=True, exist_ok=True)
    (OUT / "icons").mkdir(parents=True, exist_ok=True)

    src_meta = json.loads((SRC / "source.json").read_text(encoding="utf-8"))
    shutil.copyfile(SRC / "icon.png", OUT / "icon.png")

    pkg_dir = SRC / "tweaks" / "PixelPet"
    pkg_meta = json.loads((pkg_dir / "package.json").read_text(encoding="utf-8"))
    raw_js = (pkg_dir / "tweak.js").read_text(encoding="utf-8")
    final_js = inject_embedded_assets(raw_js)

    index_keys = ("id", "name", "version", "author", "description", "section", "only", "app")
    body = {k: pkg_meta[k] for k in index_keys if k in pkg_meta}
    body["prefs"] = pkg_meta.get("prefs", [])
    body["script"] = final_js
    data = json.dumps(body, ensure_ascii=False, indent=1).encode("utf-8")

    rel = f"packages/{pkg_meta['id']}-{pkg_meta['version']}.json"
    (OUT / rel).write_bytes(data)

    icon_rel = f"icons/{pkg_meta['id']}.png"
    shutil.copyfile(pkg_dir / "icon.png", OUT / icon_rel)

    entry = {k: pkg_meta[k] for k in index_keys if k in pkg_meta}
    entry["file"] = rel
    entry["sha256"] = hashlib.sha256(data).hexdigest()
    entry["icon"] = icon_rel

    repo = {
        "name": src_meta["name"],
        "description": src_meta.get("description", ""),
        "icon": "icon.png",
        "packages": [entry],
    }
    (OUT / "repo.json").write_text(json.dumps(repo, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"[ok] Built {OUT / 'repo.json'} (pkg_bytes={len(data)}, sha256={entry['sha256'][:12]}...)")


if __name__ == "__main__":
    main()
