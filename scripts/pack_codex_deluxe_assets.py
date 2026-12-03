"""
Packs all 90 finished Codex Deluxe & Story v3.4 art assets from `art_pipeline/concepts/`
into optimized web-ready files under `public/assets/`, keeping total footprint < 5 MB!
"""
from pathlib import Path
from PIL import Image

ROOT = Path(r"I:\antigravity cli\钓鱼大冒险")
SRC = ROOT / "art_pipeline" / "concepts"
DST = ROOT / "public" / "assets"

packed = []


def ensure_rgba_icon(src_path: Path, dst_path: Path, size: int = 128):
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src_path) as im:
        im = im.convert("RGBA")
        im.thumbnail((size, size), Image.Resampling.LANCZOS)
        # Keep crisp RGBA transparent PNG with zlib optimize
        im.save(dst_path, format="PNG", optimize=True)
    packed.append((dst_path, dst_path.stat().st_size))


def ensure_jpg(src_path: Path, dst_path: Path, max_w: int, max_h: int, quality: int = 86):
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src_path) as im:
        if im.mode in ("RGBA", "LA", "P"):
            bg = Image.new("RGB", im.size, (248, 240, 224))
            rgba = im.convert("RGBA")
            bg.paste(rgba, mask=rgba.split()[-1])
            im = bg
        else:
            im = im.convert("RGB")
        im.thumbnail((max_w, max_h), Image.Resampling.LANCZOS)
        im.save(dst_path, format="JPEG", quality=quality, optimize=True, progressive=True)
    packed.append((dst_path, dst_path.stat().st_size))


def ensure_square_tex(src_path: Path, dst_path: Path, size: int = 512, quality: int = 88):
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src_path) as im:
        im = im.convert("RGB")
        if im.size != (size, size):
            im = im.resize((size, size), Image.Resampling.LANCZOS)
        im.save(dst_path, format="JPEG", quality=quality, optimize=True, progressive=True)
    packed.append((dst_path, dst_path.stat().st_size))


# 1. 53 Transparent Deluxe Icons -> public/assets/icons/<category>/
icons_root = SRC / "icons_deluxe"
for cat_dir in sorted(icons_root.iterdir()):
    if not cat_dir.is_dir():
        continue
    for png in sorted(cat_dir.glob("*.png")):
        # Note: goods go into public/assets/icons/goods/ alongside existing goods icons!
        out_dir = DST / "icons" / cat_dir.name
        size = 160 if cat_dir.name in ("crests", "cosmetics") else 128
        ensure_rgba_icon(png, out_dir / png.name, size=size)

# 2. 3 Player Seasonal Outfit Portraits -> public/assets/portraits/player/
for png in sorted((SRC / "portraits_player_outfits").glob("*.png")):
    ensure_rgba_icon(png, DST / "portraits" / "player" / png.name, size=256)

# 3. 5 Deluxe UI Illustrations (4 seasonal morning postcards + 1 Stillwater island map)
ui_root = SRC / "ui_deluxe"
for png in sorted(ui_root.glob("*.png")):
    if "map" in png.stem:
        ensure_jpg(png, DST / "ui" / f"{png.stem}.jpg", 1280, 1280, quality=88)
    else:
        ensure_jpg(png, DST / "ui" / f"{png.stem}.jpg", 960, 480, quality=86)

# 4. 6 Seamless PBR Textures v3.3 -> public/assets/textures/ghibli/
for png in sorted((SRC / "textures_pbr_v33").glob("*.png")):
    ensure_square_tex(png, DST / "textures" / "ghibli" / f"{png.stem}.jpg", size=512, quality=88)

# 5. 5 Key Art & 4-Season Paintovers -> public/assets/ui/key_art/
for png in sorted((SRC / "key_art").glob("*.png")):
    ensure_jpg(png, DST / "ui" / "key_art" / f"{png.stem}.jpg", 1280, 760, quality=85)

# 6. 18 Story v3.4 Assets (6 watercolor story plates + 12 keepsakes/relics)
for png in sorted((SRC / "story_v34" / "plates").glob("*.png")):
    ensure_jpg(png, DST / "ui" / "story" / f"{png.stem}.jpg", 960, 560, quality=85)
for png in sorted((SRC / "story_v34" / "keepsakes").glob("*.png")):
    ensure_rgba_icon(png, DST / "icons" / "keepsakes" / png.name, size=128)

total_bytes = sum(sz for _, sz in packed)
print(f"Packed {len(packed)} Codex Deluxe assets cleanly -> {total_bytes / (1024 * 1024):.2f} MB total!")
for p, sz in packed[:10]:
    print(f"  sample: {p.relative_to(DST)} ({sz / 1024:.1f} KB)")
