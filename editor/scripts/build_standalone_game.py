#!/usr/bin/env python3
"""
Builds the self-contained standalone playable distribution in A:/10_Projects/tj_game/game/
from editor/saves/project.json and editor/media/.
"""
import json
import pathlib
import shutil

ROOT = pathlib.Path(r"A:\10_Projects\tj_game")
EDITOR_DIR = ROOT / "editor"
PROJECT_JSON = EDITOR_DIR / "saves" / "project.json"
GAME_DIR = ROOT / "game"
GAME_DATA_DIR = GAME_DIR / "data"
GAME_MEDIA_DIR = GAME_DIR / "media"

GAME_DATA_DIR.mkdir(parents=True, exist_ok=True)
GAME_MEDIA_DIR.mkdir(parents=True, exist_ok=True)


def main():
    proj = json.loads(PROJECT_JSON.read_text(encoding="utf-8"))
    local_assets = proj.get("localAssets", {})

    # Collect only assets actually referenced by nodes (plus key art for title/endings)
    used_ids = set()
    for node in proj["nodes"].values():
        sd = node.get("sceneData") or {}
        if sd.get("bgAssetId"):
            used_ids.add(sd["bgAssetId"])
        if sd.get("avatarAssetId"):
            used_ids.add(sd["avatarAssetId"])
        for sp in sd.get("sprites") or []:
            if sp.get("assetId"):
                used_ids.add(sp["assetId"])
        for b in sd.get("beats") or []:
            if b.get("bgAssetId"):
                used_ids.add(b["bgAssetId"])
            if b.get("spriteAssetId"):
                used_ids.add(b["spriteAssetId"])
            if b.get("avatarAssetId"):
                used_ids.add(b["avatarAssetId"])
            for sp in b.get("sprites") or []:
                if sp.get("assetId"):
                    used_ids.add(sp["assetId"])

    # Also ensure title screen key art & ending gallery art are included
    extra_key_ids = [
        "local:sc_P03_01_wide_site",
        "local:sc_END_D_E04_wide_harbin_aurora_sky",
        "local:sc_END_A_05_cg_quanzhou_acid_rain",
        "local:sc_END_B_05_cg_southbound_train",
        "local:sc_END_C_04_cg_document_114",
        "local:sc_END_D_05_cg_quanzhou_rooftop_tea",
    ]
    for eid in extra_key_ids:
        if eid in local_assets:
            used_ids.add(eid)

    asset_url_map = {}
    copied = 0
    missing = 0
    for aid in sorted(used_ids):
        meta = local_assets.get(aid)
        if not meta or not meta.get("path"):
            continue
        rel = meta["path"].replace("\\", "/").lstrip("/")
        src = EDITOR_DIR / rel
        if not src.exists():
            print(f"WARNING: missing file {src}")
            missing += 1
            continue
        # Store under game/media/... preserving relative subpath after media/
        sub = rel[len("media/"):] if rel.startswith("media/") else rel
        dst = GAME_MEDIA_DIR / sub
        dst.parent.mkdir(parents=True, exist_ok=True)
        if not dst.exists() or dst.stat().st_size != src.stat().st_size:
            shutil.copy2(src, dst)
            copied += 1
        asset_url_map[aid] = f"media/{sub}"

    # Copy audio directory
    audio_src = EDITOR_DIR / "media" / "game" / "audio"
    audio_dst = GAME_MEDIA_DIR / "game" / "audio"
    audio_dst.mkdir(parents=True, exist_ok=True)
    for f in audio_src.iterdir():
        if f.is_file():
            dst = audio_dst / f.name
            if not dst.exists() or dst.stat().st_size != f.stat().st_size:
                shutil.copy2(f, dst)

    # Compact story payload for fast browser load
    payload = {
        "title": proj["title"],
        "version": proj.get("version", 7),
        "startNodeId": proj["startNodeId"],
        "variables": proj["variables"],
        "nodes": proj["nodes"],
        "assets": asset_url_map,
    }
    out_json = GAME_DATA_DIR / "story.json"
    out_json.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

    # Write 1-click Windows launcher
    bat = GAME_DIR / "Start_Game.bat"
    bat.write_text(
        "@echo off\r\n"
        "chcp 65001 >nul\r\n"
        "echo ====================================================\r\n"
        "echo   方蓝：刺桐雨与冰城初雪 — 正在启动本地游戏服务器...\r\n"
        "echo ====================================================\r\n"
        "cd /d \"%~dp0\"\r\n"
        "start \"\" \"http://127.0.0.1:8765/\"\r\n"
        "python -m http.server 8765 --bind 127.0.0.1\r\n"
        "pause\r\n",
        encoding="utf-8",
    )

    total_mb = sum(f.stat().st_size for f in GAME_DIR.rglob("*") if f.is_file()) / (1024 * 1024)
    print(f"Built standalone game data: {len(asset_url_map)} assets mapped, {copied} copied, {missing} missing.")
    print(f"story.json size: {out_json.stat().st_size / 1024:.1f} KB")
    print(f"Total game/ size: {total_mb:.1f} MB")


if __name__ == "__main__":
    main()
