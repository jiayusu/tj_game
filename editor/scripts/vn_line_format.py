# -*- coding: utf-8 -*-
"""把台词行改成文游常见的「（动作）台词」形式，并按分号拆长帧、去掉引号。

三件事（按顺序）：
  1. `叙述：台词` -> `（叙述）台词`。只处理确实是「说话」的行，说明性文字/文档标题不动。
  2. 超过 120 字的帧，在「；」处拆成多帧（标点原样保留）。
  3. 去掉全部 「」 直角引号，台词变裸台词。

用法：
    python scripts/vn_line_format.py saves/project.json --dry
    python scripts/vn_line_format.py saves/project.json src/data/importedStory.json
"""
import copy
import json
import re
import sys

DRY = "--dry" in sys.argv
PATHS = [a for a in sys.argv[1:] if not a.startswith("--")] or ["saves/project.json"]

# 冒号前若以这些词收尾，基本就是在引出说话
SPEECH_TAIL = re.compile(
    r"(问了一句|挤出半句|低吼|吼道|喊道|说道|问|喊|叫|嚷|嘟囔|叮嘱|警告|提醒|"
    r"冷笑|苦笑|叹了口气|回答|补了一句|念了出来|写下|轻声|低声|冲我偏头)"
)
# 冒号后的短句若含这些词，视为台词
SPEECH_HEAD = re.compile(r"[！？…吗啊吧呀嘛呗咱别快]|[\u4e00-\u9fff]{0,6}(我|你|她|他)")


def to_action_form(text: str) -> str:
    t = text.strip()
    if "：" not in t or t[0] in "「【（《":
        return t
    if re.match(r"^[A-Za-z0-9]", t):
        return t
    pos = t.rfind("：")
    before, after = t[:pos].strip(), t[pos + 1:].strip()
    if len(before) < 8 or len(after) < 4:
        return t
    if "【" in before or "】" in before or "：" in before:
        return t
    if re.search(r"(方案|结果|编号|时间|发件人|收件人|状态|预告|备注|档案|代号)$", before):
        return t
    # 冒号夹在「…：…」内部 → 是文档内容里的冒号，不是引出说话
    if before.count("「") > before.count("」"):
        return t
    is_speech = (
        after.startswith("「")
        or bool(SPEECH_HEAD.search(after[:16]))
        or bool(SPEECH_TAIL.search(before[-10:]))
    )
    if not is_speech:
        return t
    return f"（{before}）{after}"


def split_long_beats(beats: list, limit: int = 120) -> int:
    """在分号处把过长的帧拆开；标点保留，末尾分号不去掉。"""
    made = 0
    i = 0
    while i < len(beats):
        text = (beats[i].get("text") or "").strip()
        if len(text) <= limit or "；" not in text:
            i += 1
            continue
        segs = text.split("；")
        trailing_semi = text.endswith("；")
        if trailing_semi:
            segs = segs[:-1]
        parts = []
        buf = ""
        for seg in segs:
            candidate = (buf + "；" if buf else "") + seg
            if buf and len(candidate) > limit:
                parts.append(buf)
                buf = seg
            else:
                buf = candidate
        if buf:
            parts.append(buf)
        parts = [p for p in parts if p.strip()]
        if len(parts) < 2:
            i += 1
            continue
        original = beats[i]
        new_beats = []
        for n, part in enumerate(parts):
            b = copy.deepcopy(original)
            b["id"] = f"{original.get('id', 'beat')}_s{n + 1}"
            # 只在原本被分号切开的位置补回分号；末帧保留原来的收尾标点
            needs_semi = n < len(parts) - 1 or trailing_semi
            b["text"] = part + ("；" if needs_semi else "")
            new_beats.append(b)
        beats[i:i + 1] = new_beats
        made += len(new_beats) - 1
        i += len(new_beats)
    return made


def strip_corners(text: str) -> str:
    return text.replace("「", "").replace("」", "")


def run(path: str) -> None:
    data = json.load(open(path, encoding="utf-8"))
    acts = splits = corners = 0
    samples = []

    for nid, node in data.get("nodes", {}).items():
        sd = node.get("sceneData") or {}
        beats = sd.get("beats") or []
        for b in beats:
            t = b.get("text") or ""
            if not t:
                continue
            t2 = to_action_form(t)
            if t2 != t:
                acts += 1
                if len(samples) < 8:
                    samples.append((nid, t, t2))
                b["text"] = t2
        splits += split_long_beats(beats)

        for b in beats:
            t = b.get("text") or ""
            if "「" in t or "」" in t:
                b["text"] = strip_corners(t)
                corners += 1
        dt = sd.get("dialogueText")
        if isinstance(dt, str) and ("「" in dt or "」" in dt):
            sd["dialogueText"] = strip_corners(dt)
            corners += 1

    print(f"{path}: 动作括号 {acts} 行 / 分号拆帧 +{splits} 帧 / 去引号 {corners} 行")
    for nid, a, b in samples:
        print(f"  [{nid}]\n    原 {a[:72]}\n    新 {b[:86]}")
    if DRY:
        return
    json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)


if __name__ == "__main__":
    for p in PATHS:
        run(p)
