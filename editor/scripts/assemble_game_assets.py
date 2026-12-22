#!/usr/bin/env python3
"""
Assemble & wire all generated visual assets (176 scene/CG shots + all character portraits)
into editor/saves/project.json and optimize them to fast-loading WebP under editor/media/game/.
"""
import json
import os
import pathlib
import re
import shutil
import time
from PIL import Image

ROOT = pathlib.Path(r"A:\10_Projects\tj_game")
PIC_DIR = ROOT / "pic"
SCENES_SRC = PIC_DIR / "scenes"
PIPELINE_DIR = ROOT / "pipeline"
EDITOR_DIR = ROOT / "editor"
PROJECT_JSON = EDITOR_DIR / "saves" / "project.json"
BACKUP_DIR = EDITOR_DIR / "saves" / "backups"
GAME_MEDIA_DIR = EDITOR_DIR / "media" / "game"
SCENES_OUT = GAME_MEDIA_DIR / "scenes"
PORTRAITS_OUT = GAME_MEDIA_DIR / "portraits"
AVATARS_OUT = GAME_MEDIA_DIR / "avatars"

SCENES_OUT.mkdir(parents=True, exist_ok=True)
PORTRAITS_OUT.mkdir(parents=True, exist_ok=True)
AVATARS_OUT.mkdir(parents=True, exist_ok=True)
BACKUP_DIR.mkdir(parents=True, exist_ok=True)

TARGET_W, TARGET_H = 1280, 720
PORTRAIT_MAX_H = 920
AVATAR_SIZE = 256


def optimize_scene_image(src: pathlib.Path, dst: pathlib.Path) -> tuple[int, str]:
    """Resize/crop to 1280x720 WebP for crisp 16:9 stage rendering."""
    if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
        with Image.open(src) as im:
            im = im.convert("RGB")
            sw, sh = im.size
            target_ratio = TARGET_W / TARGET_H
            src_ratio = sw / sh
            if abs(src_ratio - target_ratio) > 0.02:
                if src_ratio > target_ratio:
                    new_w = int(sh * target_ratio)
                    left = (sw - new_w) // 2
                    im = im.crop((left, 0, left + new_w, sh))
                else:
                    new_h = int(sw / target_ratio)
                    top = (sh - new_h) // 2
                    im = im.crop((0, top, sw, top + new_h))
            im = im.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
            im.save(dst, "WEBP", quality=86, method=4)
    return dst.stat().st_size, "image/webp"


def optimize_portrait_image(src: pathlib.Path, dst: pathlib.Path, avatar_dst: pathlib.Path) -> tuple[int, int]:
    """Preserve RGBA alpha, resize height <= 920px, also create crisp 256x256 upper-body avatar."""
    if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
        with Image.open(src) as im:
            im = im.convert("RGBA")
            # Trim excess transparent margins slightly? Keep full canvas proportional
            sw, sh = im.size
            if sh > PORTRAIT_MAX_H:
                scale = PORTRAIT_MAX_H / sh
                im_p = im.resize((max(1, int(sw * scale)), PORTRAIT_MAX_H), Image.Resampling.LANCZOS)
            else:
                im_p = im
            im_p.save(dst, "WEBP", quality=90, method=4)

            # Avatar crop: find non-transparent bounding box, focus on upper 45% (head + shoulders)
            bbox = im.getbbox()
            if bbox:
                bx0, by0, bx1, by1 = bbox
                bw = bx1 - bx0
                bh = by1 - by0
                crop_size = max(int(bw * 0.72), int(bh * 0.36))
                cx = (bx0 + bx1) // 2
                top = max(0, by0 - int(crop_size * 0.06))
                left = max(0, min(sw - crop_size, cx - crop_size // 2))
                right = min(sw, left + crop_size)
                bottom = min(sh, top + (right - left))
                av = im.crop((left, top, right, bottom)).resize((AVATAR_SIZE, AVATAR_SIZE), Image.Resampling.LANCZOS)
            else:
                av = im.resize((AVATAR_SIZE, AVATAR_SIZE), Image.Resampling.LANCZOS)
            av.save(avatar_dst, "WEBP", quality=90, method=4)
    return dst.stat().st_size, avatar_dst.stat().st_size


# Character portrait registry
PORTRAIT_SOURCES = {
    "chenyu_neutral": PIC_DIR / "陈屿.png",
    "chenyu_smile": PIC_DIR / "陈屿_1.png",
    "chenyu_shock": PIC_DIR / "陈屿_2.png",
    "chenyu_winter": PIC_DIR / "陈屿_3.png",
    "sutinglan_neutral": PIC_DIR / "苏听澜_0.png",
    "gufei_neutral": PIC_DIR / "顾绯_0.png",
    "songzhixia_neutral": PIC_DIR / "宋知夏_0.png",
    "yanchengzhou_neutral": PIC_DIR / "严承洲_0.png",
    "linyuxuan_neutral": PIC_DIR / "林宇轩_0.png",
    "wangzhili_neutral": PIC_DIR / "王志鱧_0.png",
    "lizhaonan_2009": PIC_DIR / "李兆楠_2009.png",
    "lizhaonan_site": PIC_DIR / "李兆楠_工地.png",
    "guijue_neutral": PIC_DIR / "诡谲_0.png",
    "gupo_neutral": PIC_DIR / "姑婆_0.png",
    "gupo_alt": PIC_DIR / "姑婆_1.png",
    "miaogong_neutral": PIC_DIR / "庙公_2.png",
    "miaogong_alt": PIC_DIR / "庙公_1.png",
}

CHAR_KEY_ALIASES = {
    "chenyu": "chenyu_neutral",
    "sutinglan": "sutinglan_neutral",
    "gufei": "gufei_neutral",
    "songzhixia": "songzhixia_neutral",
    "yanchengzhou": "yanchengzhou_neutral",
    "linyuxuan": "linyuxuan_neutral",
    "wangzhili": "wangzhili_neutral",
    "lizhaonan": "lizhaonan_2009",
    "guijue": "guijue_neutral",
    "gupo": "gupo_neutral",
    "miaogong": "miaogong_neutral",
}

SPEAKER_TO_CHAR = {
    "陈屿": "chenyu",
    "苏听澜": "sutinglan",
    "顾绯": "gufei",
    "宋知夏": "songzhixia",
    "严承洲": "yanchengzhou",
    "林宇轩": "linyuxuan",
    "王志鱧": "wangzhili",
    "李兆楠": "lizhaonan",
    "诡谲": "guijue",
    "姑婆": "gupo",
    "老庙公": "miaogong",
    "庙公": "miaogong",
}


def parse_beats_spec(beats_str: str) -> list[tuple[str, int, int]]:
    """Parse strings like 'A1_01 [32-36], A1_01_3 [00-06]' -> [('A1_01', 32, 36), ('A1_01_3', 0, 6)]."""
    if not beats_str:
        return []
    out = []
    for m in re.finditer(r"([A-Za-z0-9_]+)\s*\[(\d+)(?:\s*-\s*(\d+))?\]", beats_str):
        nid = m.group(1)
        s = int(m.group(2))
        e = int(m.group(3)) if m.group(3) is not None else s
        out.append((nid, s, e))
    return out


def resolve_portrait_key(char_key: str, expr: str, node_id: str) -> str:
    if char_key == "chenyu":
        if expr == "smile":
            return "chenyu_smile"
        if expr == "shock":
            return "chenyu_shock"
        if node_id.startswith(("P_02", "P_03", "A2_", "A3_")):
            return "chenyu_winter"
        return "chenyu_neutral"
    if char_key == "lizhaonan":
        if node_id.startswith(("P_03", "A2_")):
            return "lizhaonan_site"
        return "lizhaonan_2009"
    return CHAR_KEY_ALIASES.get(char_key, "chenyu_neutral")


def map_builtin_id(asset_id: str | None, kind: str, node_id: str) -> str | None:
    if not asset_id or not asset_id.startswith("builtin:"):
        return asset_id
    # e.g. builtin:sprite-sutinglan-neutral or builtin:avatar-chenyu-shock
    m = re.match(r"builtin:(?:sprite|avatar)-([a-z]+)-([a-z]+)", asset_id)
    if m:
        char_key, expr = m.group(1), m.group(2)
        pkey = resolve_portrait_key(char_key, expr, node_id)
        prefix = "local:av_" if kind == "avatar" else "local:sp_"
        return f"{prefix}{pkey}"
    return None


def main():
    print("1. Backing up editor/saves/project.json ...")
    ts = time.strftime("%Y%m%d_%H%M%S")
    backup_path = BACKUP_DIR / f"project_before_wire_{ts}.json"
    shutil.copy2(PROJECT_JSON, backup_path)
    print(f"   Saved backup -> {backup_path}")

    proj = json.loads(PROJECT_JSON.read_text(encoding="utf-8"))
    local_assets = proj.setdefault("localAssets", {})
    now_ms = int(time.time() * 1000)

    # 2. Optimize all character portraits & avatars
    print("2. Optimizing character portraits & avatars ...")
    for pkey, src in PORTRAIT_SOURCES.items():
        if not src.exists():
            print(f"   WARNING: missing portrait {src}")
            continue
        sp_dst = PORTRAITS_OUT / f"{pkey}.webp"
        av_dst = AVATARS_OUT / f"{pkey}.webp"
        sp_size, av_size = optimize_portrait_image(src, sp_dst, av_dst)
        local_assets[f"local:sp_{pkey}"] = {
            "id": f"local:sp_{pkey}",
            "name": f"{src.stem}",
            "kind": "sprite",
            "mimeType": "image/webp",
            "path": f"media/game/portraits/{pkey}.webp",
            "size": sp_size,
            "createdAt": now_ms,
        }
        local_assets[f"local:av_{pkey}"] = {
            "id": f"local:av_{pkey}",
            "name": f"{src.stem}_头像",
            "kind": "avatar",
            "mimeType": "image/webp",
            "path": f"media/game/avatars/{pkey}.webp",
            "size": av_size,
            "createdAt": now_ms,
        }
    print(f"   Registered {len(PORTRAIT_SOURCES)} portraits + avatars.")

    # 3. Load all 8 shotlists and optimize all 176 scene/CG images
    print("3. Optimizing 176 scene & CG images ...")
    exact_beat_map: dict[tuple[str, int], dict] = {}
    node_shots_base: dict[str, list[dict]] = {}
    node_shots_expand: dict[str, list[dict]] = {}
    shot_by_id: dict[str, dict] = {}

    shotlist_files = sorted(PIPELINE_DIR.glob("shotlist_*.json"))
    total_scenes_opt = 0
    for sl_path in shotlist_files:
        data = json.loads(sl_path.read_text(encoding="utf-8"))
        is_expand = "expand" in sl_path.name
        for s in data.get("shots", []):
            sid = s["id"]
            subdir = s.get("output_subdir", "")
            src = (SCENES_SRC / subdir / f"{sid}.png") if subdir else (SCENES_SRC / f"{sid}.png")
            if not src.exists():
                print(f"   WARNING: missing shot PNG {src}")
                continue
            dst = SCENES_OUT / f"{sid}.webp"
            fsize, mime = optimize_scene_image(src, dst)
            total_scenes_opt += 1

            aid = f"local:sc_{sid}"
            local_assets[aid] = {
                "id": aid,
                "name": s.get("title", sid)[:42],
                "kind": "background",
                "mimeType": mime,
                "path": f"media/game/scenes/{sid}.webp",
                "size": fsize,
                "createdAt": now_ms,
            }

            layer_mode = s.get("layer_mode", "")
            shot_type = s.get("shot_type", "")
            # Hide overlay sprites on painted CGs and object inserts!
            hide_sprites = (
                layer_mode == "fused_cg_hide_sprites"
                or (not layer_mode and shot_type in ("cg_with_char", "insert"))
            )
            rec = {
                "id": sid,
                "assetId": aid,
                "node": s.get("node", ""),
                "title": s.get("title", ""),
                "shot_type": shot_type,
                "layer_mode": layer_mode,
                "hide_sprites": hide_sprites,
                "is_expand": is_expand,
            }
            shot_by_id[sid] = rec

            if is_expand:
                node_shots_expand.setdefault(rec["node"], []).append(rec)
                for bnid, bstart, bend in parse_beats_spec(s.get("beats", "")):
                    for bidx in range(bstart, bend + 1):
                        exact_beat_map[(bnid, bidx)] = rec
            else:
                node_shots_base.setdefault(rec["node"], []).append(rec)

    print(f"   Optimized & registered {total_scenes_opt} scene/CG WebP assets.")
    print(f"   Exact beat mappings from expand shotlists: {len(exact_beat_map)} beats.")

    # Helper to find fallback shots for a node
    def get_node_shot_pool(nid: str) -> list[dict]:
        # Special explicit fallbacks for the 2 uncovered nodes
        if nid == "END_C_02":
            return (
                node_shots_base.get("END_C_01", [])
                + node_shots_expand.get("END_C_03", [])
                + node_shots_base.get("END_C_03", [])
            )
        if nid == "CHOICE_BD_SPLIT":
            return node_shots_base.get("END_B_01", []) + node_shots_base.get("A5_01", [])

        pool = list(node_shots_base.get(nid, []))
        # Add empty_bg expand shots if base is empty
        if not pool and nid in node_shots_expand:
            pool = list(node_shots_expand[nid])
        # Try parent prefix (e.g. A1_01_3 -> A1_01)
        if not pool and "_" in nid:
            parts = nid.split("_")
            for k in range(len(parts) - 1, 0, -1):
                pref = "_".join(parts[:k])
                if pref in node_shots_base:
                    pool = list(node_shots_base[pref])
                    break
                if pref in node_shots_expand:
                    pool = list(node_shots_expand[pref])
                    break
        return pool

    # 4. Wire every single node & beat in project.json
    print("4. Wiring all 112 nodes and 1,761 beats ...")
    nodes = proj["nodes"]
    stats = {
        "exact_expand": 0,
        "preserved_local": 0,
        "base_shot_mapped": 0,
        "sprites_upgraded": 0,
        "sprites_hidden_on_cg": 0,
        "avatars_upgraded": 0,
        "remaining_builtin_bg": 0,
        "remaining_builtin_sprite": 0,
    }

    for nid, node in nodes.items():
        if node["type"] in ("title", "condition"):
            continue
        sd = node["sceneData"]
        # Ensure clean full-color cinema presentation
        sd["bgMode"] = "fullscreen"
        sd["bgEnabled"] = True
        style = sd.setdefault("style", {})
        style["colorPresetId"] = "original"
        style["halftone"] = 0
        style["levels"] = 0

        beats = sd.get("beats") or []
        pool = get_node_shot_pool(nid)
        # Prefer establishing/empty shots first in pool
        establishing_pool = [s for s in pool if not s["hide_sprites"]]
        if not establishing_pool:
            establishing_pool = pool

        for i, beat in enumerate(beats):
            beat["colorPresetId"] = "original"

            # A) Background resolution
            chosen_shot = exact_beat_map.get((nid, i))
            hide_sprites = False

            if chosen_shot:
                beat["bgAssetId"] = chosen_shot["assetId"]
                hide_sprites = chosen_shot["hide_sprites"]
                stats["exact_expand"] += 1
            elif (beat.get("bgAssetId") or "").startswith("local:") and beat["bgAssetId"] in local_assets:
                # Preserve existing hand-crafted prologue local asset
                stats["preserved_local"] += 1
            elif pool:
                # Distribute base shots across beats smoothly (change shot every ~6-10 beats)
                if len(pool) == 1:
                    chosen_shot = pool[0]
                else:
                    # First chunk uses establishing shot if available, then cycles through node's shots in order
                    seg_len = max(4, len(beats) // len(pool))
                    s_idx = min(len(pool) - 1, i // seg_len)
                    chosen_shot = pool[s_idx]
                beat["bgAssetId"] = chosen_shot["assetId"]
                hide_sprites = chosen_shot["hide_sprites"]
                stats["base_shot_mapped"] += 1

            # B) Sprite resolution
            if hide_sprites:
                # Painted CG or close-up insert: hide overlay sprites so art is clean!
                if beat.get("sprites") or beat.get("spriteAssetId"):
                    stats["sprites_hidden_on_cg"] += 1
                beat["sprites"] = []
                beat["spriteAssetId"] = None
            else:
                # Upgrade any builtin:sprite-* to real portrait
                if beat.get("spriteAssetId") and str(beat["spriteAssetId"]).startswith("builtin:"):
                    mapped = map_builtin_id(beat["spriteAssetId"], "sprite", nid)
                    beat["spriteAssetId"] = mapped
                    if mapped:
                        stats["sprites_upgraded"] += 1
                if beat.get("sprites"):
                    new_sprites = []
                    for sp in beat["sprites"]:
                        aid = sp.get("assetId", "")
                        if aid.startswith("builtin:"):
                            mapped = map_builtin_id(aid, "sprite", nid)
                            if mapped:
                                sp = dict(sp)
                                sp["assetId"] = mapped
                                stats["sprites_upgraded"] += 1
                                new_sprites.append(sp)
                        elif aid in local_assets:
                            new_sprites.append(sp)
                    beat["sprites"] = new_sprites

            # C) Avatar resolution
            av = beat.get("avatarAssetId")
            if isinstance(av, str) and av.startswith("builtin:"):
                mapped_av = map_builtin_id(av, "avatar", nid)
                beat["avatarAssetId"] = mapped_av
                if mapped_av:
                    beat["avatarEnabled"] = True
                    stats["avatars_upgraded"] += 1
            elif not av and beat.get("nameplateEnabled") and beat.get("speakerName") in SPEAKER_TO_CHAR:
                ck = SPEAKER_TO_CHAR[beat["speakerName"]]
                pkey = resolve_portrait_key(ck, "neutral", nid)
                beat["avatarAssetId"] = f"local:av_{pkey}"
                beat["avatarEnabled"] = True
                stats["avatars_upgraded"] += 1

            # Audit leftovers
            if (beat.get("bgAssetId") or "").startswith("builtin:"):
                stats["remaining_builtin_bg"] += 1
            if str(beat.get("spriteAssetId") or "").startswith("builtin:"):
                stats["remaining_builtin_sprite"] += 1

        # Sync node-level sceneData from beat[0] for crisp graph thumbnails
        if beats:
            sd["bgAssetId"] = beats[0].get("bgAssetId") or sd.get("bgAssetId")
            if sd.get("avatarAssetId", "").startswith("builtin:"):
                sd["avatarAssetId"] = map_builtin_id(sd["avatarAssetId"], "avatar", nid) or ""
            if sd.get("sprites"):
                sd["sprites"] = [
                    {**sp, "assetId": map_builtin_id(sp["assetId"], "sprite", nid) or sp["assetId"]}
                    for sp in sd["sprites"]
                    if not (sp.get("assetId", "").startswith("builtin:") and not map_builtin_id(sp["assetId"], "sprite", nid))
                ]

    proj["updatedAt"] = now_ms
    PROJECT_JSON.write_text(json.dumps(proj, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n=== ASSEMBLY COMPLETE ===")
    for k, v in stats.items():
        print(f"  {k}: {v}")
    print(f"  Total localAssets in project.json: {len(local_assets)}")

    # Total size of optimized media/game
    total_bytes = sum(f.stat().st_size for f in GAME_MEDIA_DIR.rglob("*") if f.is_file())
    print(f"  Total optimized media/game size: {total_bytes / (1024*1024):.1f} MB")


if __name__ == "__main__":
    main()
