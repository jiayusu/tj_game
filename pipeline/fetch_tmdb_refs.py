#!/usr/bin/env python3
"""Fetch widescreen movie composition stills from TMDB for each scene in manifest.json."""

import argparse
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parent
MANIFEST_PATH = PIPELINE_DIR / "manifest.json"
ENV_PATH = PIPELINE_DIR / ".env"
REF_ROOT = Path(r"A:\10_Projects\tj_game\pic\ref\tmdb")

TMDB_API_BASE = "https://api.themoviedb.org/3"
TMDB_IMG_BASE = "https://image.tmdb.org/t/p/w1280"


def load_env(path: Path) -> dict[str, str]:
    env: dict[str, str] = {}
    if not path.exists():
        return env
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip()
    return env


def tmdb_get(endpoint: str, token: str, params: dict | None = None) -> dict:
    url = f"{TMDB_API_BASE}{endpoint}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "FanglanPipeline/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_file(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "FanglanPipeline/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        dest.write_bytes(resp.read())


_MOVIE_CACHE: dict[tuple[str, int | None], tuple[int | None, str]] = {}
_IMAGES_CACHE: dict[int, list[dict]] = {}
_USED_PATHS: set[str] = set()


def search_movie_id(query: str, year: int | None, token: str) -> tuple[int | None, str]:
    key = (query, year)
    if key in _MOVIE_CACHE:
        return _MOVIE_CACHE[key]
    params = {"query": query, "include_adult": "false", "language": "en-US", "page": 1}
    if year:
        params["primary_release_year"] = str(year)
    data = tmdb_get("/search/movie", token, params)
    results = data.get("results") or []
    if not results and year:
        params.pop("primary_release_year", None)
        data = tmdb_get("/search/movie", token, params)
        results = data.get("results") or []
    if not results:
        _MOVIE_CACHE[key] = (None, query)
        return None, query
    top = results[0]
    res = (top["id"], top.get("title", query))
    _MOVIE_CACHE[key] = res
    return res


def fetch_backdrops(movie_id: int, token: str, limit: int = 3) -> list[dict]:
    if movie_id not in _IMAGES_CACHE:
        data = tmdb_get(f"/movie/{movie_id}/images", token)
        backdrops = data.get("backdrops") or []
        clean = [
            b
            for b in backdrops
            if b.get("iso_639_1") is None
            and (b.get("width") or 0) >= 1280
            and (b.get("aspect_ratio") or 0) >= 1.5
        ]
        if len(clean) < limit:
            clean = [
                b
                for b in backdrops
                if (b.get("width") or 0) >= 1280 and (b.get("aspect_ratio") or 0) >= 1.5
            ]
        stills_1080 = [b for b in clean if (b.get("width") or 0) == 1920]
        pool = stills_1080 if len(stills_1080) >= limit else clean
        # Real movie framegrabs typically have lower vote_count than celebrity promo banners
        low_vote = [b for b in pool if (b.get("vote_count") or 0) <= 3]
        if len(low_vote) >= limit:
            pool = low_vote
        else:
            pool.sort(key=lambda b: (b.get("vote_count", 0), b.get("vote_average", 0)))
        _IMAGES_CACHE[movie_id] = pool

    pool = _IMAGES_CACHE[movie_id]
    fresh = [b for b in pool if b.get("file_path") not in _USED_PATHS]
    chosen = (fresh if len(fresh) >= limit else pool)[:limit]
    for b in chosen:
        if b.get("file_path"):
            _USED_PATHS.add(b["file_path"])
    return chosen


def process_scene(scene: dict, token: str, per_scene: int, force: bool) -> list[Path]:
    scene_id = scene["id"]
    out_dir = REF_ROOT / scene_id
    meta_path = out_dir / "metadata.json"

    if meta_path.exists() and not force:
        existing = sorted(out_dir.glob("*.jpg"))
        if len(existing) >= per_scene:
            print(f"[SKIP] {scene_id}: already has {len(existing)} stills in {out_dir}")
            return existing

    out_dir.mkdir(parents=True, exist_ok=True)
    if force:
        for old_jpg in out_dir.glob("*.jpg"):
            old_jpg.unlink()
    collected: list[dict] = []
    downloaded_paths: list[Path] = []
    per_movie = max(1, (per_scene + len(scene["tmdb_queries"]) - 1) // len(scene["tmdb_queries"]))

    for mq in scene["tmdb_queries"]:
        if len(collected) >= per_scene:
            break
        q = mq["query"]
        yr = mq.get("year")
        try:
            mid, title = search_movie_id(q, yr, token)
            if not mid:
                print(f"  [WARN] Movie not found on TMDB: {q} ({yr})")
                continue
            frames = fetch_backdrops(mid, token, limit=per_movie)
            for b in frames:
                if len(collected) >= per_scene:
                    break
                idx = len(collected)
                fp = b["file_path"]
                img_url = f"{TMDB_IMG_BASE}{fp}"
                safe_title = "".join(c if c.isalnum() else "_" for c in title)[:28].strip("_")
                dest = out_dir / f"{idx:02d}_{safe_title}.jpg"
                download_file(img_url, dest)
                collected.append(
                    {
                        "index": idx,
                        "file": str(dest),
                        "movie_id": mid,
                        "movie_title": title,
                        "width": b.get("width"),
                        "height": b.get("height"),
                        "aspect_ratio": b.get("aspect_ratio"),
                        "vote_average": b.get("vote_average"),
                        "url": img_url,
                    }
                )
                downloaded_paths.append(dest)
                print(f"  [OK] {scene_id} #{idx}: {title} -> {dest.name} ({b.get('width')}x{b.get('height')})")
            time.sleep(0.15)
        except Exception as e:
            print(f"  [ERR] {scene_id} ({q}): {e}", file=sys.stderr)

    meta_path.write_text(
        json.dumps({"scene_id": scene_id, "title": scene["title"], "stills": collected}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return downloaded_paths


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch TMDB widescreen movie stills for scenes or shotlists")
    parser.add_argument("--shotlist", help="Optional path to a shotlist JSON (e.g. pipeline/shotlist_act1.json)")
    parser.add_argument("--scene", help="Only fetch for a single scene_id / shot_id")
    parser.add_argument("--per-scene", type=int, default=3, help="Number of stills per scene (default: 3)")
    parser.add_argument("--force", action="store_true", help="Re-download even if stills exist")
    args = parser.parse_args()

    env = load_env(ENV_PATH)
    token = os.environ.get("TMDB_READ_TOKEN") or env.get("TMDB_READ_TOKEN")
    if not token:
        print("Error: TMDB_READ_TOKEN not found in pipeline/.env or environment.", file=sys.stderr)
        return 1

    if args.shotlist:
        sl = json.loads(Path(args.shotlist).read_text(encoding="utf-8"))
        scenes = sl["shots"]
    else:
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        scenes = manifest["scenes"]
    if args.scene:
        scenes = [s for s in scenes if s["id"] == args.scene]
        if not scenes:
            print(f"Error: scene_id '{args.scene}' not found.", file=sys.stderr)
            return 1

    print(f"Fetching TMDB movie composition stills for {len(scenes)} item(s)...")
    for s in scenes:
        print(f"\n=== {s['id']} : {s['title']} ===")
        process_scene(s, token, args.per_scene, args.force)

    print("\nDone.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
