# -*- coding: utf-8 -*-
"""把剧本改成「文游体」的行结构。只做结构/标点的机械处理，不改任何措辞。

三件事：
  1. 合并句中被切断的行（行尾是 ，、； 且下一行续写同一句）
  2. 去掉正文里的 markdown 反引号（`xxx` -> xxx）
  3. 整行的反引号注释分两类：
       - [NEXT NODE: ...]  -> 写进 cueNote，并删掉这条空帧
       - 其余 [CG/立绘/画面/…] -> 改成全角括号的舞台指示（CG 特写：…）
       - [第N幕 · 完]      -> 变成可见的正文「第一幕 · 完」

用法：
    python scripts/fix_beat_structure.py saves/project.json --dry
    python scripts/fix_beat_structure.py saves/project.json
"""
import json
import re
import sys

DRY = "--dry" in sys.argv
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
PATH = ARGS[0] if ARGS else "saves/project.json"

VIS_KEYS = ("bgAssetId", "spriteAssetId", "avatarAssetId", "colorPresetId", "dateText")
ACT_RE = re.compile(r"^`\[(第[一二三四五六七八九十]+幕\s*·\s*完)\]`$")
NEXT_RE = re.compile(r"^`\[(?:无缝衔接\s*)?NEXT NODE[:：].*\]`$")
NOTE_RE = re.compile(r"^`\[(.+)\]`$")
INLINE_TICK = re.compile(r"`([^`]*)`")


def strip_inline_ticks(text: str) -> str:
    """正文里夹的 markdown 反引号一律去掉，保留内容。"""
    return INLINE_TICK.sub(lambda m: m.group(1), text)


def as_stage_direction(inner: str) -> str:
    """[CG特写: xxx] -> （CG 特写：xxx）"""
    inner = inner.strip()
    # 冒号统一成全角，冒号前留一个半角空格区分中英混排
    inner = re.sub(r"\s*[:：]\s*", "：", inner)
    # 拉丁字母/斜杠与汉字之间留一个半角空格，读起来不粘
    inner = re.sub(r"([A-Za-z])([\u4e00-\u9fff])", r"\1 \2", inner)
    inner = re.sub(r"([\u4e00-\u9fff])([A-Za-z])", r"\1 \2", inner)
    inner = re.sub(r"([A-Za-z])\s*/\s*([A-Za-z\u4e00-\u9fff])", r"\1/\2", inner)
    return f"（{inner}）"


def main() -> None:
    data = json.load(open(PATH, encoding="utf-8"))
    merged = ticks = notes = navs = acts = 0
    samples = {"merge": [], "note": [], "nav": [], "act": []}

    for nid, node in data.get("nodes", {}).items():
        sd = node.get("sceneData") or {}
        beats = sd.get("beats")
        if not beats:
            continue

        # ---- 第 3 步之前先处理注释，避免它们参与合并 ----
        for b in beats:
            t = (b.get("text") or "").strip()
            if ACT_RE.match(t):
                b["text"] = ACT_RE.match(t).group(1)
                acts += 1
                samples["act"].append((nid, t, b["text"]))
            elif NEXT_RE.match(t):
                b["cueNote"] = (b.get("cueNote") or "").strip() or t.strip("`")
                b["text"] = ""
                b["__drop"] = True
                navs += 1
                samples["nav"].append((nid, t))
            else:
                m = NOTE_RE.match(t)
                if m:
                    b["cueNote"] = (b.get("cueNote") or "").strip() or as_stage_direction(m.group(1))
                    b["text"] = as_stage_direction(m.group(1))
                    notes += 1
                    samples["note"].append((nid, t, b["text"]))
                elif "`" in t:
                    b["text"] = strip_inline_ticks(t)
                    ticks += 1

        beats[:] = [b for b in beats if not b.pop("__drop", False)]

        # ---- 第 1 步：合并被切断的句子（反复到稳定：合并后仍以逗号结尾的还要继续合并） ----
        while True:
            progress = False
            i = 0
            while i < len(beats) - 1:
                cur = beats[i]
                t = (cur.get("text") or "").strip()
                nxt_text = (beats[i + 1].get("text") or "").strip()
                if t and t[-1] in "，、；" and nxt_text and not nxt_text.startswith("`"):
                    # 只消除「换行」这件事本身，一个字、一个标点都不动
                    joined = t + nxt_text
                    samples["merge"].append((nid, t, nxt_text, joined))
                    cur["text"] = joined
                    del beats[i + 1]
                    merged += 1
                    progress = True
                else:
                    i += 1
            if not progress:
                break

    print(f"合并断句      : {merged}")
    print(f"去正文反引号  : {ticks}")
    print(f"注释转舞台指示: {notes}")
    print(f"NEXT NODE 归档: {navs}")
    print(f"幕末标记转正文: {acts}")

    print("\n—— 合并样例 ——")
    for nid, a, b, j in samples["merge"][:6]:
        print(f"  [{nid}]\n    {a[-24:]}  +  {b[:24]}\n    → {j[:56]}…")
    print("\n—— 注释转舞台指示样例 ——")
    for nid, a, b in samples["note"][:6]:
        print(f"  {a[:56]}\n    → {b[:64]}")
    print("\n—— NEXT NODE 归档样例 ——")
    for nid, a in samples["nav"][:4]:
        print(f"  [{nid}] {a[:60]} → cueNote")
    print("\n—— 幕末样例 ——")
    for nid, a, b in samples["act"][:5]:
        print(f"  [{nid}] {a} → {b}")

    if DRY:
        print("\n[dry] 未写入")
        return
    json.dump(data, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"\n已写入 {PATH}")


if __name__ == "__main__":
    main()
