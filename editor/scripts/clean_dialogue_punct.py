"""Strip trailing 。 and dialogue double quotes from all dialogue lines.

Applies to:
  - saves/project.json          (live project: node.sceneData.dialogueText + beats[].text)
  - src/data/importedStory.json (source story, so "reload imported story" stays consistent)
  - src/data/sampleProject.ts   (demo project dialogueText literals)

Safe to re-run: already-clean lines are left untouched.
"""
import json
import re
import shutil
import time
from collections import Counter

QUOTES = "\u201c\u201d\u201e\u201f"  # “ ” „ ‟


def clean(text):
    if not isinstance(text, str):
        return text
    for ch in QUOTES:
        text = text.replace(ch, "")
    text = text.strip()
    # keep a closing corner bracket, but drop the period just before it
    if text.endswith("\u300d") and text[:-1].rstrip().endswith("\u3002"):
        text = text[:-1].rstrip()[:-1].rstrip() + "\u300d"
    elif text.endswith("\u3002"):
        text = text[:-1].rstrip()
    return text


def transform_project(project):
    stats = Counter()
    for node in project.get("nodes", {}).values():
        scene = node.get("sceneData") or {}
        if isinstance(scene.get("dialogueText"), str):
            before = scene["dialogueText"]
            after = clean(before)
            if after != before:
                stats["node"] += 1
                scene["dialogueText"] = after
        for beat in scene.get("beats") or []:
            if isinstance(beat.get("text"), str):
                before = beat["text"]
                after = clean(before)
                if after != before:
                    stats["beat"] += 1
                    beat["text"] = after
    return stats


def run_json(path, backup_prefix, bump_updated_at):
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    stats = transform_project(data)
    if not stats:
        print(f"{path}: nothing to change")
        return
    stamp = time.strftime("%Y%m%d-%H%M%S")
    shutil.copyfile(path, f"saves/backups/{backup_prefix}-{stamp}.json")
    if bump_updated_at:
        data["updatedAt"] = int(time.time() * 1000)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False)
    print(f"{path}: {dict(stats)}")


def run_sample_ts(path):
    with open(path, encoding="utf-8") as fh:
        source = fh.read()

    changed = 0

    def repl(match):
        nonlocal changed
        body = match.group(2)
        cleaned = clean(body)
        if cleaned != body:
            changed += 1
        return f"{match.group(1)}'{cleaned}'"

    source = re.sub(
        r"(dialogueText:\s*\n\s*)'((?:[^'\\]|\\.)*)'",
        repl,
        source,
    )
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(source)
    print(f"{path}: {changed} dialogue strings changed")


if __name__ == "__main__":
    run_json("saves/project.json", "manual-before-punct", True)
    run_json("src/data/importedStory.json", "importedStory-before-punct", False)
    run_sample_ts("src/data/sampleProject.ts")
