"""Record all 5 theatrical cinema VO takes in ONE Seed Audio 1.5 omni-dubbing session (72 credits), then split & master."""
import re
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

SESSION_PROMPT = (
    "这是一场电影预告片的棚内配音录制，共5段独立台词。每段之间必须保持完整的2秒绝对静音停顿，方便后期剪辑。\n"
    "全程严禁播音腔或机械朗读，必须像真实华语院线电影演员一样，有真实的呼吸声、气声、情绪起伏和自然口语停顿。\n\n"
    "第一段（苍老低沉、温暖敬畏的老庙祝，像雨夜烛火旁轻声叮嘱）：\n"
    "“北方没有海，只有冰。真撞见天上掉进水里的大鱼……要拿大船，送它走。”\n"
    "（停顿2秒）\n\n"
    "第二段（压低嗓音、极寒雪夜中带着微微颤栗与惊悚寒意的少年独白）：\n"
    "“规则第一条，你身边没有任何同行者。可为什么……她的雪地靴周围，连一滴雪都没有融化？”\n"
    "（停顿2秒）\n\n"
    "第三段（少年由隐忍到彻底爆发的决绝呐喊，情感滚烫真挚）：\n"
    "“哪怕下面就是地狱……这一次，也是我自己选的路！”\n"
    "（停顿2秒）\n\n"
    "第四段（史诗高潮时刻充满力量与热泪的宣言，胸腔共鸣饱满）：\n"
    "“今晚，在哈尔滨地底一千米……起一场泉州古港，送王船！”\n"
    "（停顿2秒）\n\n"
    "第五段（劫后余生、极轻极暖的少女贴耳气声耳语，带着温柔笑意）：\n"
    "“平安。……走吧，去泉州。”"
)


def main():
    state = load_state()
    raw_session = RAW_AUDIO / "vo_v2_omni_session_raw.mp3"
    args = [
        "node", "create", "audio",
        "--project-id", PROJECT_ID,
        "--model", "seed_audio_v1_5",
        "--mode", "tts",
        "--scenario", "omni-dubbing",
        "--title", "电影预告片全五幕演员级配音棚录合集",
        "--prompt", SESSION_PROMPT,
    ]
    ok = submit_and_wait("trailer_vo_v2_omni_session", args, raw_session, state, credit_ceiling=76)
    if not ok:
        print("[ERR] Omni session failed.")
        sys.exit(1)

    # Probe duration and detect silence intervals so we can split accurately
    dur = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(raw_session)],
        text=True,
    ).strip()
    print(f"[SESSION] {raw_session.name} duration = {float(dur):.2f}s")

    p = subprocess.run(
        ["ffmpeg", "-i", str(raw_session), "-af", "silencedetect=noise=-35dB:d=0.6", "-f", "null", "-"],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    for line in p.stderr.splitlines():
        if "silence_" in line:
            print(" ", line)


if __name__ == "__main__":
    main()
