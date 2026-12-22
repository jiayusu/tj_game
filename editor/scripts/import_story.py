import json
import os
import re
from collections import deque

_EDITOR_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_PROJECT_ROOT = os.path.dirname(_EDITOR_DIR)
DOC_DIR = os.path.join(_PROJECT_ROOT, "fl1", "doc")
OUT_PATH = os.path.join(_EDITOR_DIR, "src", "data", "importedStory.json")

SCRIPT_FILES = [
    "11.md", "12.md", "13.md", "14.md",
    "15.md", "16.md", "17.md", "18.md",
    "28.md",  # A4_00 interlude between A3_04 and A4_01
    "20.md", "21.md", "22.md",
    "24.md", "25.md", "26.md", "27.md",
]

VARIABLES = [
    {"id": "var_anchor", "name": "Anchor_Minnan", "label": "闽南锚点", "type": "number", "initialValue": 100, "description": "主角作为泉州少年的自我认知底线"},
    {"id": "var_contam", "name": "Contamination", "label": "诡谲共鸣/污染度", "type": "number", "initialValue": 0, "description": "触发规则惩罚与UI异变"},
    {"id": "var_deals", "name": "GuiJue_Deals", "label": "诡谲交易次数", "type": "number", "initialValue": 0, "description": "向诡谲典当回忆的次数"},
    {"id": "var_bond_ha", "name": "Bond_HA", "label": "苏听澜羁绊", "type": "number", "initialValue": 0, "description": "笔记本女孩羁绊值"},
    {"id": "var_bond_hc", "name": "Bond_HC", "label": "宋知夏羁绊", "type": "number", "initialValue": 0, "description": "转学生羁绊值"},
    {"id": "var_clue_2001", "name": "Clue_2001_Origin", "label": "2001建馆悖论", "type": "number", "initialValue": 0, "description": "2000-2001建馆真相线索"},
    {"id": "var_letters", "name": "Count_MissingLetters", "label": "10.14密信数", "type": "number", "initialValue": 0, "description": "收集到的未回收密信"},
    {"id": "var_mastery", "name": "Rules_Mastery", "label": "守则掌控度", "type": "number", "initialValue": 0, "description": "精准破局规则计数"},
    {"id": "var_mazu", "name": "Item_MazuString", "label": "妈祖红绳", "type": "boolean", "initialValue": True, "description": "姑婆系上的开元寺/妈祖红绳"},
    {"id": "var_moon", "name": "Item_MoonBlocks", "label": "海神庙筊杯", "type": "boolean", "initialValue": True, "description": "海神庙三立之筊"},
    {"id": "var_chart", "name": "Flag_AncientChart", "label": "古渡海防抄本", "type": "boolean", "initialValue": False, "description": "Ending D 必要线索：送王船祖训"},
    {"id": "var_met_li", "name": "Met_LiZhaonan_Real", "label": "目击工地李兆楠", "type": "boolean", "initialValue": False, "description": "在重建工地外围见过李兆楠"},
    {"id": "var_chromium", "name": "Clue_Chromium_Lore", "label": "114号铬离子密信", "type": "boolean", "initialValue": False, "description": "Ending D 线索：铬离子真相"},
    {"id": "var_photo", "name": "Item_SisterPhoto", "label": "李兆夏褪色合影", "type": "boolean", "initialValue": False, "description": "Ending B/D 关键道具"},
    {"id": "var_li_name", "name": "Key_LiZhaonan_Name", "label": "唤醒李兆楠真名", "type": "boolean", "initialValue": False, "description": "Ending B/D 关键条件"},
    {"id": "var_902", "name": "Key_902_Decrypted", "label": "902终止序列破译", "type": "boolean", "initialValue": False, "description": "Ending B/D 关键条件"},
    {"id": "var_hc_rec", "name": "Flag_HC_Reconciled", "label": "宋知夏和解", "type": "boolean", "initialValue": False, "description": "Ending D 宋知夏救赎标记"},
    {"id": "var_endc_lock", "name": "Flag_EndingC_Locked", "label": "Ending C 锁死", "type": "boolean", "initialValue": False, "description": "锚点崩溃或破戒触发C线强制锁定"},
]

VAR_ID_BY_NAME = {v["name"]: v["id"] for v in VARIABLES}
VAR_TYPE_BY_NAME = {v["name"]: v["type"] for v in VARIABLES}

CHAR_MAP = [
    ("陈屿", "chenyu"),
    ("苏听澜", "sutinglan"),
    ("顾绯", "gufei"),
    ("宋知夏", "songzhixia"),
    ("诡谲", "guijue"),
    ("李兆楠", "lizhaonan"),
    ("林宇轩", "linyuxuan"),
    ("王志鱧", "wangzhili"),
    ("严承洲", "yanchengzhou"),
]


def map_bg_style(bg_text: str):
    t = bg_text or ""
    if "泉州" in t and ("海" in t or "海岸" in t or "崇武" in t):
        return "builtin:bg-chongwu-coast", "warm-gold", False
    if "海神庙" in t or "古渡口" in t:
        return "builtin:bg-temple-dusk", "warm-brown", False
    if "泉州" in t or "旧馆驿" in t or "西街" in t:
        return "builtin:bg-quanzhou-lane", "bronze-gold", False
    if "火车" in t or "高铁" in t or "意识流" in t:
        return "builtin:bg-dream-train", "yellow-green", False
    if "虎鲸" in t or "标本室" in t:
        return "builtin:bg-orca-hall", "ash-white", False
    if "剧场" in t or "水池" in t or "展柜" in t or "负一千" in t or "1037" in t:
        return "builtin:bg-abyss-theater", "purple-blue", ("雪" in t)
    if "前海展区" in t or "海洋馆" in t or "长廊" in t or "蓝地灯" in t or "公厕" in t or "后台" in t or "楼梯" in t:
        return "builtin:bg-ocean-blue", "cyan-blue", False
    if "阁楼" in t or "客厅" in t or "黑暗" in t or "漆黑" in t or "寝室" in t or "走廊" in t:
        return "builtin:bg-attic-night", "warm-brown", ("雪" in t)
    if "档案" in t or "研究所" in t or "办公室" in t:
        return "builtin:bg-basement", "cold-green", False
    if "哈尔滨" in t or "暴雪" in t or "工地" in t or "吉普" in t or "江面" in t or "烤冷面" in t or "广场" in t:
        return "builtin:bg-harbin-snow", "blue-white", ("晴" not in t and "盛夏" not in t)
    return "builtin:bg-harbin-snow", "blue-white", False


def map_sprite_avatar(sprite_text: str):
    if not sprite_text:
        return None, None
    expr = "neutral"
    if any(k in sprite_text for k in ["笑", "甜", "狡黠", "温和", "释然", "骄傲"]):
        expr = "smile"
    elif any(k in sprite_text for k in ["惊", "骇", "抖", "哭", "血", "紧绷", "狼狈", "苍白", "红"]):
        expr = "shock"
    for cn, key in CHAR_MAP:
        if cn in sprite_text:
            return f"builtin:sprite-{key}-{expr}", f"builtin:avatar-{key}-{expr}"
    return None, None


CAST_SPEAKERS = ["姑婆", "老庙公", "顾绯", "严承洲", "林宇轩", "宋知夏", "王志鱧", "诡谲", "李兆楠", "苏听澜"]

SHORT_ALIAS = {
    "顾大姐头": "顾绯",
    "顾绯": "顾绯",
    "严少": "严承洲",
    "严承洲": "严承洲",
    "听澜": "苏听澜",
    "苏听澜": "苏听澜",
    "知夏": "宋知夏",
    "宋知夏": "宋知夏",
    "王先生": "王志鱧",
    "王志鱧": "王志鱧",
    "林宇轩": "林宇轩",
    "李兆楠": "李兆楠",
    "诡谲": "诡谲",
    "小屿": "陈屿",
    "阿屿": "陈屿",
    "陈屿": "陈屿",
}


def has_dialogue_quote(p: str) -> bool:
    """True only when prose appears to carry spoken/written dialogue, not scare quotes."""
    if not ("“" in p or "”" in p or "「" in p or "」" in p):
        return False
    if p.startswith("“") or p.startswith("「"):
        return True
    if re.search(r'[。！？…?!，,~—]\s*[”」]', p):
        return True
    if re.search(r'(?:说|问|喊|喝|道|叹|低声|开口|嘀咕|笑|回|答|念|写|喃喃|补充|插嘴|冷笑)[：:，,\s]*[“「]', p):
        return True
    return False


def detect_speaker(para: str, staged_char: str = "", last_quote_speaker: str = "", colon_speaker: str = "", lookahead_speaker: str = "", lookahead_is_new_voice: bool = False):
    p = clean_markdown_prose(para)

    # Explicit "Name：" dialogue format
    for name in ["陈屿"] + CAST_SPEAKERS:
        if re.match(rf'^{name}\s*[：:]', p):
            return name

    if not has_dialogue_quote(p):
        return ""

    # Traditional Chinese notebook / placard rules vs 苏听澜 dialogue
    if re.match(r'^「\s*(?:\d+\s*[\.．、]|哈尔滨方蓝|方蓝)', p):
        return ""
    if "「" in p and ("苏听澜" in p or p.strip().startswith("「")):
        return "苏听澜"

    # Explicit self-introduction inside dialogue ("我叫XXX" / "我是XXX")
    for name in CAST_SPEAKERS + ["陈屿"]:
        if re.search(rf'(?:我叫|我是){name}(?![的了])', p):
            return name

    # Pre-quote speech attribution: pick the speaker closest to `[：:]?[“「]`
    first_q = p.find("“")
    if first_q > 0:
        pre = p[:first_q]
        best_pos = -1
        best_name = ""
        for name in CAST_SPEAKERS:
            for m in re.finditer(rf'{name}[^。]*?(?:说|笑|问|喊|喝|道|叹|低声|开口|嘀咕|吼|回道|反驳|喃喃|嫌弃|凑近|打断|推开|冷哼|扑出|接过|揪住|微笑|推了推|摇摇头|点点头|抬起头)[：:，,\s]*$', pre):
                if m.start() >= best_pos:
                    best_pos = m.start()
                    best_name = name
            # Direct colon introduction right before quote (`...顾绯：`)
            m_colon = re.search(rf'{name}[^。]{{0,45}}[：:]\s*$', pre)
            if m_colon and m_colon.start() >= best_pos:
                best_pos = m_colon.start()
                best_name = name
        if best_name:
            return best_name

    # Post-quote explicit speaker attribution (`”顾绯说` / `”王志鱧微笑...`)
    if "”" in p:
        best_post = 9999
        best_name = ""
        for name in CAST_SPEAKERS:
            m_after = re.search(rf'”[，,\s]*({name})', p)
            if m_after and m_after.start() < best_post:
                best_post = m_after.start()
                best_name = name
            else:
                m_act = re.search(rf'”[^“]{{0,18}}({name})(?:说|笑|问|喊|喝|道|叹|低声|开口|嘀咕|吼|回道|反驳|喃喃|微笑|冷哼|推了推|挑了挑|头也不回)', p)
                if m_act and m_act.start() < best_post:
                    best_post = m_act.start()
                    best_name = name
        if best_name:
            return best_name

    # First-person protagonist ("我") acting right after closing quote (`”我...`)
    if re.search(r'”[，,\s]*我(?!们|的)(?!听见.{0,8}(?:喊|叫|说))', p):
        return "陈屿"
    # First-person action paragraph ending with own speech (`我愣了一下，...。“谢……谢谢。”`)
    if re.match(r'^我(?!们)', p) and not re.search(r'[他她]\s*[：:，,]?\s*“', p):
        has_other_before_q = first_q > 0 and any(n in p[:first_q] for n in CAST_SPEAKERS)
        if not has_other_before_q and not re.search(r'”[^“]{0,10}[她他]', p):
            return "陈屿"

    # If quote uses "她" / "他" attribution right after closing quote (`”她冲我...`), attribute to staged NPC
    if re.search(r'”[，,\s]*(?:她|他)', p) and staged_char and staged_char != "陈屿":
        return staged_char

    # Special clue: "阿屿！" or "小伙子，" in Quanzhou
    if "阿屿！" in p and "姑婆" not in p:
        return "姑婆"
    if p.startswith("“小伙子，"):
        return "老庙公"

    # Colon lead-in from previous line (e.g. `我...点头如捣蒜：` -> `陈屿`)
    if p.startswith("“") and colon_speaker:
        return colon_speaker

    # Detect vocative opening addressing current fallback speaker (signals a newcomer speaking)
    addressed = ""
    if p.startswith("“"):
        for alias, target_cn in SHORT_ALIAS.items():
            if re.match(rf'^“[哇喂嗯啊哦唉嘿]?(?:[，,\s]*){re.escape(alias)}[！!，,？?…]', p):
                addressed = target_cn
                break

    fallback = (last_quote_speaker or staged_char) if p.startswith("“") else (staged_char or last_quote_speaker)
    if p.startswith("“") and lookahead_speaker and (
        not fallback or lookahead_is_new_voice or (addressed and fallback == addressed)
    ):
        return lookahead_speaker
    if addressed and fallback == addressed and lookahead_speaker:
        return lookahead_speaker
    return fallback


def clean_markdown_prose(text: str) -> str:
    t = text.strip()
    t = re.sub(r'\*\*([^*]+)\*\*', r'\1', t)
    t = re.sub(r'\*([^*]+)\*', r'\1', t)
    t = t.lstrip("> ").strip()
    return t


def split_into_beats_text(para: str, max_len: int = 86):
    p = clean_markdown_prose(para)
    if not p:
        return []
    if len(p) <= max_len:
        return [p]
    # Split cleanly at sentence punctuation including any immediately following closing quote
    parts = re.findall(r'[^。！？…]+[。！？…]+[”’」』]*|[^。！？…]+', p)
    chunks = []
    cur = ""
    for part in parts:
        if not part:
            continue
        if len(cur) + len(part) <= max_len:
            cur += part
        else:
            if cur:
                chunks.append(cur.strip())
            if len(part) > max_len:
                subparts = re.findall(r'[^，；、]+[，；、]+[”’」』]*|[^，；、]+', part)
                sub = ""
                for sp in subparts:
                    if len(sub) + len(sp) <= max_len:
                        sub += sp
                    else:
                        if sub:
                            chunks.append(sub.strip())
                        sub = sp
                cur = sub
            else:
                cur = part
    if cur.strip():
        chunks.append(cur.strip())
    return chunks


def parse_set_tag(tag_body: str):
    # e.g. SET Flag: GuiJue_Deals +1 | Anchor_Minnan -25 | Contamination +20
    effects = []
    body = re.sub(r'^SET\s*(?:Flag:)?\s*', '', tag_body.strip(), flags=re.I)
    for part in body.split("|"):
        p = part.strip()
        if not p:
            continue
        m = re.match(r'^([A-Za-z0-9_]+)\s*(=|\+=|-=)\s*(.+)$', p)
        if m:
            vname, op, val = m.group(1), m.group(2), m.group(3).strip()
            if vname not in VAR_ID_BY_NAME:
                continue
            if val.upper() == "TRUE":
                val = "true"
            elif val.upper() == "FALSE":
                val = "false"
            effects.append({
                "id": f"ef_{len(effects)}_{vname}",
                "variableId": VAR_ID_BY_NAME[vname],
                "op": op,
                "value": val,
            })
        else:
            # Handle `Anchor_Minnan -20` or `Contamination +20` without `=`
            m2 = re.match(r'^([A-Za-z0-9_]+)\s*([+-])(\d+)$', p)
            if m2 and m2.group(1) in VAR_ID_BY_NAME:
                vname, sign, num = m2.group(1), m2.group(2), m2.group(3)
                effects.append({
                    "id": f"ef_{len(effects)}_{vname}",
                    "variableId": VAR_ID_BY_NAME[vname],
                    "op": "+=" if sign == "+" else "-=",
                    "value": num,
                })
    return effects


def parse_condition_expr(expr: str):
    # Returns (single_clause, all_clauses, combinator)
    e = expr.strip()
    combinator = "or" if " OR " in e else "and"
    tokens = re.split(r'\s+(?:AND|OR)\s+', e)
    clauses = []
    for tok in tokens:
        t = tok.strip()
        m = re.match(r'^([A-Za-z0-9_]+)\s*(==|!=|>=|<=|>|<)\s*(.+)$', t)
        if m and m.group(1) in VAR_ID_BY_NAME:
            vname, op, val = m.group(1), m.group(2), m.group(3).strip()
            if val.upper() == "TRUE":
                val = "true"
            elif val.upper() == "FALSE":
                val = "false"
            clauses.append({
                "variableId": VAR_ID_BY_NAME[vname],
                "op": op,
                "value": val,
            })
        elif t in VAR_ID_BY_NAME:
            clauses.append({
                "variableId": VAR_ID_BY_NAME[t],
                "op": "==",
                "value": "true",
            })
    if not clauses:
        return None, None, "and"
    if len(clauses) == 1:
        return clauses[0], None, "and"
    return clauses[0], clauses, combinator


def make_scene_content(beats, bg_id="builtin:bg-harbin-snow", preset="blue-white", snow=False, date_text="二〇二五年冬"):
    first = beats[0] if beats else {"text": "……", "speakerName": "", "nameplateEnabled": False}
    return {
        "bgEnabled": True,
        "bgAssetId": first.get("bgAssetId") or bg_id,
        "bgMode": "fullscreen",
        "dialogueEnabled": True,
        "dialogueText": first.get("text", "……"),
        "fontSize": 24,
        "boxY": 520,
        "typeSpeed": 30,
        "nameplateEnabled": bool(first.get("nameplateEnabled", False)),
        "speakerName": first.get("speakerName", ""),
        "dateEnabled": True,
        "dateText": date_text,
        "dateX": 150,
        "dateY": 66,
        "avatarEnabled": bool(first.get("avatarAssetId")),
        "avatarAssetId": first.get("avatarAssetId") or "builtin:avatar-chenyu-neutral",
        "avatarPosition": "right",
        "avatarSize": 170,
        "sprites": (
            [{
                "id": "spr_main",
                "name": first.get("spriteLabel") or "角色立绘",
                "assetId": first["spriteAssetId"],
                "visible": True,
                "quickPos": "center",
                "scale": 100,
                "offsetX": 0,
                "offsetY": 0,
                "flipX": False,
            }]
            if first.get("spriteAssetId")
            else []
        ),
        "style": {
            "colorPresetId": first.get("colorPresetId") or preset,
            "exposure": 27,
            "contrast": 72,
            "levels": 58,
            "halftone": 82,
            "vignette": 60,
            "blur": 0,
            "cameraZoom": 100,
            "cameraX": 50,
            "cameraY": 50,
            "snow": {
                "enabled": first.get("snowEnabled") if first.get("snowEnabled") is not None else snow,
                "density": 36,
                "speed": 34,
                "size": 5,
                "sway": 24,
                "color": "#ffffff",
            },
            "showFooterMenu": True,
        },
        "beats": beats,
    }


def make_node(node_id, node_type, label, scene_data=None, title_data=None, ending_code="", ending_summary=""):
    return {
        "id": node_id,
        "type": node_type,
        "label": label,
        "x": 0,
        "y": 0,
        "titleData": title_data or {
            "episode": "1",
            "title": "FANGLAN",
            "fontSize": 220,
            "letterSpacing": 0,
            "inkWear": 22,
            "glitchSlice": 44,
        },
        "sceneData": scene_data or make_scene_content([{"id": f"b_{node_id}_0", "text": "……"}]),
        "nextNodeId": None,
        "onEnterEffects": [],
        "choices": [],
        "conditionBranches": [],
        "endingCode": ending_code,
        "endingSummary": ending_summary,
    }


def load_clean_script_text(fname: str) -> str:
    raw = open(os.path.join(DOC_DIR, fname), encoding="utf-8").read()
    # Special handling for 28.md: combine version 2 opening (L143..L184) + version 3 climax (L306..L370)
    if fname == "28.md":
        lines = raw.splitlines()
        part1 = "\n".join(lines[142:184])
        part2 = "\n".join(lines[305:370])
        return part1 + "\n" + part2
    # Strip trailing quality self-check commentary sections
    raw = re.split(r'\n###\s+[💡✅]', raw)[0]
    return raw


def parse_all_raw_nodes():
    raw_nodes = []  # list of (node_id, label, body_lines)
    for fname in SCRIPT_FILES:
        text = load_clean_script_text(fname)
        lines = text.splitlines()
        cur_id = None
        cur_label = ""
        cur_lines = []
        for line in lines:
            m = re.match(r'^##\s+`?\[NODE:\s*([A-Za-z0-9_]+)\]`?\s*(.+?)\s*(?:`\[(?:DIFF|SHARED|HARD_SPLIT)\]`\s*)?$', line.strip())
            if m:
                if cur_id:
                    raw_nodes.append((cur_id, cur_label, cur_lines))
                cur_id = m.group(1)
                cur_label = m.group(2).strip()
                cur_lines = []
            elif cur_id:
                cur_lines.append(line)
        if cur_id:
            raw_nodes.append((cur_id, cur_label, cur_lines))
    return raw_nodes


class StoryBuilder:
    def __init__(self):
        self.nodes = {}
        self.beat_seq = 0
        self.sub_seq = 0
        self.revealed_chars = {"陈屿", "姑婆", "老庙公"}

    def next_beat_id(self):
        self.beat_seq += 1
        return f"beat_{self.beat_seq}"

    def next_sub_id(self, prefix):
        self.sub_seq += 1
        return f"{prefix}_{self.sub_seq}"

    def parse_lines_to_segments(self, node_id, label, lines, default_bg, default_preset, default_snow, date_text, is_ending_last=False, ending_code="", ending_summary=""):
        """
        Parses a raw node's lines into one or more linked StoryNodes (splitting on [CHOICE] and standalone [IF ...] blocks
        to produce an accurate Diamond-Structure branching flowchart).
        Returns (entry_node_id, exit_node_ids_to_wire_next)
        """
        state = {
            "bg_id": default_bg,
            "bg_label": "",
            "preset": default_preset,
            "snow": default_snow,
            "sprite_id": None,
            "sprite_label": "",
            "staged_char": "",
            "explicit_silhouette": False,
            "avatar_id": None,
            "last_speaker": "",
            "colon_speaker": "",
            "cues": [],
        }

        def make_beat(text, speaker=""):
            eff_speaker = speaker
            if eff_speaker:
                state["last_speaker"] = eff_speaker
            # Resolve sprite & avatar cleanly per speaker
            sp_id = state["sprite_id"]
            sp_label = state["sprite_label"]
            av_id = state["avatar_id"]

            active_char = state["staged_char"]
            if eff_speaker:
                matched_key = None
                for cn, key in CHAR_MAP:
                    if cn == eff_speaker:
                        matched_key = key
                        break
                if matched_key:
                    expr = "neutral"
                    if sp_id and f"sprite-{matched_key}-" in sp_id:
                        expr = sp_id.rsplit("-", 1)[-1]
                    else:
                        sp_id = f"builtin:sprite-{matched_key}-{expr}"
                        sp_label = f"{eff_speaker} · 立绘"
                    av_id = f"builtin:avatar-{matched_key}-{expr}"
                    state["staged_char"] = eff_speaker
                    state["sprite_id"] = sp_id
                    state["sprite_label"] = sp_label
                    state["avatar_id"] = av_id
                    active_char = eff_speaker
                else:
                    # Elder / minor speaker (e.g. 姑婆, 老庙公) -> clear cast sprite/avatar
                    sp_id = None
                    sp_label = ""
                    av_id = None
                    active_char = ""

            # Reveal check: characters not yet named in-story use ？？？ + silhouette until naturally revealed
            is_unrevealed = bool(active_char and active_char not in self.revealed_chars)
            display_speaker = "？？？" if (eff_speaker and is_unrevealed and active_char) else eff_speaker
            is_sil = bool(sp_id and (is_unrevealed or state["explicit_silhouette"]))
            av_sil = bool(av_id and is_sil)

            cue = " | ".join(state["cues"]) if state["cues"] else ""
            state["cues"] = []
            beat_sprites = (
                [{
                    "id": f"spr_b_{self.beat_seq + 1}",
                    "name": "？？？ · 剪影" if is_sil else (sp_label or "角色立绘"),
                    "assetId": sp_id,
                    "visible": True,
                    "quickPos": "center",
                    "scale": 100,
                    "offsetX": 0,
                    "offsetY": 0,
                    "flipX": False,
                    **({"silhouette": True} if is_sil else {}),
                }]
                if sp_id
                else []
            )
            return {
                "id": self.next_beat_id(),
                "text": text,
                "speakerName": display_speaker,
                "nameplateEnabled": bool(display_speaker),
                "bgAssetId": state["bg_id"],
                "bgLabel": state["bg_label"],
                "sprites": beat_sprites,
                "spriteAssetId": sp_id,
                "spriteLabel": sp_label,
                "avatarAssetId": av_id,
                **({"avatarSilhouette": True} if av_sil else {}),
                "colorPresetId": state["preset"],
                "snowEnabled": state["snow"],
                "dateText": date_text,
                "cueNote": cue,
            }

        def flush_segment(seg_id, seg_label, beats, enter_effects, choices=None, as_ending=False):
            if not beats:
                beats = [make_beat(seg_label)]
            sc = make_scene_content(
                beats,
                bg_id=state["bg_id"],
                preset=state["preset"],
                snow=state["snow"],
                date_text=date_text,
            )
            ntype = "ending" if as_ending else "scene"
            n = make_node(
                seg_id,
                ntype,
                seg_label,
                scene_data=sc,
                ending_code=ending_code if as_ending else "",
                ending_summary=ending_summary if as_ending else "",
            )
            n["onEnterEffects"] = enter_effects
            if choices:
                n["choices"] = choices
            self.nodes[seg_id] = n
            return n

        root_claimed = False

        def alloc_seg_id(allow_root=False):
            nonlocal root_claimed
            if allow_root and not root_claimed and node_id not in self.nodes:
                root_claimed = True
                return node_id
            return self.next_sub_id(node_id)

        def parse_block(idx, stop_on_if_end=False, is_root_block=False):
            """Parses lines starting at idx. Returns (entry_id, exit_refs, next_idx)."""
            cur_beats = []
            cur_effects = []
            entry_id = None
            prev_exits = []  # list of (node_id, 'next' | ('choice', ch_id) | ('cond', br_id))
            local_seg = 0

            def next_id_here():
                nonlocal local_seg
                local_seg += 1
                return alloc_seg_id(allow_root=(is_root_block and local_seg == 1 and not prev_exits))

            def link_prev(target_id):
                nonlocal entry_id
                if entry_id is None:
                    entry_id = target_id
                for src_id, port in prev_exits:
                    src = self.nodes[src_id]
                    if port == "next":
                        src["nextNodeId"] = target_id
                    elif port[0] == "choice":
                        for ch in src["choices"]:
                            if ch["id"] == port[1]:
                                ch["targetNodeId"] = target_id
                    elif port[0] == "cond":
                        for br in src["conditionBranches"]:
                            if br["id"] == port[1]:
                                br["targetNodeId"] = target_id

            i = idx
            n_lines = len(lines)
            while i < n_lines:
                raw_line = lines[i].strip()
                if not raw_line or raw_line == "---" or raw_line.startswith("[NEXT NODE:") or raw_line.startswith("[无缝衔接"):
                    i += 1
                    continue

                if stop_on_if_end and (raw_line.startswith("`[END IF]`") or raw_line.startswith("[END IF]") or raw_line.startswith("`[ELSE]`") or raw_line.startswith("[ELSE]")):
                    break

                # Strip backticks around tags
                tag_line = raw_line.strip("`").strip()

                # Tag handlers
                if tag_line.startswith("[BG:"):
                    bg_desc = tag_line[4:-1].strip()
                    state["bg_label"] = bg_desc
                    bg_id, preset, snow = map_bg_style(bg_desc)
                    if bg_id != state["bg_id"]:
                        state["staged_char"] = ""
                        state["explicit_silhouette"] = False
                        state["sprite_id"] = None
                        state["avatar_id"] = None
                        state["sprite_label"] = ""
                    state["bg_id"] = bg_id
                    state["preset"] = preset
                    state["snow"] = snow
                    state["last_speaker"] = ""
                    state["colon_speaker"] = ""
                    i += 1
                    continue

                if tag_line.startswith("[立绘:") or tag_line.startswith("[CG/立绘特写:"):
                    sp_desc = tag_line.split(":", 1)[1].rstrip("]").strip()
                    state["sprite_label"] = sp_desc
                    state["explicit_silhouette"] = any(
                        k in sp_desc for k in ("黑影", "影子", "剪影", "暗影")
                    )
                    sp_id, av_id = map_sprite_avatar(sp_desc)
                    state["sprite_id"] = sp_id
                    if av_id:
                        state["avatar_id"] = av_id
                    for cn, _ in CHAR_MAP:
                        if cn in sp_desc:
                            state["staged_char"] = cn
                            break
                    i += 1
                    continue

                if tag_line.startswith("[BGM:") or tag_line.startswith("[音效:") or tag_line.startswith("[UI特效:") or tag_line.startswith("[UI提示:"):
                    state["cues"].append(tag_line.strip("[]"))
                    i += 1
                    continue

                if tag_line.startswith("[SET "):
                    effs = parse_set_tag(tag_line.strip("[]"))
                    cur_effects.extend(effs)
                    i += 1
                    continue

                if tag_line.startswith("[JUMP TO NODE:"):
                    i += 1
                    continue

                # CHOICE Block
                if tag_line.startswith("[CHOICE"):
                    prompt = tag_line[7:].lstrip(":").rstrip("]").strip()
                    if prompt:
                        cur_beats.append(make_beat(prompt))
                    i += 1
                    raw_choices = []
                    while i < n_lines:
                        cl = lines[i].strip()
                        if not cl or cl == "---":
                            i += 1
                            continue
                        cm = re.match(r'^>\s*\*?\*?选项\s*(\d+)[：:]\s*(.+)$', cl)
                        if cm:
                            ch_text = re.sub(r'\*+', '', cm.group(2)).strip().strip("【】").strip()
                            ch_text = clean_markdown_prose(ch_text)
                            raw_choices.append({"num": int(cm.group(1)), "text": ch_text, "effects": []})
                            i += 1
                            continue
                        if cl.startswith("> *(") or cl.startswith("*("):
                            i += 1
                            continue
                        break

                    seg_id = next_id_here()
                    seg_label = label if seg_id == node_id else f"{label} · 抉择"

                    # Now look for `[IF CHOICE == ...]` blocks immediately following
                    choice_branches = {}  # num -> (branch_entry, branch_exits)
                    while i < n_lines:
                        probe = lines[i].strip()
                        if not probe or probe == "---":
                            i += 1
                            continue
                        ptag = probe.strip("`").strip()
                        im = re.match(r'^\[IF\s+CHOICE\s*==\s*(\d+)(?:\s+(AND|OR)\s+(.+))?\]$', ptag)
                        if im:
                            cnum = int(im.group(1))
                            i += 1
                            while i < n_lines and lines[i].strip().startswith("*(") and lines[i].strip().endswith(")*"):
                                i += 1
                            b_entry, b_exits, i = parse_block(i, stop_on_if_end=True, is_root_block=False)
                            if i < n_lines and lines[i].strip().strip("`").strip().startswith("[END IF]"):
                                i += 1
                            choice_branches[cnum] = (b_entry, b_exits)
                            continue
                        break

                    ch_objs = []
                    new_exits = []
                    for rc in raw_choices:
                        cid = f"ch_{seg_id}_{rc['num']}"
                        target_id = None
                        if rc["num"] in choice_branches:
                            b_entry, b_exits = choice_branches[rc["num"]]
                            if b_entry:
                                target_id = b_entry
                                new_exits.extend(b_exits)
                            else:
                                new_exits.append((seg_id, ("choice", cid)))
                        else:
                            new_exits.append((seg_id, ("choice", cid)))

                        ch_objs.append({
                            "id": cid,
                            "text": rc["text"],
                            "targetNodeId": target_id,
                            "condition": None,
                            "hideWhenLocked": False,
                            "lockedHint": "",
                            "effects": rc["effects"],
                        })

                    flush_segment(seg_id, seg_label, cur_beats, cur_effects, choices=ch_objs)
                    link_prev(seg_id)
                    cur_beats = []
                    cur_effects = []
                    prev_exits = new_exits
                    continue

                # Standalone [IF ...] Condition Block
                if tag_line.startswith("[IF ") and "CHOICE" not in tag_line:
                    cond_expr = tag_line[4:-1].strip()
                    single_c, all_c, comb = parse_condition_expr(cond_expr)

                    # Emit preceding beats if any BEFORE creating child branch IDs
                    if cur_beats or cur_effects:
                        seg_id = next_id_here()
                        seg_label = label if seg_id == node_id else f"{label} · 前置"
                        flush_segment(seg_id, seg_label, cur_beats, cur_effects)
                        link_prev(seg_id)
                        prev_exits = [(seg_id, "next")]
                        cur_beats = []
                        cur_effects = []

                    i += 1
                    t_entry, t_exits, i = parse_block(i, stop_on_if_end=True, is_root_block=False)
                    f_entry, f_exits = None, []
                    if i < n_lines and lines[i].strip().strip("`").strip().startswith("[ELSE]"):
                        i += 1
                        f_entry, f_exits, i = parse_block(i, stop_on_if_end=True, is_root_block=False)
                    if i < n_lines and lines[i].strip().strip("`").strip().startswith("[END IF]"):
                        i += 1

                    cond_id = self.next_sub_id(f"COND_{node_id}")
                    cond_node = make_node(cond_id, "condition", f"条件分流 · {cond_expr[:24]}")
                    br_true_id = f"br_{cond_id}_t"
                    br_false_id = f"br_{cond_id}_f"
                    cond_node["conditionBranches"] = [
                        {
                            "id": br_true_id,
                            "label": cond_expr[:26],
                            "condition": single_c,
                            "allConditions": all_c,
                            "conditionCombinator": comb,
                            "targetNodeId": t_entry,
                        },
                        {
                            "id": br_false_id,
                            "label": "否则 Else",
                            "condition": None,
                            "targetNodeId": f_entry,
                        },
                    ]
                    self.nodes[cond_id] = cond_node
                    link_prev(cond_id)

                    next_exits = []
                    if t_entry:
                        next_exits.extend(t_exits)
                    else:
                        next_exits.append((cond_id, ("cond", br_true_id)))
                    if f_entry:
                        next_exits.extend(f_exits)
                    else:
                        next_exits.append((cond_id, ("cond", br_false_id)))
                    prev_exits = next_exits
                    continue

                # Regular prose / dialogue paragraph
                if raw_line.startswith("#"):
                    i += 1
                    continue

                # Look ahead up to 5 lines for a newly introduced speaker (e.g. voice-first entrance)
                lookahead_spk = ""
                lookahead_new_voice = False
                cur_clean = clean_markdown_prose(raw_line)
                if cur_clean.startswith("“"):
                    probe_cnt = 0
                    saw_voice_cue = False
                    j = i + 1
                    while j < n_lines and probe_cnt < 5:
                        nl = lines[j].strip()
                        j += 1
                        if not nl or nl == "---":
                            continue
                        ntag = nl.strip("`").strip()
                        if ntag.startswith("[CHOICE") or ntag.startswith("[IF ") or ntag.startswith("[END IF]") or ntag.startswith("[JUMP ") or ntag.startswith("[背景:"):
                            break
                        if ntag.startswith("[立绘:") or ntag.startswith("[CG/立绘特写:"):
                            if not lookahead_spk:
                                for cn, _ in CHAR_MAP:
                                    if cn in ntag:
                                        lookahead_spk = cn
                                        break
                            if lookahead_spk and probe_cnt >= 1:
                                if saw_voice_cue:
                                    lookahead_new_voice = True
                                break
                            continue
                        if ntag.startswith("["):
                            continue
                        probe_cnt += 1
                        nc = clean_markdown_prose(nl)
                        if probe_cnt == 1 and re.search(r'(?:女声|男声|声音|嗓音|传来|插了进来|扑出来|推开)', nc):
                            saw_voice_cue = True
                            if lookahead_spk:
                                lookahead_new_voice = True
                                break
                        for cn in CAST_SPEAKERS:
                            if re.search(rf'(?:我叫|我是){cn}(?![的了])', nc):
                                lookahead_spk = cn
                                lookahead_new_voice = True
                                break
                        if lookahead_spk:
                            break

                para_speaker = detect_speaker(
                    raw_line,
                    state["staged_char"],
                    state["last_speaker"],
                    state.get("colon_speaker", ""),
                    lookahead_spk,
                    lookahead_new_voice,
                )
                state["colon_speaker"] = ""
                if not para_speaker and cur_clean.endswith(("：", ":")):
                    # Detect speaker introducing the upcoming line with a colon
                    tail = cur_clean[-40:]
                    c_spk = ""
                    for cn in CAST_SPEAKERS:
                        if cn in tail:
                            c_spk = cn
                            break
                    if not c_spk and ("我" in cur_clean and not re.search(r'[他她][^。]{0,12}[：:]$', cur_clean)):
                        c_spk = "陈屿"
                    elif not c_spk and re.search(r'[他她]', tail) and state["staged_char"]:
                        c_spk = state["staged_char"]
                    state["colon_speaker"] = c_spk

                chunks = split_into_beats_text(raw_line)
                in_quote = False
                for chunk in chunks:
                    # Keep speaker nameplate across all chunks of a multi-chunk spoken line
                    chunk_has_spoken = in_quote or has_dialogue_quote(chunk)
                    opens = chunk.count("“") + chunk.count("「")
                    closes = chunk.count("”") + chunk.count("」")
                    in_quote = (opens - closes + (1 if in_quote else 0)) > 0
                    beat_spk = para_speaker if (chunk_has_spoken or len(chunks) == 1) else ""
                    if not chunk.startswith(("`[", "[", "(")):
                        for cn, _ in CHAR_MAP:
                            if cn in chunk or (cn == "苏听澜" and "听澜" in chunk):
                                self.revealed_chars.add(cn)
                    cur_beats.append(make_beat(chunk, speaker=beat_spk))
                i += 1

            # End of block: flush remaining beats
            if cur_beats or cur_effects or (not stop_on_if_end and not prev_exits):
                seg_id = next_id_here()
                seg_label = label if seg_id == node_id else f"{label} · 后续"
                flush_segment(
                    seg_id,
                    seg_label,
                    cur_beats,
                    cur_effects,
                    as_ending=(is_ending_last and not stop_on_if_end),
                )
                link_prev(seg_id)
                prev_exits = [] if (is_ending_last and not stop_on_if_end) else [(seg_id, "next")]

            return entry_id, prev_exits, i

        entry_id, exits, _ = parse_block(0, stop_on_if_end=False, is_root_block=True)
        return entry_id, exits


def wire_exits(nodes, exits, target_id):
    for src_id, port in exits:
        src = nodes[src_id]
        if port == "next":
            src["nextNodeId"] = target_id
        elif port[0] == "choice":
            for ch in src["choices"]:
                if ch["id"] == port[1]:
                    ch["targetNodeId"] = target_id
        elif port[0] == "cond":
            for br in src["conditionBranches"]:
                if br["id"] == port[1]:
                    br["targetNodeId"] = target_id


def auto_layout_nodes(nodes, start_id):
    def outgoing(n):
        ids = []
        if n["type"] == "condition":
            for b in n["conditionBranches"]:
                if b["targetNodeId"]:
                    ids.append(b["targetNodeId"])
        elif n["choices"]:
            for c in n["choices"]:
                if c["targetNodeId"]:
                    ids.append(c["targetNodeId"])
        elif n["nextNodeId"]:
            ids.append(n["nextNodeId"])
        return ids

    depth = {}
    q = deque([start_id])
    depth[start_id] = 0
    iters = 0
    max_iters = len(nodes) * len(nodes) + 50
    while q and iters < max_iters:
        iters += 1
        cur = q.popleft()
        d = depth[cur] + 1
        for nxt in outgoing(nodes[cur]):
            if nxt in nodes and (nxt not in depth or (depth[nxt] < d and d <= len(nodes))):
                depth[nxt] = d
                q.append(nxt)

    cols = {}
    orphans = []
    for nid in nodes:
        if nid in depth:
            cols.setdefault(depth[nid], []).append(nid)
        else:
            orphans.append(nid)

    COL_W = 345
    ROW_H = 225
    parent_y = {}
    for col in sorted(cols.keys()):
        col_ids = cols[col]
        col_ids.sort(key=lambda nid: parent_y.get(nid, 0))
        start_y = max(60, 320 - ((len(col_ids) - 1) * ROW_H) // 2)
        for idx, nid in enumerate(col_ids):
            y = start_y + idx * ROW_H
            nodes[nid]["x"] = 60 + col * COL_W
            nodes[nid]["y"] = y
            for cidx, cid in enumerate(outgoing(nodes[nid])):
                if cid not in parent_y:
                    parent_y[cid] = y + cidx * 75

    for idx, nid in enumerate(orphans):
        nodes[nid]["x"] = 60 + idx * COL_W
        nodes[nid]["y"] = 980


def main():
    raw_nodes = parse_all_raw_nodes()
    by_id = {nid: (lbl, lines) for nid, lbl, lines in raw_nodes}

    builder = StoryBuilder()

    # Build Act Chapter Title Cards
    titles_spec = [
        ("TITLE_P", "0", "CITONG & SNOW", "序章：刺桐雨与冰城初雪"),
        ("TITLE_A1", "1", "HANDBOOK 2009", "第一幕：残破手册与 2009 的幽灵"),
        ("TITLE_A2", "2", "UNIT 902", "第二幕：冰层下的旧日与 902 档案"),
        ("TITLE_A3", "3", "SURVEY 5.27", "第三幕：5.27 住户自查与门外的心跳"),
        ("TITLE_A4", "4", "ABYSS -1037M", "第四幕：-1037 米深渊与规则的背叛"),
        ("TITLE_A5", "5", "ESCAPE VELOCITY", "第五幕：-1037 米的终局与逃逸速度"),
    ]
    for tid, ep, title_txt, desc in titles_spec:
        builder.nodes[tid] = make_node(
            tid,
            "title",
            desc,
            title_data={
                "episode": ep,
                "title": title_txt,
                "fontSize": 195,
                "letterSpacing": 0,
                "inkWear": 22,
                "glitchSlice": 44,
            },
        )

    # Parse all main trunk & ending nodes
    node_meta = {
        "P_01": ("builtin:bg-quanzhou-lane", "bronze-gold", False, "九月 · 泉州西街", False, "", ""),
        "P_02": ("builtin:bg-harbin-snow", "blue-white", True, "九月 · 哈尔滨暴雪夜", False, "", ""),
        "P_03": ("builtin:bg-harbin-snow", "blue-white", True, "十月 · 方蓝重建工地", False, "", ""),
        "A1_01": ("builtin:bg-ocean-blue", "cyan-blue", False, "2009 · 前海展区", False, "", ""),
        "A1_02": ("builtin:bg-ocean-blue", "cyan-blue", False, "2009 · 长廊与楼梯间", False, "", ""),
        "A1_03": ("builtin:bg-orca-hall", "ash-white", False, "2009 · 虎鲸标本室", False, "", ""),
        "A1_04": ("builtin:bg-ocean-blue", "cyan-blue", False, "2009 · 入口大厅", False, "", ""),
        "A1_05": ("builtin:bg-basement", "cold-green", False, "2009 · 海洋馆后台", False, "", ""),
        "A2_01": ("builtin:bg-harbin-snow", "bronze-gold", True, "冬日 · 冰城日常", False, "", ""),
        "A2_02": ("builtin:bg-basement", "cold-green", False, "凌晨 · 地下档案馆", False, "", ""),
        "A3_01": ("builtin:bg-attic-night", "warm-brown", False, "2026年5月27日 · 封控第五日", False, "", ""),
        "A3_04": ("builtin:bg-attic-night", "bw", False, "2026年5月27日 · 黑屋对视", False, "", ""),
        "A4_00": ("builtin:bg-dream-train", "yellow-green", False, "凌晨三点四十 · 意识列车", False, "", ""),
        "A4_01": ("builtin:bg-harbin-snow", "purple-blue", True, "凌晨四点 · -1037米竖井", False, "", ""),
        "A4_02": ("builtin:bg-ocean-blue", "cyan-blue", False, "-1037米 · 蓝地灯与展柜", False, "", ""),
        "A5_01": ("builtin:bg-abyss-theater", "purple-blue", False, "-1037米 · 失重剧场", False, "", ""),
        "END_A_01": ("builtin:bg-abyss-theater", "blue-white", False, "2009 · 蓝色手环", False, "", ""),
        "END_A_02": ("builtin:bg-ocean-blue", "blue-white", False, "45° 走道 · 7.9 km/s", False, "", ""),
        "END_A_03": ("builtin:bg-harbin-snow", "ash-white", False, "2026年6月4日 · 清晨", False, "", ""),
        "END_A_04": ("builtin:bg-quanzhou-lane", "warm-gold", False, "2026年盛夏 · 泉州西街", False, "", ""),
        "END_A_05": ("builtin:bg-quanzhou-lane", "purple-blue", False, "2026年盛夏 · 酸雨", True, "END A // 蓝色手环 (7.9 km/s)", "逃离了重力与深渊，却将她永远留在了 2009 年的水雾中。"),
        "END_B_01": ("builtin:bg-abyss-theater", "orange-red", True, "-1037米 · 全员反击", False, "", ""),
        "END_B_02": ("builtin:bg-abyss-theater", "warm-gold", False, "异海掷筊 · 破认知锁", False, "", ""),
        "END_B_03": ("builtin:bg-ocean-blue", "blue-white", False, "检票大厅 · 师兄救赎", False, "", ""),
        "END_B_04": ("builtin:bg-harbin-snow", "warm-gold", False, "2026年6月4日 · 黎明", False, "", ""),
        "END_B_05": ("builtin:bg-chongwu-coast", "warm-gold", False, "2026年盛夏 · 南下列车", True, "END B // 南下列车 · 刺桐花开", "以爱与闽南底层民俗击穿认知牢笼，带回苏听澜与李兆楠的救赎。"),
        "END_C_01": ("builtin:bg-abyss-theater", "bw", False, "静止深渊 · 告别泉州", False, "", ""),
        "END_C_02": ("builtin:bg-ocean-blue", "cyan-blue", False, "虚假伊甸园 · 手册重写", False, "", ""),
        "END_C_03": ("builtin:bg-harbin-snow", "ash-white", False, "2026年6月4日 · 遗忘", False, "", ""),
        "END_C_04": ("builtin:bg-ocean-blue", "bw", True, "第 114 封文件", True, "END C // 方向 · 诡谲的呼唤", "交出全部故乡记忆与自我锚点，与诡谲融合成为规则本身。"),
        "END_D_01": ("builtin:bg-abyss-theater", "bronze-gold", False, "-1037米 · 放下屠刀", False, "", ""),
        "END_D_02": ("builtin:bg-abyss-theater", "warm-gold", False, "瓦砾下的麻粩 · 902和解", False, "", ""),
        "END_D_03": ("builtin:bg-abyss-theater", "cyan-blue", False, "碳-14 与氢-3 · 真相态", False, "", ""),
        "END_D_04": ("builtin:bg-chongwu-coast", "warm-gold", False, "鲭鱼极光 · 星海王船", False, "", ""),
        "END_D_05": ("builtin:bg-chongwu-coast", "warm-gold", False, "2026年盛夏 · 守海人", True, "END D // 送王船 (16.7 km/s 真解)", "集齐古渡海防抄本与全员羁绊，以泉州古礼送宇宙旅人突破太阳系逃逸速度。"),
    }

    parsed_info = {}
    for nid, (bg, preset, snow, dtxt, is_end, ecode, esum) in node_meta.items():
        if nid not in by_id:
            raise RuntimeError(f"Missing node {nid} in doc files")
        lbl, lines = by_id[nid]
        entry_id, exits = builder.parse_lines_to_segments(
            nid, lbl, lines, bg, preset, snow, dtxt, is_end, ecode, esum
        )
        parsed_info[nid] = (entry_id, exits)

    # Wire Sequential Spine
    spine_links = [
        ("TITLE_P", "P_01"),
        ("P_01", "P_02"),
        ("P_02", "P_03"),
        ("P_03", "TITLE_A1"),
        ("TITLE_A1", "A1_01"),
        ("A1_01", "A1_02"),
        ("A1_02", "A1_03"),
        ("A1_03", "A1_04"),
        ("A1_04", "A1_05"),
        ("A1_05", "TITLE_A2"),
        ("TITLE_A2", "A2_01"),
        ("A2_01", "A2_02"),
        ("A2_02", "TITLE_A3"),
        ("TITLE_A3", "A3_01"),
        ("A3_01", "A3_04"),
        ("A3_04", "TITLE_A4"),
        ("TITLE_A4", "A4_00"),
        ("A4_00", "A4_01"),
        ("A4_01", "A4_02"),
        ("A4_02", "TITLE_A5"),
        ("TITLE_A5", "A5_01"),
        # End A
        ("END_A_01", "END_A_02"),
        ("END_A_02", "END_A_03"),
        ("END_A_03", "END_A_04"),
        ("END_A_04", "END_A_05"),
        # End B (with D-route branch right after END_B_01!)
        ("END_B_02", "END_B_03"),
        ("END_B_03", "END_B_04"),
        ("END_B_04", "END_B_05"),
        # End C
        ("END_C_01", "END_C_02"),
        ("END_C_02", "END_C_03"),
        ("END_C_03", "END_C_04"),
        # End D
        ("END_D_01", "END_D_02"),
        ("END_D_02", "END_D_03"),
        ("END_D_03", "END_D_04"),
        ("END_D_04", "END_D_05"),
    ]

    for src, dst in spine_links:
        dst_entry = dst if dst.startswith("TITLE_") else parsed_info[dst][0]
        if src.startswith("TITLE_"):
            builder.nodes[src]["nextNodeId"] = dst_entry
        else:
            wire_exits(builder.nodes, parsed_info[src][1], dst_entry)

    # Wire A5_01 Climax Choice & Ending Routes directly using parsed exits
    # parsed_info["A5_01"][1] has 3 exits:
    # [0] Choice 1 outcome -> END_C_01
    # [1] Choice 2 + True End Pillars outcome -> END_B_01
    # [2] Choice 2 + Else outcome -> END_A_01
    a5_exits = parsed_info["A5_01"][1]
    if len(a5_exits) >= 3:
        wire_exits(builder.nodes, [a5_exits[0]], parsed_info["END_C_01"][0])
        wire_exits(builder.nodes, [a5_exits[1]], parsed_info["END_B_01"][0])
        wire_exits(builder.nodes, [a5_exits[2]], parsed_info["END_A_01"][0])
    # Also guard Choice 2 on the A5_01 choice node with Flag_EndingC_Locked == false
    for nid, n in builder.nodes.items():
        if nid.startswith("A5_01") and len(n["choices"]) >= 2:
            n["choices"][1]["condition"] = {
                "variableId": VAR_ID_BY_NAME["Flag_EndingC_Locked"],
                "op": "==",
                "value": "false",
            }
            n["choices"][1]["hideWhenLocked"] = False
            n["choices"][1]["lockedHint"] = "污染/锚点已锁死 Ending C"

    # Clean any dangling A5_01 subnodes if parser emitted unreferenced COND_A5_01 or similar
    # Add END_B_01 -> D-route unlock check (per 23.md!)
    cond_bd_id = "COND_BD_ROUTE"
    cond_bd = make_node(cond_bd_id, "condition", "隐藏真结局 END D 钥匙检定")
    choice_bd_id = "CHOICE_BD_SPLIT"
    choice_bd = make_node(
        choice_bd_id,
        "scene",
        "终极抉择：铬离子封杀 vs 送王船",
        scene_data=make_scene_content(
            [
                {
                    "id": builder.next_beat_id(),
                    "text": "怀里银白色的铬离子与液态汞投掷罐沉甸甸地发凉——可你口袋里那本《古渡海防抄本》，也在这一刻滚烫得如同烙铁。",
                    "speakerName": "陈屿",
                    "nameplateEnabled": True,
                    "bgAssetId": "builtin:bg-abyss-theater",
                    "spriteAssetId": "builtin:sprite-chenyu-shock",
                    "avatarAssetId": "builtin:avatar-chenyu-shock",
                    "colorPresetId": "bronze-gold",
                    "snowEnabled": True,
                    "dateText": "-1037米 · 命运转折",
                    "cueNote": "真解三把钥匙已齐备：可解锁隐藏结局 D",
                }
            ],
            bg_id="builtin:bg-abyss-theater",
            preset="bronze-gold",
            snow=True,
            date_text="-1037米 · 命运转折",
        ),
    )
    choice_bd["choices"] = [
        {
            "id": "ch_bd_kill",
            "text": "按原计划投掷铬离子与902终止广播（进入 Ending B《南下列车》）",
            "targetNodeId": parsed_info["END_B_02"][0],
            "condition": None,
            "hideWhenLocked": False,
            "lockedHint": "",
            "effects": [],
        },
        {
            "id": "ch_bd_ship",
            "text": "放下屠刀！以泉州古礼「送王船」平等交涉（进入隐藏真结局 Ending D）",
            "targetNodeId": parsed_info["END_D_01"][0],
            "condition": None,
            "hideWhenLocked": False,
            "lockedHint": "",
            "effects": [],
        },
    ]
    builder.nodes[choice_bd_id] = choice_bd

    cond_bd["conditionBranches"] = [
        {
            "id": "br_bd_d",
            "label": "三把隐藏钥匙齐备 (解锁 END D 选择)",
            "condition": {"variableId": VAR_ID_BY_NAME["Flag_AncientChart"], "op": "==", "value": "true"},
            "allConditions": [
                {"variableId": VAR_ID_BY_NAME["Flag_AncientChart"], "op": "==", "value": "true"},
                {"variableId": VAR_ID_BY_NAME["Clue_Chromium_Lore"], "op": "==", "value": "true"},
                {"variableId": VAR_ID_BY_NAME["Bond_HC"], "op": ">=", "value": "2"},
            ],
            "conditionCombinator": "and",
            "targetNodeId": choice_bd_id,
        },
        {
            "id": "br_bd_b",
            "label": "常规 B 线决战",
            "condition": None,
            "targetNodeId": parsed_info["END_B_02"][0],
        },
    ]
    builder.nodes[cond_bd_id] = cond_bd
    wire_exits(builder.nodes, parsed_info["END_B_01"][1], cond_bd_id)

    # Prune unreachable nodes (if any temporary block remained unlinked)
    reachable = set()
    q = deque(["TITLE_P"])
    reachable.add("TITLE_P")
    while q:
        cid = q.popleft()
        n = builder.nodes.get(cid)
        if not n:
            continue
        nxts = []
        if n["type"] == "condition":
            nxts = [b["targetNodeId"] for b in n["conditionBranches"] if b["targetNodeId"]]
        elif n["choices"]:
            nxts = [c["targetNodeId"] for c in n["choices"] if c["targetNodeId"]]
        elif n["nextNodeId"]:
            nxts = [n["nextNodeId"]]
        for nxt in nxts:
            if nxt in builder.nodes and nxt not in reachable:
                reachable.add(nxt)
                q.append(nxt)

    builder.nodes = {k: v for k, v in builder.nodes.items() if k in reachable}

    # Auto layout
    auto_layout_nodes(builder.nodes, "TITLE_P")

    project = {
        "version": 7,
        "id": "proj_fanglan_citong",
        "title": "方蓝：刺桐雨与冰城初雪",
        "startNodeId": "TITLE_P",
        "variables": VARIABLES,
        "nodes": builder.nodes,
        "localAssets": {},
        "updatedAt": 1764800000000,
    }

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(project, f, ensure_ascii=False, indent=2)

    total_beats = sum(len(n["sceneData"].get("beats") or []) for n in builder.nodes.values())
    total_choices = sum(len(n["choices"]) for n in builder.nodes.values())
    total_conds = sum(1 for n in builder.nodes.values() if n["type"] == "condition")
    total_ends = sum(1 for n in builder.nodes.values() if n["type"] == "ending")
    print(f"Imported successfully -> {OUT_PATH}")
    print(f"Nodes: {len(builder.nodes)} | Total Story Beats: {total_beats} | Choice Points: {total_choices} | Condition Routers: {total_conds} | Endings: {total_ends}")


if __name__ == "__main__":
    main()
