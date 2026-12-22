"""Generate theatrical non-robotic cinema voiceovers using Seed Audio 1.5 omni-dubbing + FFmpeg vocal mastering."""
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from produce_trailer_assets import (
    PROJECT_ID,
    RAW_AUDIO,
    load_state,
    submit_and_wait,
)

CINEMA_VO_JOBS = [
    {
        "key": "trailer_vo_v2_01_keeper",
        "raw": "vo_v2_01_keeper_raw.mp3",
        "out": "vo_v2_01_keeper.mp3",
        "title": "电影感旁白01-老庙祝雨夜低语",
        "prompt": (
            "【声音与表演指导】一位七十岁饱经沧桑的闽南老庙祝，声音低沉沙哑、温暖又带着敬畏感，语速缓慢从容，"
            "句间有自然的呼吸与停顿，像是深夜在古庙烛火旁对少年轻声叮嘱，绝不是播音腔，带有真实电影对白质感。\n"
            "【台词】少年郎……北方没有海，只有冰。真撞见从天上掉进水里的大鱼，别拿刀捅它。要问它从哪座海口漂来……再拿大船，送它走。"
        ),
    },
    {
        "key": "trailer_vo_v2_02_hook_rules",
        "raw": "vo_v2_02_hook_rules_raw.mp3",
        "out": "vo_v2_02_hook_rules.mp3",
        "title": "电影感旁白02-雪夜规则悬疑低语",
        "prompt": (
            "【声音与表演指导】年轻男性电影主角的内心独白，声音压低、带着极寒雪夜里的轻微颤栗与不可思议的寒意，"
            "贴近耳畔的气声感，自然停顿、真实口语节奏，悬疑电影预告片质感，不要机械播音腔。\n"
            "【台词】规则第一条……你身边，没有任何同行者。可为什么……她的雪地靴周围，连一滴雪都没有融化？"
        ),
    },
    {
        "key": "trailer_vo_v2_03_chenyu_awaken",
        "raw": "vo_v2_03_chenyu_awaken_raw.mp3",
        "out": "vo_v2_03_chenyu_awaken.mp3",
        "title": "电影感旁白03-陈屿情绪爆发觉醒",
        "prompt": (
            "【声音与表演指导】二十岁出头的清冽少年声线，前半句克制隐忍、微微咬牙，后半句情绪彻底爆发、"
            "坚定决绝，带着真实的气息起伏和少年孤勇感，像日漫剧场版与青春电影高潮对白。\n"
            "【台词】世界想用高墙和规则，把一切异类锁死在零下三十度的地底……哪怕下面就是地狱，这一次，也是我自己选的路！"
        ),
    },
    {
        "key": "trailer_vo_v2_04_climax_167",
        "raw": "vo_v2_04_climax_167_raw.mp3",
        "out": "vo_v2_04_climax_167.mp3",
        "title": "电影感旁白04-16.7km/s送王船史诗高潮",
        "prompt": (
            "【声音与表演指导】充满史诗感染力与炽热情感的青年男声，声音清亮有力、胸腔共鸣饱满，从深呼吸起势逐步推向震撼的高昂呐喊，"
            "像好莱坞科幻灾难片最后发射时刻的决绝宣言，情感滚烫真挚，绝不机械。\n"
            "【台词】突破第一宇宙速度，七点九千米每秒！今晚，在哈尔滨地底一千米……起一场泉州古港，送王船！"
        ),
    },
    {
        "key": "trailer_vo_v2_05_bingan_whisper",
        "raw": "vo_v2_05_bingan_whisper_raw.mp3",
        "out": "vo_v2_05_bingan_whisper.mp3",
        "title": "电影感旁白05-尾声温柔气声耳语",
        "prompt": (
            "【声音与表演指导】温柔清澈的年轻少女声音，极轻、极暖的贴耳气声，带着劫后余生的释然微笑与淡淡叹息，"
            "语速轻缓温柔，真实电影尾声对白。\n"
            "【台词】平安。……走吧，去泉州。"
        ),
    },
]


def master_cinema_vocal(src: Path, dst: Path):
    """Apply warm cinema studio vocal EQ, gentle de-ess, subtle theater room reverb, and loudness leveling."""
    af = (
        "highpass=f=75,"
        "equalizer=f=170:t=q:w=1.2:g=2.5,"
        "equalizer=f=3000:t=q:w=1.4:g=1.6,"
        "equalizer=f=6800:t=q:w=2.0:g=-3.0,"
        "aecho=0.82:0.86:34|58:0.13|0.07,"
        "acompressor=threshold=-18dB:ratio=2.8:attack=12:release=140:makeup=2,"
        "loudnorm=I=-15:TP=-1.5:LRA=8"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(src), "-af", af, "-c:a", "libmp3lame", "-b:a", "256k", str(dst)],
        check=True, capture_output=True, text=True,
    )
    dur = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(dst)],
        text=True,
    ).strip()
    print(f"  [MASTERED] {dst.name} -> {float(dur):.2f}s")


def main():
    state = load_state()
    ok = 0
    for j in CINEMA_VO_JOBS:
        raw_path = RAW_AUDIO / j["raw"]
        out_path = RAW_AUDIO / j["out"]
        args = [
            "node", "create", "audio",
            "--project-id", PROJECT_ID,
            "--model", "seed_audio_v1_5",
            "--mode", "tts",
            "--scenario", "omni-dubbing",
            "--title", j["title"],
            "--prompt", j["prompt"],
        ]
        if submit_and_wait(j["key"], args, raw_path, state, credit_ceiling=20):
            master_cinema_vocal(raw_path, out_path)
            ok += 1
    print(f"\n=== CINEMA VO V2 DONE: {ok}/{len(CINEMA_VO_JOBS)} ===")


if __name__ == "__main__":
    main()
