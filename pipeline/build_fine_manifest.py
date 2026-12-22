#!/usr/bin/env python3
"""Build a fine-grained beat-level manifest.json from every [BG: ...] tag in the active editor script."""

import json
from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parent
EXTRACTED_PATH = PIPELINE_DIR / "fine_scenes_extracted.json"
MANIFEST_PATH = PIPELINE_DIR / "manifest.json"

# Already-completed P_01 and P_02 BG tags (indices 1..5 in 11.md)
SKIP_NODES = {"P_01", "P_02"}

# Already generated pilot scene mapping
EXISTING_SCENES = {
    "方蓝海洋公园_前海展区（无人、幽蓝水箱冷光）": "A1_01_qianhai",
}


def pick_film_and_grade(bg: str, node: str) -> tuple[list[dict], str]:
    """Select curated TMDB movie references and professional color grading per fine-grained [BG:] shot."""
    t = bg

    # 1. Special surreal / train / jeep / car
    if "吉普车" in t or "车窗" in t:
        if "探照灯" in t or "废墟" in t:
            return (
                [{"query": "Prisoners", "year": 2013}, {"query": "Black Coal, Thin Ice", "year": 2014}, {"query": "Blade Runner 2049", "year": 2017}],
                "罗杰·迪金斯式冷冽车内逆光电影调色：车窗外惨白探照灯强光刺破深蓝暴雪夜，车内剪影高反差，车玻璃结霜与强光眩光（halation），肃杀临战氛围。",
            )
        return (
            [{"query": "Drive My Car", "year": 2021}, {"query": "Fargo", "year": 1996}, {"query": "Black Coal, Thin Ice", "year": 2014}],
            "深夜公路电影胶片调色：Kodak Vision3 500T，车厢内部暗灰低照度，窗外飞驰的哈尔滨深蓝暴雪与惨白路灯拉出冷色光轨，孤寂紧迫。",
        )
    if "绿皮火车" in t or "意识流" in t:
        return (
            [{"query": "Snowpiercer", "year": 2013}, {"query": "2046", "year": 2004}, {"query": "Spirited Away", "year": 2001}],
            "王家卫与超现实冷暖分裂调色：车厢左侧窗外为极寒靛蓝哈尔滨暴雪，右侧窗外为温润金橘泉州夕阳，车厢内部冷暖光影交错融合，35mm 柔光胶片颗粒，如梦似幻。",
        )

    # 2. Quanzhou / Chongwu / Minnan warm coastal & rain scenes
    if "崇武海岸" in t or ("海神庙" in t and "大海" in t) or ("湛蓝大海" in t):
        return (
            [{"query": "Our Little Sister", "year": 2015}, {"query": "Portrait of a Lady on Fire", "year": 2019}, {"query": "A Summer at Grandpa's", "year": 1984}],
            "富士 Eterna 温暖海岸电影调色：夕阳金橘与绯红刺桐花暖调映照深蓝海面，海风微雾带自然高光柔焦，辽阔治愈、充满史诗尾声感。",
        )
    if "暴雨" in t and "泉州" in t:
        return (
            [{"query": "In the Mood for Love", "year": 2000}, {"query": "Millennium Mambo", "year": 2001}, {"query": "Memories of Murder", "year": 2003}],
            "侯孝贤/王家卫式湿润雨景胶片调色：冷青雨幕笼罩红砖骑楼，湿滑青石板反光，低饱和暖红砖色与冷灰天空对撞，细腻颗粒与淡淡忧郁。",
        )
    if "泉州" in t or "西街" in t or "旧馆驿" in t or "骑楼" in t:
        return (
            [{"query": "A Brighter Summer Day", "year": 1991}, {"query": "Yi Yi", "year": 2000}, {"query": "In the Mood for Love", "year": 2000}],
            "台湾新电影暖金午后/黄昏胶片调色：Kodak Portra/Vision3 质感，金黄落日余晖洒在红砖燕尾脊与古榕树影上，温润怀旧、人间烟火气十足。",
        )

    # 3. Harbin warm indoor daily life (office, loft, kitchen, street stall)
    if "办公室" in t or "红木桌" in t:
        return (
            [{"query": "Tinker Tailor Soldier Spy", "year": 2011}, {"query": "Zodiac", "year": 2007}, {"query": "Oppenheimer", "year": 2023}],
            "冷峻官僚悬疑电影调色：暖木棕与压抑暗绿灰阴影，室内台灯暖光与窗外寒冬灰白冷光形成微妙张力，克制、沉稳而暗藏机锋。",
        )
    if "铜锅" in t or "阁楼" in t and ("温暖" in t or "热气" in t):
        return (
            [{"query": "Little Forest", "year": 2018}, {"query": "Shoplifters", "year": 2018}, {"query": "Her", "year": 2013}],
            "日系温暖冬夜居家胶片调色：室内琥珀暖黄与橙红灯光包裹热气，窗外飘落靛蓝细雪，柔和高光晕影，温馨松弛的群像日常感。",
        )
    if "烤冷面" in t:
        return (
            [{"query": "Fallen Angels", "year": 1995}, {"query": "Black Coal, Thin Ice", "year": 2014}, {"query": "Midnight Diner", "year": 2015}],
            "东北冬夜街头电影调色：昏黄路灯与煤炉暖光穿透寒夜白雾，四周深蓝雪夜冷调衬托人间烟火，Kodak 500T 高感胶片颗粒。",
        )
    if "松花江" in t:
        return (
            [{"query": "The Revenant", "year": 2015}, {"query": "Black Coal, Thin Ice", "year": 2014}, {"query": "Fargo", "year": 1996}],
            "极寒冰面夜拍电影调色：深邃冷蓝冰原与雪夜，一束锐利暖白车灯/探照灯划破茫茫飞雪，高对比度动感电影质感。",
        )

    # 4. Archive / basement / dormitory
    if "档案库" in t or "地下通道" in t:
        return (
            [{"query": "Se7en", "year": 1995}, {"query": "Zodiac", "year": 2007}, {"query": "Cure", "year": 1997}],
            "大卫·芬奇式暗绿悬疑调色：惨白应急荧光灯带冷绿偏移，成排铁皮文件柜投下深重阴影，低饱和胶片颗粒，肃杀解密感。",
        )
    if "宿舍走廊" in t:
        return (
            [{"query": "An Elephant Sitting Still", "year": 2018}, {"query": "Cure", "year": 1997}, {"query": "Burning", "year": 2018}],
            "阴郁清晨写实电影调色：灰白阴沉窗光与老式水泥走廊冷灰青调，低反差清冷空气感，暴风雨前的压抑宁静。",
        )

    # 5. Quarantine loft / dark room / smoke
    if "彻底漆黑" in t or "暗视力" in t:
        return (
            [{"query": "Hereditary", "year": 2018}, {"query": "Pulse", "year": 2001}, {"query": "The Lighthouse", "year": 2019}],
            "极暗夜视单色恐惧调色：几乎纯黑的炭蓝暗部中仅存极微弱灰白轮廓微光，强烈暗部胶片颗粒，令人窒息的窥视感与恐怖张力。",
        )
    if "暗绿烟雾" in t or "封控" in t:
        return (
            [{"query": "Long Day's Journey Into Night", "year": 2018}, {"query": "The Wailing", "year": 2016}, {"query": "Hereditary", "year": 2018}],
            "密闭心理惊悚电影调色：病态暗绿烟雾与昏黄台灯/惨白顶灯混杂，室内压抑凌乱，强烈冷暖异化感。",
        )

    # 6. Construction site / plaza / dawn / sinkhole
    if "地陷竖井" in t:
        return (
            [{"query": "Prometheus", "year": 2012}, {"query": "Arrival", "year": 2016}, {"query": "Sicario", "year": 2015}],
            "宏大科幻惊悚夜拍调色：深黑暴雪夜中数道高功率冷白探照灯光柱直射巨大深渊竖井，水雾雪尘翻涌，史诗级压迫感。",
        )
    if "红蓝警灯" in t:
        return (
            [{"query": "Black Coal, Thin Ice", "year": 2014}, {"query": "Prisoners", "year": 2013}, {"query": "Nightcrawler", "year": 2014}],
            "冷冽罪案电影夜拍调色：深蓝暴雪街道上红蓝警灯在积雪与雾气中散射出浓烈霓虹光晕，劫后余生的冷峻冲击力。",
        )
    if "砖垛" in t or "碘钨灯" in t or ("工地" in t and ("雪" in t or "夜" in t or "凌晨" in t)):
        return (
            [{"query": "Black Coal, Thin Ice", "year": 2014}, {"query": "An Elephant Sitting Still", "year": 2018}, {"query": "The Wild Goose Lake", "year": 2019}],
            "哈尔滨寒夜写实电影调色：Kodak Vision3 500T，暗部沉冷钢蓝，孤立的昏黄碘钨灯/探照灯暖光穿透漫天飞雪，荒凉孤寂。",
        )
    if "清晨" in t or "阳光明媚" in t or "雪后初霁" in t or "雨过天晴" in t:
        if "细雨" in t or "灰蒙蒙" in t:
            return (
                [{"query": "Memories of Murder", "year": 2003}, {"query": "An Elephant Sitting Still", "year": 2018}, {"query": "Prisoners", "year": 2013}],
                "清冷阴雨破晓电影调色：低饱和冷灰蓝天色，湿冷地面反光，淡淡雾气，劫后余生却无人记得的苍凉感。",
            )
        return (
            [{"query": "The Revenant", "year": 2015}, {"query": "Eternal Sunshine of the Spotless Mind", "year": 2004}, {"query": "Love Letter", "year": 1995}],
            "清澈冬日晨曦胶片调色：澄澈湛蓝晴空与金白色朝阳洒在积雪与广场上，通透高光，温暖释然的重生感。",
        )

    # 7. Aquarium / corridor / stairwell / closet / orca / lobby / backstage
    if "虎鲸" in t or "标本室" in t:
        return (
            [{"query": "Arrival", "year": 2016}, {"query": "Blade Runner 2049", "year": 2017}, {"query": "The Lighthouse", "year": 2019}],
            "极低饱和冷灰黑巨物恐惧调色：单一冷白聚光灯穿透黑暗微尘，四周陷入深渊暗影，极高电影对比度，窒息而庄严。",
        )
    if "杂物间" in t or "金属展柜" in t:
        return (
            [{"query": "Alien", "year": 1979}, {"query": "10 Cloverfield Lane", "year": 2016}, {"query": "Pulse", "year": 2001}],
            "极端幽闭恐怖电影调色：近乎漆黑的狭小铁皮/水泥空间，仅由门缝透进一道锐利惨白冷光，高噪点暗部质感，呼吸凝滞。",
        )
    if "公厕" in t:
        return (
            [{"query": "The Shining", "year": 1980}, {"query": "Cure", "year": 1997}, {"query": "Saw", "year": 2004}],
            "恐怖片频闪日光灯调色：病态惨白与脏青绿色调，老旧瓷砖与斑驳海报形成诡异不协调感，令人脊背发凉。",
        )
    if "蓝地灯" in t:
        return (
            [{"query": "Ex Machina", "year": 2014}, {"query": "Tron: Legacy", "year": 2010}, {"query": "Blade Runner 2049", "year": 2017}],
            "极简冷酷科幻电影调色：深沉墨黑金属通道中仅靠两侧地面幽蓝地灯无限延伸，锐利对称透视，深海级寒意。",
        )
    if "37 号门" in t or "宇宙深空" in t:
        return (
            [{"query": "Interstellar", "year": 2014}, {"query": "2001: A Space Odyssey", "year": 1968}, {"query": "Annihilation", "year": 2018}],
            "超现实深空科幻电影调色：工业后台冷钢暗影向上渐变融入深邃漆黑星空与微弱星云幽蓝光辉，宏大眩晕。",
        )
    if "入口大厅" in t:
        if "正午阳光" in t:
            return (
                [{"query": "Stalker", "year": 1979}, {"query": "28 Days Later", "year": 2002}, {"query": "Midsommar", "year": 2019}],
                "诡异过曝白昼梦核（Liminal Space）电影调色：刺眼惨白过曝的正午阳光倾泻进空无一人的陈旧大厅，极度寂静与不真实感。",
            )
        if "细雪" in t:
            return (
                [{"query": "Eternal Sunshine of the Spotless Mind", "year": 2004}, {"query": "Blade Runner 2049", "year": 2017}, {"query": "Solaris", "year": 1972}],
                "温柔虚幻冷白电影调色：没有太阳的恒定冷银灰光影，细雪在空旷大厅内静静飘落，永恒、孤独而诡异的伊甸园氛围。",
            )
        return (
            [{"query": "Blade Runner 2049", "year": 2017}, {"query": "Stalker", "year": 1979}, {"query": "Arrival", "year": 2016}],
            "虚假黄昏冷暖交错电影调色：残阳橘红余晖与大厅幽冷蓝灰阴影剧烈碰撞，时间错乱的荒诞与孤寂。",
        )
    if "鱼缸" in t or "前海" in t or "引水渠" in t:
        return (
            [{"query": "The Shape of Water", "year": 2017}, {"query": "The Abyss", "year": 1989}, {"query": "Blade Runner 2049", "year": 2017}],
            "深海幽蓝焦散电影调色：高密度深靛蓝与银蓝水波微光，潮湿墙面反射晃动光斑，静谧神秘而暗藏杀机。",
        )
    if "毛坯" in t or "楼梯" in t or "长廊" in t or "后台" in t or "维修间" in t or "检票" in t:
        return (
            [{"query": "Cure", "year": 1997}, {"query": "Pulse", "year": 2001}, {"query": "The Shining", "year": 1980}],
            "日式心理惊悚与工业冷调电影调色：暗青灰混凝土与惨白/幽绿应急灯微光，强烈纵深感与潮湿金属质感，安静压抑。",
        )

    # 8. Abyss theater / climax / endings (A5 & END_A/B/C/D)
    if "金红香火" in t or "星辉" in t:
        return (
            [{"query": "Life of Pi", "year": 2012}, {"query": "Interstellar", "year": 2014}, {"query": "Your Name.", "year": 2016}],
            "东方民俗与宇宙科幻融合史诗调色：深空幽蓝水池中骤然升起温暖金红香火光与漫天银白星辉极光，震撼神圣、催人泪下。",
        )
    if "静止的黑白" in t:
        return (
            [{"query": "The Lighthouse", "year": 2019}, {"query": "Schindler's List", "year": 1993}, {"query": "Roma", "year": 2018}],
            "极致高反差黑白银盐胶片调色：时间静止的深渊剧场，漫天悬停的黑水与雪片定格在空中，冷峻绝望的艺术电影质感。",
        )
    if "清澈湛蓝" in t:
        return (
            [{"query": "The Abyss", "year": 1989}, {"query": "Life of Pi", "year": 2012}, {"query": "Arrival", "year": 2016}],
            "虚幻纯净湛蓝电影调色：深渊污浊褪去后呈现不真实的清澈湛蓝波光水池，宁静却暗含细思极恐的虚假美感。",
        )
    if "紫黑色" in t or "暗红雾气" in t:
        return (
            [{"query": "Annihilation", "year": 2018}, {"query": "Dune", "year": 2021}, {"query": "Blade Runner 2049", "year": 2017}],
            "高张力科幻灾变电影调色：深紫黑/暗红雾气与冰冷应急强光剧烈对抗，碎石尘埃翻滚，末日决战般的视觉冲击。",
        )
    if "悬浮水珠" in t or "幽蓝光晕" in t:
        return (
            [{"query": "Interstellar", "year": 2014}, {"query": "Arrival", "year": 2016}, {"query": "The Abyss", "year": 1989}],
            "失重深空静谧科幻调色：切伦科夫幽蓝光晕笼罩巨大水池，无数晶莹水珠悬停半空折射微光，空灵悲壮。",
        )
    if "剧场" in t or "水池" in t or "广场" in t:
        return (
            [{"query": "Interstellar", "year": 2014}, {"query": "Prometheus", "year": 2012}, {"query": "Blade Runner 2049", "year": 2017}],
            "宏大深渊科幻电影调色：深海蓝黑与冰冷探照灯光束交织，失重崩塌空间尺度惊人，高动态范围电影质感。",
        )

    # Default fallback
    return (
        [{"query": "Blade Runner 2049", "year": 2017}, {"query": "Cure", "year": 1997}],
        "35mm 电影胶片冷峻悬疑调色：深蓝灰阴影与克制暖色高光，细腻颗粒与真实空间层次。",
    )


def main() -> int:
    extracted = json.loads(EXTRACTED_PATH.read_text(encoding="utf-8"))
    old_manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))

    seen_bg: set[str] = set()
    fine_scenes: list[dict] = []

    for item in extracted["doc_bgs"]:
        node = item["node"]
        bg = item["bg_tag"]
        if node in SKIP_NODES:
            continue
        # Deduplicate identical [BG:] text within the same node or globally
        dedup_key = f"{node}::{bg}"
        if dedup_key in seen_bg:
            continue
        seen_bg.add(dedup_key)

        if bg in EXISTING_SCENES:
            scene_id = EXISTING_SCENES[bg]
        else:
            scene_id = f"S{len(fine_scenes) + 1:02d}_{node}"

        tmdb_queries, color_grading = pick_film_and_grade(bg, node)
        ctx_snippet = " ".join(item.get("context") or [])[:120]

        prompt = (
            f"参考这张电影构图与空间透视，精确还原以下细分剧情场景：{bg}。"
            f"画面需严格贴合剧本当下氛围（剧情语境：{ctx_snippet}），"
            f"空镜构图，无人物正脸特写，无任何文字、字幕或水印。"
        )

        fine_scenes.append(
            {
                "id": scene_id,
                "title": bg[:42],
                "bg_tag": bg,
                "file": item["file"],
                "line": item["line"],
                "node": node,
                "tmdb_queries": tmdb_queries,
                "color_grading": color_grading,
                "prompt": prompt,
            }
        )

    old_manifest["scenes"] = fine_scenes
    MANIFEST_PATH.write_text(json.dumps(old_manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Updated manifest.json with {len(fine_scenes)} fine-grained beat-level scenes and {len(old_manifest['portraits'])} portraits.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
