# -*- coding: utf-8 -*-
"""清掉混进正文的三类「非剧本」残留。原文不丢：内容全部转存到上一帧的 cueNote。

  1. markdown 标记：行首 `* ` 列表符号、`*斜体*`、脚注星号
  2. 结尾节点里 AI 对话残留（「随时告诉我！」「已完整收官！」「接下来你想…」）
  3. sceneData.dialogueText 里的反引号 / 行尾逗号（有 beats 时它是死数据，但仍会进导出）

用法：
    python scripts/strip_author_notes.py saves/project.json --dry
    python scripts/strip_author_notes.py saves/project.json
"""
import json
import re
import sys

DRY = "--dry" in sys.argv
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
PATH = ARGS[0] if ARGS else "saves/project.json"

# AI 对话残留：结尾节点才会出现，用「收尾话术」特征识别，不碰正文
META_RE = re.compile(
    r"(随时告诉我|告诉我一声|已完整收官|圆满落幕|已完整落幕|完整收官|"
    r"接下来你想|接下来按顺序写|接下来想继续|还想看|需要我)"
)
# 结局节点的收尾追问，常以「1、…2、…」形式出现
META_LIST_RE = re.compile(r"^\s*1、.{0,40}2、")

BULLET_RE = re.compile(r"^\s*\*\s+")
ITALIC_RE = re.compile(r"\*([^*\n]{1,80})\*")
STRAY_STAR_RE = re.compile(r"\*+")


def clean_marks(text: str) -> str:
    t = BULLET_RE.sub("", text)
    t = ITALIC_RE.sub(r"\1", t)
    t = STRAY_STAR_RE.sub("", t)
    return t.strip()


def main() -> None:
    data = json.load(open(PATH, encoding="utf-8"))
    marks = 0
    dropped = []
    tails = 0

    for nid, node in data.get("nodes", {}).items():
        sd = node.get("sceneData") or {}
        beats = sd.get("beats")
        if not beats:
            continue

        # --- 1. markdown 标记 ---
        for b in beats:
            t = b.get("text") or ""
            if "*" in t:
                t2 = clean_marks(t)
                if t2 != t:
                    b["text"] = t2
                    marks += 1

        # --- 2. 结尾的 AI 对话残留：从尾部往前收，遇到正文即停 ---
        cut = len(beats)
        removed = []
        while cut > 0:
            t = (beats[cut - 1].get("text") or "").strip()
            if not t:
                cut -= 1
                continue
            if META_RE.search(t) or META_LIST_RE.match(t):
                removed.append((cut - 1, t))
                cut -= 1
            else:
                break
        if removed:
            note = " ／ ".join(
                f"[原第{i + 1}帧·作者备注] {t}" for i, t in reversed(removed)
            )
            dropped.extend((nid, i, t) for i, t in reversed(removed))
            keep = beats[cut - 1] if cut > 0 else None
            if keep is not None:
                prev = (keep.get("cueNote") or "").strip()
                keep["cueNote"] = (prev + " ／ " + note).strip(" ／") if prev else note
            del beats[cut:]

        # --- 3. dialogueText 收尾 ---
        dt = (sd.get("dialogueText") or "").strip()
        if dt:
            dt2 = re.sub(r"`([^`]*)`", r"\1", dt)
            dt2 = re.sub(r"^\[(.+)\]$", lambda m: f"（{m.group(1)}）", dt2)
            dt2 = re.sub(r"[，、；]+$", "", dt2).strip()
            if dt2 != dt:
                sd["dialogueText"] = dt2
                tails += 1

    print(f"清 markdown 标记 : {marks} 行")
    print(f"移除作者残留     : {len(dropped)} 帧（已转存 cueNote）")
    print(f"修 dialogueText  : {tails} 条")
    for nid, i, t in dropped:
        print(f"  - [{nid}#{i}] {t[:60]}")

    if DRY:
        print("\n[dry] 未写入")
        return
    json.dump(data, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"\n已写入 {PATH}")


if __name__ == "__main__":
    main()
