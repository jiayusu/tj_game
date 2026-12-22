# -*- coding: utf-8 -*-
"""分析：句中被切断的行（行尾逗号/顿号/破折号）与反引号注释的分布。"""
import json, re, sys
PATH = sys.argv[1] if len(sys.argv) > 1 else "saves/project.json"
data = json.load(open(PATH, encoding="utf-8"))

pairs = []       # (nodeId, i, cur, nxt)
for nid, node in data.get("nodes", {}).items():
    beats = (node.get("sceneData") or {}).get("beats") or []
    for i, b in enumerate(beats):
        t = (b.get("text") or "").strip()
        if not t:
            continue
        if t[-1] in "，、；——" or (t[-1] == "—" and t.endswith("——")):
            nxt = (beats[i+1].get("text") or "").strip() if i + 1 < len(beats) else ""
            pairs.append((nid, i, t, nxt))

print(f"行尾断句（，、；——）共 {len(pairs)} 处")
print(f"  其中下一行接着同一句（下一行不以「」或空白开头且非注释）: "
      f"{sum(1 for p in pairs if p[3] and not p[3].startswith(('「', '`')))}")
print(f"  其中是本章/本段最后一行（无下一行）: {sum(1 for p in pairs if not p[3])}")
print()
for nid, i, t, nxt in pairs[:12]:
    print(f"[{nid}#{i}] …{t[-26:]}")
    print(f"           → {nxt[:46] if nxt else '（段末）'}")
