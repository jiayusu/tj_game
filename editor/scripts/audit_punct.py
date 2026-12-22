# -*- coding: utf-8 -*-
"""统计剧本标点/行文现状，只读不改。"""
import json, re, sys

PATH = sys.argv[1] if len(sys.argv) > 1 else "saves/project.json"
data = json.load(open(PATH, encoding="utf-8"))

lines = []  # (nodeId, beatIdx, text)
for nid, node in data.get("nodes", {}).items():
    sd = node.get("sceneData") or {}
    for i, b in enumerate(sd.get("beats") or []):
        t = b.get("text")
        if isinstance(t, str) and t.strip():
            lines.append((nid, i, t))
    t = sd.get("dialogueText")
    if isinstance(t, str) and t.strip():
        lines.append((nid, "main", t))

print(f"台词行总数: {len(lines)}")
lens = sorted(len(t.strip()) for _, _, t in lines)
print(f"平均 {sum(lens)/len(lens):.1f} 字 / 中位 {lens[len(lens)//2]} / 最长 {lens[-1]} / 超 60 字 {sum(1 for x in lens if x>60)} 行")

def cnt(name, pred):
    hit = [(n, i, t) for n, i, t in lines if pred(t)]
    print(f"{name}: {len(hit)}")
    return hit

bt   = cnt("反引号包裹内容", lambda t: "`" in t)
tailc= cnt("行尾是逗号「，」", lambda t: t.rstrip().endswith("，"))
taild= cnt("行尾是顿号/分号/破折号", lambda t: t.rstrip().endswith(("、", "；", "——")))
fullq= cnt("整行被「」包住", lambda t: bool(re.fullmatch(r"\s*「[^「」]*」\s*", t)))
inner= cnt("行内含「」", lambda t: "「" in t)
colon= cnt("行内含冒号", lambda t: bool(re.search(r"[：:]", t)))
ascii3=cnt("ASCII ...", lambda t: "..." in t)
asciid=cnt("ASCII --", lambda t: "--" in t)
multi=cnt("… 或 — 连写 3+", lambda t: bool(re.search(r"…{3,}|—{3,}", t)))
stack=cnt("叠标点 ，。 等", lambda t: bool(re.search(r"[，、；][。！？]", t)))
lead =cnt("行首空格", lambda t: t[:1] in (" ", "\u3000"))
md   =cnt("markdown 标记 * _ #", lambda t: bool(re.search(r"[*_#]", t)))
cnt("行内有英文括号", lambda t: bool(re.search(r"[()]", t)))
cnt("全角空格 U+3000", lambda t: "\u3000" in t)
cnt("行内含「？」「！」", lambda t: bool(re.search(r"[！？]", t)))

print("\n—— 反引号样例 ——")
for n, i, t in bt[:8]:
    print(f"  [{n}#{i}] {t[:90]}")
print("\n—— 行尾逗号样例 ——")
for n, i, t in tailc[:8]:
    print(f"  [{n}#{i}] {t[-40:]}")
print("\n—— 整行「」样例 ——")
for n, i, t in fullq[:8]:
    print(f"  [{n}#{i}] {t[:90]}")
