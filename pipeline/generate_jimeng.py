#!/usr/bin/env python3
"""Jimeng Canvas CLI (dreamina-canvas) generation pipeline for scenes and character portraits."""

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parent
MANIFEST_PATH = PIPELINE_DIR / "manifest.json"
ENV_PATH = PIPELINE_DIR / ".env"
STATE_PATH = PIPELINE_DIR / "job_state.json"
TMDB_REF_ROOT = Path(r"A:\10_Projects\tj_game\pic\ref\tmdb")
SCENE_OUT_ROOT = Path(r"A:\10_Projects\tj_game\pic\scenes")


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


def load_state() -> dict:
    if STATE_PATH.exists():
        return json.loads(STATE_PATH.read_text(encoding="utf-8"))
    return {"canvasId": "", "uploads": {}, "items": {}}


def save_state(state: dict) -> None:
    STATE_PATH.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def run_cli(cli_path: str, args: list[str], dry_run: bool = False) -> tuple[int, dict]:
    cmd = [cli_path, *args]
    if dry_run:
        print("  [DRY-RUN]", " ".join(f'"{a}"' if " " in a else a for a in cmd))
        return 0, {"ok": True, "dryRun": True}
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    raw = (proc.stdout or "").strip()
    payload: dict = {}
    if raw:
        # Handle possible multi-line output by taking the last JSON object line
        for line in reversed(raw.splitlines()):
            line = line.strip()
            if line.startswith("{") and line.endswith("}"):
                try:
                    payload = json.loads(line)
                    break
                except json.JSONDecodeError:
                    pass
        if not payload:
            try:
                payload = json.loads(raw)
            except json.JSONDecodeError:
                payload = {"raw_stdout": raw, "raw_stderr": proc.stderr}
    else:
        payload = {"raw_stderr": proc.stderr}
    return proc.returncode, payload


def ensure_uploaded(cli_path: str, project_id: str, file_path: Path, state: dict, dry_run: bool) -> str:
    import time, uuid
    key = str(file_path.resolve())
    cached = state["uploads"].get(key)
    if cached:
        print(f"  [CACHE] Reusing uploaded ref: {file_path.name} -> {cached}")
        return cached

    if not file_path.exists():
        raise FileNotFoundError(f"Reference image not found: {file_path}")

    res_uuid = str(uuid.uuid4())
    last_resp: dict = {}
    for attempt in range(1, 4):
        print(f"  [UPLOAD attempt {attempt}/3] {file_path.name} ...")
        code, resp = run_cli(
            cli_path,
            [
                "resource",
                "upload",
                "--project-id",
                project_id,
                "--resource-id",
                res_uuid,
                "--file",
                str(file_path),
                "--import-kind",
                "local_upload",
                "--non-interactive",
                "--format",
                "json",
            ],
            dry_run=dry_run,
        )
        if dry_run:
            return f"dry_res_{file_path.stem}"
        if code == 0 and resp.get("ok"):
            res_id = resp["data"]["resourceId"]
            state["uploads"][key] = res_id
            save_state(state)
            print(f"  [OK] Uploaded -> {res_id}")
            return res_id
        last_resp = resp
        # On 40012 keep same res_uuid; check stderr/error for resourceId
        print(f"  [WARN] Upload attempt {attempt} failed (exit {code}): {json.dumps(resp, ensure_ascii=False)}", file=sys.stderr)
        time.sleep(2 * attempt)
    raise RuntimeError(f"Upload failed after 3 attempts: {json.dumps(last_resp, ensure_ascii=False)}")


def pick_scene_ref(scene: dict, ref_index: int) -> Path:
    ref_dir = TMDB_REF_ROOT / scene["id"]
    stills = sorted(ref_dir.glob("*.jpg"))
    if stills:
        idx = min(ref_index, len(stills) - 1)
        return stills[idx]
    fallback = scene.get("local_ref_fallback")
    if fallback and Path(fallback).exists():
        return Path(fallback)
    raise FileNotFoundError(
        f"No TMDB stills in {ref_dir} and no local fallback. Run fetch_tmdb_refs.py --scene {scene['id']} first."
    )


def submit_and_download(
    cli_path: str,
    project_id: str,
    item_key: str,
    title: str,
    model: str,
    ratio: str,
    resolution: str,
    prompt: str,
    ref_ids: list[str],
    output_path: Path,
    state: dict,
    background: str | None = None,
    credit_ceiling: int | None = None,
    dry_run: bool = False,
) -> bool:
    item_state = state["items"].get(item_key, {})

    # If we already have a saved nodeId + submitId awaiting credit approval, resume with node run
    if item_state.get("status") == "awaiting_credit_approval" and credit_ceiling is not None:
        node_id = item_state["nodeId"]
        submit_id = item_state["submitId"]
        print(f"  [RESUME] Running saved node {node_id} with credit ceiling {credit_ceiling}...")
        run_args = [
            "node",
            "run",
            "--project-id",
            project_id,
            "--node-id",
            node_id,
            "--submit-id",
            submit_id,
            "--credit-ceiling",
            str(credit_ceiling),
            "--non-interactive",
            "--format",
            "json",
        ]
        code, resp = run_cli(cli_path, run_args, dry_run=dry_run)
    else:
        gen_mode = "i2i" if ref_ids else "t2i"
        create_args = [
            "node",
            "create",
            "image",
            "--project-id",
            project_id,
            "--mode",
            gen_mode,
            "--model",
            model,
            "--ratio",
            ratio,
            "--resolution",
            resolution,
            "--count",
            "1",
            "--title",
            title,
            "--prompt",
            prompt,
            "--run",
            "--non-interactive",
            "--format",
            "json",
        ]
        if background:
            create_args.extend(["--background", background])
        for rid in ref_ids:
            create_args.extend(["--ref", f"res:{rid}"])
        if credit_ceiling is not None:
            create_args.extend(["--credit-ceiling", str(credit_ceiling)])

        print(f"  [CREATE+RUN] {title} ({model}, {ratio}, {resolution})...")
        code, resp = run_cli(cli_path, create_args, dry_run=dry_run)

    if dry_run:
        return True

    if code == 10:
        # Credit approval required; node is already saved, no credits spent
        cc = resp.get("creditConfirmation") or {}
        pd_items = (resp.get("partialData") or {}).get("items") or [{}]
        first = pd_items[0]
        state["items"][item_key] = {
            "status": "awaiting_credit_approval",
            "nodeId": first.get("nodeId"),
            "submitId": first.get("submitId"),
            "minimumCreditCeiling": cc.get("minimumCreditCeiling"),
            "reason": cc.get("reason"),
            "outputPath": str(output_path),
        }
        save_state(state)
        print(
            f"  [APPROVAL NEEDED] {item_key}: minimumCreditCeiling={cc.get('minimumCreditCeiling')} "
            f"(nodeId={first.get('nodeId')}, submitId={first.get('submitId')})"
        )
        return False

    if code != 0 or not resp.get("ok"):
        print(f"  [ERR] Submit failed (exit {code}): {json.dumps(resp, ensure_ascii=False)}", file=sys.stderr)
        return False

    data = resp.get("data") or {}
    sub = data.get("submission") or {}
    node_id = (data.get("node") or {}).get("nodeId") or item_state.get("nodeId")
    submit_id = sub.get("submitId") or (sub.get("identity") or {}).get("value") or item_state.get("submitId")
    if not submit_id and "items" in data and data["items"]:
        submit_id = data["items"][0].get("submitId")
    if not submit_id:
        print(f"  [ERR] Could not find submitId in response: {json.dumps(resp, ensure_ascii=False)}", file=sys.stderr)
        return False

    state["items"][item_key] = {
        "status": "submitted",
        "nodeId": node_id,
        "submitId": submit_id,
        "outputPath": str(output_path),
    }
    save_state(state)
    print(f"  [SUBMITTED] submitId={submit_id}. Waiting for completion...")

    wcode, wresp = run_cli(
        cli_path,
        ["operation", "wait", submit_id, "--project-id", project_id, "--non-interactive", "--format", "json"],
    )
    if wcode != 0 or not wresp.get("ok"):
        print(f"  [ERR] Wait failed (exit {wcode}): {json.dumps(wresp, ensure_ascii=False)}", file=sys.stderr)
        return False

    # Locate generated resourceId from operation wait response
    wdata = wresp.get("data") or {}
    res_id = None
    for candidate_list_key in ("resources", "results", "outputs"):
        items = wdata.get(candidate_list_key)
        if isinstance(items, list) and items:
            first = items[0]
            res_id = first.get("resourceId") or first.get("id")
            if res_id:
                break
    if not res_id:
        op = wdata.get("operation") or {}
        for r in op.get("resources") or []:
            res_id = r.get("resourceId") or r.get("id")
            if res_id:
                break
    if not res_id:
        res_id = wdata.get("resourceId") or wdata.get("selectedResourceId")
    if not res_id:
        # Deep fallback search for resourceId key
        def find_rid(obj):
            if isinstance(obj, dict):
                if "resourceId" in obj and isinstance(obj["resourceId"], str):
                    return obj["resourceId"]
                for v in obj.values():
                    found = find_rid(v)
                    if found:
                        return found
            elif isinstance(obj, list):
                for v in obj:
                    found = find_rid(v)
                    if found:
                        return found
            return None
        res_id = find_rid(wdata)

    if not res_id:
        print(f"  [ERR] Wait succeeded but no resourceId found: {json.dumps(wresp, ensure_ascii=False)}", file=sys.stderr)
        return False

    state["items"][item_key] = {
        "status": "generated_pending_download",
        "nodeId": node_id,
        "submitId": submit_id,
        "selectedResourceId": res_id,
        "outputPath": str(output_path),
    }
    save_state(state)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    if output_path.exists():
        output_path.unlink()
    import time
    for attempt in range(1, 5):
        print(f"  [DOWNLOAD attempt {attempt}/4] resourceId={res_id} -> {output_path}")
        dcode, dresp = run_cli(
            cli_path,
            [
                "resource",
                "download",
                res_id,
                "--project-id",
                project_id,
                "--output",
                str(output_path),
                "--non-interactive",
                "--format",
                "json",
            ],
        )
        if dcode == 0 and dresp.get("ok"):
            break
        print(f"  [WARN] Download attempt {attempt} failed (exit {dcode}): {json.dumps(dresp, ensure_ascii=False)}", file=sys.stderr)
        time.sleep(2 * attempt)
    else:
        print(f"  [ERR] Download failed after 4 attempts for resourceId={res_id}", file=sys.stderr)
        return False

    state["items"][item_key]["status"] = "completed"
    save_state(state)
    print(f"  [DONE] Saved to {output_path}")
    return True


def generate_scene(scene: dict, manifest: dict, cli_path: str, project_id: str, state: dict, args) -> bool:
    subdir = scene.get("output_subdir")
    output_path = (SCENE_OUT_ROOT / subdir / f"{scene['id']}.png") if subdir else (SCENE_OUT_ROOT / f"{scene['id']}.png")
    if output_path.exists() and not args.force:
        print(f"[SKIP] Scene {scene['id']} already exists at {output_path}")
        return True

    ref_ids: list[str] = []
    prefix = ""
    if not args.no_tmdb_ref:
        ref_file = pick_scene_ref(scene, args.ref_index)
        print(f"\n=== Scene: {scene['id']} ({scene['title']}) | Ref: {ref_file.name} ===")
        ref_id = ensure_uploaded(cli_path, project_id, ref_file, state, args.dry_run)
        ref_ids.append(ref_id)
        prefix = f"以{{{{res:{ref_id}}}}}为电影构图与空间透视参考。"
    else:
        print(f"\n=== Scene: {scene['id']} ({scene['title']}) | Mode: no-tmdb-ref ===")

    prompt_body = scene["prompt"]
    for idx, cpath in enumerate(scene.get("char_refs") or []):
        cid = ensure_uploaded(cli_path, project_id, Path(cpath), state, args.dry_run)
        ref_ids.append(cid)
        prompt_body = prompt_body.replace(f"{{{{char_{idx}}}}}", f"{{{{res:{cid}}}}}")

    full_prompt = (
        f"{prefix}{prompt_body}"
        f"【专业电影调色方案】{scene['color_grading']}"
        f"【画面质感】{manifest['style_anchors']['scene_film_suffix']}"
    )
    defaults = manifest["defaults"]
    return submit_and_download(
        cli_path=cli_path,
        project_id=project_id,
        item_key=f"scene:{scene['id']}",
        title=f"场景-{scene['id']}-{scene['title']}",
        model=defaults["model"],
        ratio=defaults["scene_ratio"],
        resolution=defaults["resolution"],
        prompt=full_prompt,
        ref_ids=ref_ids,
        output_path=output_path,
        state=state,
        background=None,
        credit_ceiling=args.credit_ceiling,
        dry_run=args.dry_run,
    )


def generate_portrait(portrait: dict, manifest: dict, cli_path: str, project_id: str, state: dict, args) -> bool:
    output_path = Path(portrait["output"])
    if output_path.exists() and not args.force:
        print(f"[SKIP] Portrait {portrait['id']} already exists at {output_path}")
        return True

    print(f"\n=== Portrait: {portrait['id']} ({portrait['name']} · {portrait['variant']}) ===")
    ref_ids: list[str] = []
    style_ref_paths = portrait.get("style_refs") or manifest["style_anchors"]["portrait_refs"]
    for p in style_ref_paths:
        rid = ensure_uploaded(cli_path, project_id, Path(p), state, args.dry_run)
        ref_ids.append(rid)

    prompt = portrait["prompt"]
    for idx, rid in enumerate(ref_ids):
        prompt = prompt.replace(f"{{{{ref_{idx}}}}}", f"{{{{res:{rid}}}}}")

    defaults = manifest["defaults"]
    return submit_and_download(
        cli_path=cli_path,
        project_id=project_id,
        item_key=f"portrait:{portrait['id']}",
        title=f"立绘-{portrait['id']}",
        model=defaults["model"],
        ratio=defaults["portrait_ratio"],
        resolution=defaults["resolution"],
        prompt=prompt,
        ref_ids=ref_ids,
        output_path=output_path,
        state=state,
        background=defaults["portrait_background"],
        credit_ceiling=args.credit_ceiling,
        dry_run=args.dry_run,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate scenes and portraits via Jimeng Canvas CLI")
    parser.add_argument("--type", choices=["scene", "portrait"], required=True)
    parser.add_argument("--shotlist", help="Optional shotlist JSON path (e.g. pipeline/shotlist_act1.json) for --type scene")
    parser.add_argument("--id", help="Specific scene_id or portrait_id to generate")
    parser.add_argument("--all", action="store_true", help="Generate all items of the chosen type")
    parser.add_argument("--ref-index", type=int, default=0, help="Which TMDB still index to use (default: 0)")
    parser.add_argument("--no-tmdb-ref", action="store_true", help="Skip TMDB reference image (use t2i or char_refs only)")
    parser.add_argument("--credit-ceiling", type=int, default=None, help="Approved max credits ceiling")
    parser.add_argument("--dry-run", action="store_true", help="Print CLI commands without running")
    parser.add_argument("--force", action="store_true", help="Overwrite existing output files")
    args = parser.parse_args()

    if not args.id and not args.all:
        parser.error("Provide either --id <ID> or --all")

    env = load_env(ENV_PATH)
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    cli_path = os.environ.get("JIMENG_CLI") or env.get("JIMENG_CLI") or r"C:\Users\su\bin\dreamina-canvas.exe"
    project_id = os.environ.get("JIMENG_PROJECT_ID") or env.get("JIMENG_PROJECT_ID") or manifest["canvas_id"]

    state = load_state()
    state["canvasId"] = project_id
    save_state(state)

    if args.type == "scene":
        pool = json.loads(Path(args.shotlist).read_text(encoding="utf-8"))["shots"] if args.shotlist else manifest["scenes"]
        items = pool if args.all else [s for s in pool if s["id"] == args.id]
        if not items:
            print(f"Error: scene '{args.id}' not found.", file=sys.stderr)
            return 1
        failed = []
        for s in items:
            try:
                ok = generate_scene(s, manifest, cli_path, project_id, state, args)
                if not ok:
                    failed.append(s["id"])
            except Exception as e:
                print(f"  [ERR] Exception on scene {s['id']}: {e}", file=sys.stderr)
                failed.append(s["id"])
        print(f"\n=== BATCH SUMMARY: {len(items) - len(failed)}/{len(items)} succeeded; failed={failed} ===")
        return 0 if not failed else 2
    else:
        items = manifest["portraits"] if args.all else [p for p in manifest["portraits"] if p["id"] == args.id]
        if not items:
            print(f"Error: portrait '{args.id}' not found.", file=sys.stderr)
            return 1
        ok_all = True
        for p in items:
            ok = generate_portrait(p, manifest, cli_path, project_id, state, args)
            ok_all = ok_all and ok
        return 0 if ok_all else 2


if __name__ == "__main__":
    raise SystemExit(main())
