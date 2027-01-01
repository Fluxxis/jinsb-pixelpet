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


def encode_sprite_b64(path: Path, max_height: int | None = None) -> str:
    img = Image.open(path).convert("RGBA")
    if max_height is not None and img.height > max_height:
        scale = max_height / img.height
        nw = max(1, int(round(img.width * scale)))
        nh = max(1, int(round(img.height * scale)))
        img = img.resize((nw, nh), Image.Resampling.NEAREST)
    quantized = img.quantize(colors=128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    buf = io.BytesIO()
    quantized.save(buf, "PNG", optimize=True)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def build_embedded_assets_block() -> str:
    catalog = json.loads((RES / "catalog.json").read_text(encoding="utf-8"))
    chars_b64: dict[str, str] = {}
    char_order: list[str] = []
    for entry in catalog["characters"]:
        cid = entry["id"]
        char_path = RES / entry["image"]
        chars_b64[cid] = encode_sprite_b64(char_path, max_height=110)
        char_order.append(cid)

    fx_b64: dict[str, str] = {}
    for fx_path in sorted((RES / "fx").glob("*.png")):
        fx_b64[fx_path.stem] = encode_sprite_b64(fx_path, max_height=None)

    return (
        f"const CHARS_B64 = {json.dumps(chars_b64, separators=(',', ':'))};\n"
        f"const FX_B64 = {json.dumps(fx_b64, separators=(',', ':'))};\n"
        f"const CHAR_ORDER = {json.dumps(char_order, separators=(',', ':'))};"
    )


def inject_embedded_assets(tweak_js: str) -> str:
    placeholder = (
        "const CHARS_B64 = {};\n"
        "const FX_B64 = {};\n"
        "const CHAR_ORDER = [];"
    )
    if placeholder not in tweak_js:
        raise RuntimeError("Missing embedded assets placeholder in tweak.js")
    return tweak_js.replace(placeholder, build_embedded_assets_block(), 1)


def main() -> None:
    pet_icon = SRC / "tweaks" / "PixelPet" / "icon.png"
    make_square_icon(CAT_ICON, pet_icon, 128)
    if not (SRC / "icon.png").exists():
        make_square_icon(CAT_ICON, SRC / "icon.png", 128)

    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "packages").mkdir(parents=True, exist_ok=True)
    (OUT / "icons").mkdir(parents=True, exist_ok=True)

    src_meta = json.loads((SRC / "source.json").read_text(encoding="utf-8"))
    shutil.copyfile(SRC / "icon.png", OUT / "icon.png")

    index_keys = ("id", "name", "version", "author", "description", "section", "only", "app")
    packages = []
    tweak_root = SRC / "tweaks"
    for pkg_dir in sorted(p for p in tweak_root.iterdir() if p.is_dir()):
        meta_path = pkg_dir / "package.json"
        js_path = pkg_dir / "tweak.js"
        if not meta_path.is_file() or not js_path.is_file():
            continue
        pkg_meta = json.loads(meta_path.read_text(encoding="utf-8"))
        raw_js = js_path.read_text(encoding="utf-8")
        if pkg_meta.get("id") == "com.fluxxis.pixelpet":
            raw_js = inject_embedded_assets(raw_js)

        body = {k: pkg_meta[k] for k in index_keys if k in pkg_meta}
        body["prefs"] = pkg_meta.get("prefs", [])
        body["script"] = raw_js
        data = json.dumps(body, ensure_ascii=False, indent=1).encode("utf-8")
        if len(data) > 2 * 1024 * 1024:
            raise RuntimeError(f"{pkg_meta['id']} package exceeds 2 MB ({len(data)} bytes)")

        rel = f"packages/{pkg_meta['id']}-{pkg_meta['version']}.json"
        (OUT / rel).write_bytes(data)

        entry = {k: pkg_meta[k] for k in index_keys if k in pkg_meta}
        entry["file"] = rel
        entry["sha256"] = hashlib.sha256(data).hexdigest()
        icon_src = pkg_dir / "icon.png"
        if icon_src.is_file():
            icon_rel = f"icons/{pkg_meta['id']}.png"
            shutil.copyfile(icon_src, OUT / icon_rel)
            entry["icon"] = icon_rel
        packages.append(entry)
        print(f"[ok] {pkg_meta['id']} {pkg_meta['version']} ({len(data)} bytes)")

    repo = {
        "name": src_meta["name"],
        "description": src_meta.get("description", ""),
        "icon": "icon.png",
        "packages": packages,
    }
    (OUT / "repo.json").write_text(json.dumps(repo, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"[ok] Built {OUT / 'repo.json'} ({len(packages)} packages)")


if __name__ == "__main__":
    main()
