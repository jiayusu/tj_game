"""Normalise dialogue punctuation to a visual-novel house style.

Mechanical fixes only (no rewriting):

  1. ``~~text~~`` (markdown strikethrough left over from import)  -> 「text」
  2. Half-width parentheses wrapping Chinese  ()  -> （）
  3. Spaces between a number and its Chinese unit   "2009 年" -> "2009年", "第 8 条" -> "第8条"
  4. Leading list markers "1. " -> "1、"
  5. "——!!" / "——??" -> "——！" / "——？"  (an em-dash never stacks with doubled marks)
  6. Three or more ! or ? collapse to two ("！！!" -> "！！")

Run with --dry to only report counts.
"""
import json
import re
import shutil
import sys
import time
from collections import Counter

UNITS = "年月日时分秒条页个人次点岁米层楼号分钟小时公里"

RULES = [
    (
        "markdown 删除线 ~~ -> 「」",
        re.compile(r"~~\s*(.+?)\s*~~", re.S),
        lambda m: f"「{m.group(1)}」",
    ),
    (
        "半角括号 -> 全角",
        re.compile(r"[()]"),
        lambda m: "（" if m.group(0) == "(" else "）",
    ),
    (
        "数字与单位间空格",
        re.compile(rf"(\d)\s+([{UNITS}])"),
        lambda m: f"{m.group(1)}{m.group(2)}",
    ),
    (
        "日期后多余空格",
        re.compile(r"(?<=[年月日时分秒])\s+(?=[\d\u4e00-\u9fff])"),
        lambda m: "",
    ),
    (
        "「第 N」空格",
        re.compile(r"第\s+(\d)"),
        lambda m: f"第{m.group(1)}",
    ),
    (
        "行首列表编号 1. -> 1、",
        re.compile(r"^\s*(\d{1,2})\.\s+", re.M),
        lambda m: f"{m.group(1)}、",
    ),
    (
        "破折号 + 双叹号/问号",
        re.compile(r"——\s*[!！]{2,}"),
        lambda m: "——！",
    ),
    (
        "破折号 + 双问号",
        re.compile(r"——\s*[?？]{2,}"),
        lambda m: "——？",
    ),
    (
        "三连以上叹号 -> ！！",
        re.compile(r"[!！]{3,}"),
        lambda m: "！！",
    ),
    (
        "三连以上问号 -> ？？",
        re.compile(r"[?？]{3,}"),
        lambda m: "？？",
    ),
]


def normalise(text: str, stats: Counter) -> str:
    if not isinstance(text, str):
        return text
    out = text
    has_cjk = re.search(r"[\u4e00-\u9fff]", out) is not None
    for name, pattern, repl in RULES:
        if name.startswith("半角括号") and not has_cjk:
            continue
        new = pattern.sub(repl, out)
        if new != out:
            stats[name] += len(pattern.findall(out))
            out = new
    # trailing / leading whitespace only; inner spacing is intentional
    return out.strip()


def walk(project, stats):
    for node in project.get("nodes", {}).values():
        scene = node.get("sceneData") or {}
        if isinstance(scene.get("dialogueText"), str):
            scene["dialogueText"] = normalise(scene["dialogueText"], stats)
        for beat in scene.get("beats") or []:
            if isinstance(beat.get("text"), str):
                beat["text"] = normalise(beat["text"], stats)


def run(path, backup_prefix, bump, dry):
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    stats = Counter()
    walk(data, stats)
    total = sum(stats.values())
    print(f"{path}: {total} 处修改")
    for name, count in stats.most_common():
        print(f"   {name}: {count}")
    if dry or total == 0:
        return
    stamp = time.strftime("%Y%m%d-%H%M%S")
    shutil.copyfile(path, f"saves/backups/{backup_prefix}-{stamp}.json")
    if bump:
        data["updatedAt"] = int(time.time() * 1000)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False)


if __name__ == "__main__":
    dry = "--dry" in sys.argv
    run("saves/project.json", "manual-before-vn-punct", True, dry)
    run("src/data/importedStory.json", "importedStory-before-vn-punct", False, dry)
