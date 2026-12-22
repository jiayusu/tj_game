"""Generate 5 native 1080p Seedance 2.5 hero clips to eliminate all static stills and upgrade the climax."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from produce_trailer_assets import (
    PROJECT_ID,
    ROOT,
    RAW_VIDEO,
    load_state,
    ensure_uploaded,
    submit_and_wait,
)

CLIPS_1080P = [
    {
        "key": "trailer_vid_11_boots_1080p",
        "out": "clip_11_boots_1080p.mp4",
        "imgs": [ROOT / "pic/scenes/prologue_expand/P02_E13_insert_dry_snow_boots.png"],
        "prompt": (
            "电影级1080p微距慢动作镜头，极寒暴雪夜的地面雪地靴特写。细密晶莹的雪花不断飘落，"
            "靴子周围的积雪诡异地保持绝对干燥、没有一丝融化痕迹，冷蓝月光在雪粒上泛起寒霜微光，"
            "镜头极缓推进并轻微压低视角，悬疑惊悚电影质感，24fps胶片颗粒，无文字无水印。"
        ),
        "duration": 5,
    },
    {
        "key": "trailer_vid_12_keeper_scroll_1080p",
        "out": "clip_12_keeper_scroll_1080p.mp4",
        "imgs": [
            ROOT / "pic/scenes/prologue_expand/P01_E10_cg_keeper_ear_whisper.png",
            ROOT / "pic/scenes/prologue_expand/P01_E08_insert_wangchuan_scroll.png",
        ],
        "prompt": (
            "电影级1080p一镜到底丝滑转场：从泉州雨夜古庙烛火映照下的老庙祝低语侧影，"
            "在飘散的香火青烟与雨幕光斑中自然推镜叠化，无缝过渡到案几上缓缓展开的古老朱砂王船古卷，"
            "卷轴上金红墨迹在摇曳烛光下微弱流转，庄重神秘的中式民俗史诗氛围，24fps，无字幕无水印。"
        ),
        "duration": 5,
    },
    {
        "key": "trailer_vid_13_watermelon_1080p",
        "out": "clip_13_watermelon_1080p.mp4",
        "imgs": [ROOT / "pic/scenes/act3_4_expand/A4_E11_insert_watermelon_deep_space.png"],
        "prompt": (
            "电影级1080p科幻超现实微距镜头，深空星尘与悬浮碎冰环绕中，切开的鲜红西瓜在冷蓝宇宙微光里缓慢自转，"
            "细碎冰晶与星辉尘埃漂浮划过前景，镜头平滑环绕推进，诺兰式深空宿命感与诡谲美学，高动态范围，无字幕。"
        ),
        "duration": 5,
    },
    {
        "key": "trailer_vid_14_wangchuan_1080p",
        "out": "clip_14_wangchuan_1080p.mp4",
        "imgs": [
            ROOT / "pic/scenes/END_D_04_cg_wangchuan_aurora.png",
            ROOT / "pic/scenes/act5_endings_expand/END_D_E04_wide_harbin_aurora_sky.png",
        ],
        "prompt": (
            "IMAX 1080p史诗高潮大场面：银色鲭鱼化作沸腾的银金极光巨浪，托举着挂满炽热红灯笼与星光巨帆的"
            "百米泉州古港巨型木制王船垂直破空而出！镜头一路仰拍追随王船化作璀璨金色星光尾迹劈开哈尔滨俄式教堂雪夜苍穹，"
            "满城银金双色极光盛大绽放直冲银河深空，粒子璀璨震撼，24fps，无字幕。"
        ),
        "duration": 5,
    },
    {
        "key": "trailer_vid_15_mackerel_1080p",
        "out": "clip_15_mackerel_1080p.mp4",
        "imgs": [ROOT / "pic/scenes/act3_4_expand/A4_E10_cg_mackerel_leap_polar_gate.png"],
        "prompt": (
            "IMAX 1080p奇观大仰拍：漆黑如镜的地下剧场巨型水池轰然破水，数以万计散发幽蓝生物荧光的银色鲭鱼"
            "汇聚成浩瀚星河优雅跃空，在深邃冰海与丁达尔体积光柱中齐刷刷飞向极地馆拱门，"
            "镜头平稳缓慢旋转推进，空灵壮阔且令人屏息，24fps，无字幕。"
        ),
        "duration": 5,
    },
]


def main():
    state = load_state()
    ok_count = 0
    for item in CLIPS_1080P:
        for p in item["imgs"]:
            if not p.exists():
                raise FileNotFoundError(f"Missing source image: {p}")
        ref_ids = [ensure_uploaded(p, state) for p in item["imgs"]]
        args = [
            "node", "create", "video",
            "--project-id", PROJECT_ID,
            "--model", "seedance_2.5",
            "--mode", "first_last_frame",
            "--resolution", "1080p",
            "--ratio", "16:9",
            "--duration", str(item["duration"]),
            "--prompt", item["prompt"],
        ]
        for rid in ref_ids:
            args += ["--ref", f"res:{rid}"]
        out_path = RAW_VIDEO / item["out"]
        if submit_and_wait(item["key"], args, out_path, state, credit_ceiling=300):
            ok_count += 1
        else:
            print(f"  [WARN] {item['key']} did not complete cleanly.")
    print(f"\n=== 1080P UPGRADE DONE: {ok_count}/{len(CLIPS_1080P)} ===")


if __name__ == "__main__":
    main()
