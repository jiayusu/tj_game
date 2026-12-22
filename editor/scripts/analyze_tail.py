# -*- coding: utf-8 -*-
import json, re, sys, collections
PATH = sys.argv[1] if len(sys.argv) > 1 else "saves/project.json"
data = json.load(open(PATH, encoding="utf-8"))

tails = collections.Counter()
mergeable = []   # 行尾 ，、； → 应合并
dash = []        # 行尾 —— → 可能是刻意停顿
for nid, node in data.get("nodes", {}).items():
    beats = (node.get("sceneData") or {}).get("beats") or []
    for i, b in enumerate(beats):
        t = (b.get("text") or "").strip()
        if not t: continue
        tails[t[-1]] += 1
        if t[-1] in "，、；":
            nxt = (beats[i+1].get("text") or "").strip() if i+1 < len(beats) else ""
            if nxt and not nxt.startswith("`"):
                mergeable.append((nid, i, t, nxt))
        elif t.endswith("——"):
            nxt = (beats[i+1].get("text") or "").strip() if i+1 < len(beats) else ""
            if nxt and not nxt.startswith("`"):
                dash.append((nid, i, t, nxt))

print("行尾字符分布:", dict(tails.most_common(12)))
print(f"\n可安全合并（行尾 ，、； 且下一行续写）: {len(mergeable)}")
print(f"行尾 —— 且下一行续写（可能是刻意停顿）: {len(dash)}")

# 合并后长度检查
bad = [(n,i,t,x) for n,i,t,x in mergeable if len(t)+len(x) > 120]
print(f"合并后超过 120 字的: {len(bad)}")

# 反引号注释分类
notes, inline = [], []
for nid, node in data.get("nodes", {}).items():
    for i, b in enumerate((node.get("sceneData") or {}).get("beats") or []):
        t = (b.get("text") or "").strip()
        if not t or "`" not in t: continue
        if re.fullmatch(r"`[^`]*`", t):
            notes.append((nid, i, t, bool((b.get("cueNote") or "").strip())))
        else:
            inline.append((nid, i, t))
print(f"\n整行是反引号注释: {len(notes)}  （其中已有 cueNote 的: {sum(1 for x in notes if x[3])}）")
print(f"正文里夹反引号: {len(inline)}")
for x in notes[:5]: print("   NOTE", x[2][:70])
for x in inline[:6]: print("   INLN", x[2][:80])
