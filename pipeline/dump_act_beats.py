#!/usr/bin/env python3
"""Dump dialogue beats from editor/saves/project.json for specified node prefixes."""

import argparse
import json
from pathlib import Path

PROJECT_JSON = Path(r"A:\10_Projects\tj_game\editor\saves\project.json")
PIPELINE_DIR = Path(__file__).resolve().parent


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--prefixes", required=True, help="Comma-separated prefixes, e.g. P_03,A1")
    parser.add_argument("--out", required=True, help="Output filename inside pipeline/")
    args = parser.parse_args()

    prefixes = [p.strip() for p in args.prefixes.split(",") if p.strip()]
    data = json.loads(PROJECT_JSON.read_text(encoding="utf-8"))

    out = []
    for nid, n in data["nodes"].items():
        if any(nid == p or nid.startswith(p + "_") for p in prefixes):
            beats = (n.get("sceneData") or {}).get("beats") or []
            out.append(
                {
                    "node": nid,
                    "label": n.get("label", ""),
                    "beat_count": len(beats),
                    "beats": [
                        {
                            "i": i,
                            "id": b.get("id", ""),
                            "sp": b.get("speakerName", ""),
                            "bgLabel": b.get("bgLabel", ""),
                            "spr": [s.get("name") for s in (b.get("sprites") or []) if s.get("visible")],
                            "txt": (b.get("text") or b.get("dialogueText") or "").replace("\n", " "),
                        }
                        for i, b in enumerate(beats)
                    ],
                }
            )

    dest = PIPELINE_DIR / args.out
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    total_beats = sum(x["beat_count"] for x in out)
    print(f"Dumped {len(out)} nodes ({total_beats} beats) -> {dest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
