#!/usr/bin/env python3
"""Extract all fine-grained [BG: ...] scene beats from fl1/doc/11.md..32.md and cross-check project.json."""

import glob
import json
import re
from pathlib import Path

DOC_DIR = Path(r"A:\10_Projects\tj_game\fl1\doc")
PROJECT_JSON = Path(r"A:\10_Projects\tj_game\editor\saves\project.json")
OUT_PATH = Path(__file__).resolve().parent / "fine_scenes_extracted.json"


def extract_doc_bgs() -> list[dict]:
    files = sorted(
        [p for p in DOC_DIR.glob("*.md") if re.match(r"^\d+\.md$", p.name) and int(p.stem) >= 11],
        key=lambda p: int(p.stem),
    )
    results: list[dict] = []
    for fp in files:
        text = fp.read_text(encoding="utf-8", errors="ignore")
        lines = text.splitlines()
        cur_node = ""
        for idx, line in enumerate(lines, 1):
            nm = re.search(r"\b(P_\d+|A\d+_\d+|END_[A-D]_\d+)\b", line)
            if nm and ("#" in line or "【" in line or "节点" in line or "**" in line):
                cur_node = nm.group(1)
            m = re.search(r"\[BG:\s*([^\]]+)\]", line)
            if m:
                # grab next 2 non-empty dialogue/narration lines as context
                ctx = []
                for j in range(idx, min(len(lines), idx + 8)):
                    s = lines[j].strip()
                    if s and not s.startswith("[BGM:") and not s.startswith("[SFX:") and not s.startswith("---"):
                        ctx.append(s[:100])
                        if len(ctx) >= 2:
                            break
                results.append(
                    {
                        "index": len(results) + 1,
                        "file": fp.name,
                        "line": idx,
                        "node": cur_node,
                        "bg_tag": m.group(1).strip(),
                        "context": ctx,
                    }
                )
    return results


def inspect_project_json() -> dict:
    data = json.loads(PROJECT_JSON.read_text(encoding="utf-8"))
    assets = data.get("localAssets", {})
    summary = {}
    for nid, n in data["nodes"].items():
        sd = n.get("sceneData") or {}
        beats = sd.get("beats") or []
        transitions = []
        last_bg = None
        for bi, b in enumerate(beats):
            bg = b.get("bgAssetId")
            bname = assets[bg]["name"] if bg in assets else bg
            if bg != last_bg:
                transitions.append(
                    {
                        "beat_index": bi,
                        "bgAssetId": bg,
                        "bgName": bname,
                        "speaker": b.get("speakerName", ""),
                        "text": (b.get("dialogueText") or "").replace("\n", " ")[:60],
                    }
                )
                last_bg = bg
        if transitions:
            summary[nid] = {
                "label": n.get("label", ""),
                "beat_count": len(beats),
                "transitions": transitions,
            }
    return summary


def main() -> int:
    doc_bgs = extract_doc_bgs()
    proj = inspect_project_json()

    OUT_PATH.write_text(
        json.dumps({"total_doc_bgs": len(doc_bgs), "doc_bgs": doc_bgs, "project_transitions": proj}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print(f"Total fine-grained [BG: ...] tags in 11.md..32.md: {len(doc_bgs)}")
    for item in doc_bgs:
        print(f"{item['index']:3d} | {item['file']:6s} | {item['node']:10s} | {item['bg_tag']}")

    print("\n=== Existing local BG transitions in P_01 & P_02 ===")
    for nid in ("P_01", "P_01_1", "P_01_2", "P_02"):
        if nid in proj:
            print(f"Node {nid} ({proj[nid]['label']}):")
            for t in proj[nid]["transitions"]:
                print(f"  beat[{t['beat_index']:2d}] {t['bgName']:14s} | {t['speaker']:6s} | {t['text']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
