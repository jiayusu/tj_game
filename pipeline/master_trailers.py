import os
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(r"A:\10_Projects\tj_game")
RAW_VID = ROOT / "trailers" / "raw" / "video"
RAW_AUD = ROOT / "trailers" / "raw" / "audio"
WORK = ROOT / "trailers" / "work"
OUT = ROOT / "trailers" / "final"
FONTS_DIR = Path(r"C:\Windows\Fonts")

SERIF_FONT = str(FONTS_DIR / "STZHONGS.TTF")
SANS_FONT = str(FONTS_DIR / "msyhbd.ttc")
if (FONTS_DIR / "NotoSerifSC-VF.ttf").exists():
    SERIF_FONT = str(FONTS_DIR / "NotoSerifSC-VF.ttf")
if (FONTS_DIR / "NotoSansSC-VF.ttf").exists():
    SANS_FONT = str(FONTS_DIR / "NotoSansSC-VF.ttf")


def run_ff(cmd: list[str], desc: str = ""):
    if desc:
        print(f"[FFMPEG] {desc}")
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if p.returncode != 0:
        print(f"[ERR] {desc} failed:\n{p.stderr[-1200:]}", file=sys.stderr)
        raise RuntimeError(f"ffmpeg failed: {desc}")


def draw_tracked_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, cx: int, y: int, fill, tracking: int = 4, shadow: bool = True):
    widths = [draw.textbbox((0, 0), ch, font=font)[2] for ch in text]
    total_w = sum(widths) + tracking * max(0, len(text) - 1)
    x = cx - total_w // 2
    for ch, w in zip(text, widths):
        if shadow:
            draw.text((x + 3, y + 3), ch, font=font, fill=(0, 0, 0, 210))
        draw.text((x, y), ch, font=font, fill=fill)
        x += w + tracking


def make_title_card_png(path: Path, w: int, h: int, main_text: str, sub_text: str = "", accent=(210, 48, 56), bg_rgba=(5, 7, 11, 255), main_size: int = 76, sub_size: int = 28, tracking: int = 12):
    img = Image.new("RGBA", (w, h), bg_rgba)
    draw = ImageDraw.Draw(img)
    f_main = ImageFont.truetype(SERIF_FONT, main_size)
    f_sub = ImageFont.truetype(SANS_FONT, sub_size)
    cy = h // 2 - (36 if sub_text else 0)
    # Thin cinema accent rule
    rule_w = min(w - 160, 420)
    draw.rectangle([w // 2 - rule_w // 2, cy - 26, w // 2 + rule_w // 2, cy - 23], fill=(*accent, 230))
    lines = main_text.split("\n")
    y_cur = cy
    for ln in lines:
        draw_tracked_text(draw, ln, f_main, w // 2, y_cur, (245, 245, 248, 255), tracking=tracking)
        y_cur += int(main_size * 1.32)
    if sub_text:
        draw_tracked_text(draw, sub_text, f_sub, w // 2, y_cur + 14, (195, 208, 224, 235), tracking=4)
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path)


def make_subtitle_overlay_png(path: Path, w: int, h: int, cn: str, en: str = "", vertical: bool = False):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    if vertical:
        # Bottom safe zone for Douyin/TikTok (above UI chrome)
        f_cn = ImageFont.truetype(SANS_FONT, 54)
        f_en = ImageFont.truetype(SANS_FONT, 24)
        y_base = int(h * 0.72)
        # Soft dark gradient pill
        draw.rounded_rectangle([60, y_base - 24, w - 60, y_base + (125 if en else 84)], radius=18, fill=(5, 8, 14, 165))
        draw_tracked_text(draw, cn, f_cn, w // 2, y_base, (255, 255, 255, 255), tracking=3)
        if en:
            draw_tracked_text(draw, en, f_en, w // 2, y_base + 72, (205, 220, 240, 235), tracking=2)
    else:
        # Inside lower letterbox bar for 16:9 CinemaScope feel
        f_cn = ImageFont.truetype(SERIF_FONT, 38)
        f_en = ImageFont.truetype(SANS_FONT, 20)
        y_base = h - 102
        draw_tracked_text(draw, cn, f_cn, w // 2, y_base, (248, 248, 252, 255), tracking=5)
        if en:
            draw_tracked_text(draw, en, f_en, w // 2, y_base + 50, (195, 210, 228, 225), tracking=3)
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path)


def make_vertical_hook_banner(path: Path, w: int, h: int, top_tag: str, big_hook: str):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    f_tag = ImageFont.truetype(SANS_FONT, 34)
    f_hook = ImageFont.truetype(SERIF_FONT, 64)
    y_top = int(h * 0.13)
    draw.rounded_rectangle([90, y_top - 16, w - 90, y_top + 48], radius=10, fill=(196, 36, 48, 225))
    draw_tracked_text(draw, top_tag, f_tag, w // 2, y_top - 4, (255, 255, 255, 255), tracking=4, shadow=False)
    y_cur = y_top + 74
    for ln in big_hook.split("\n"):
        draw_tracked_text(draw, ln, f_hook, w // 2, y_cur, (255, 252, 245, 255), tracking=4)
        y_cur += 82
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path)


def prep_video_segment(src_mp4: Path, out_mp4: Path, dur: float, w: int, h: int, start: float = 0.0, letterbox: bool = True, speed: float = 1.0, fade_in: float = 0.0, fade_out: float = 0.0, overlay_png: Path | None = None):
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    # Scale + crop to exact target WxH, lanczos + subtle cinema micro-contrast + optional 2.39:1 letterbox
    vf_parts = [
        f"setpts=PTS/{speed:.4f}",
        f"scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos",
        f"crop={w}:{h}",
        "unsharp=5:5:0.45:5:5:0.0",
        "eq=contrast=1.06:saturation=1.10:brightness=-0.01",
        "fps=30",
    ]
    if letterbox and w > h:
        bar = int(h * 0.105)  # 2.35:1 cinema bars (114px top & bottom on 1080p)
        vf_parts.append(f"drawbox=x=0:y=0:w=iw:h={bar}:color=black:t=fill")
        vf_parts.append(f"drawbox=x=0:y=ih-{bar}:w=iw:h={bar}:color=black:t=fill")
    if fade_in > 0:
        vf_parts.append(f"fade=t=in:st=0:d={fade_in:.2f}")
    if fade_out > 0:
        vf_parts.append(f"fade=t=out:st={max(0.0, dur - fade_out):.2f}:d={fade_out:.2f}")

    cmd = ["ffmpeg", "-y", "-ss", f"{start:.2f}", "-i", str(src_mp4)]
    if overlay_png:
        cmd += ["-loop", "1", "-i", str(overlay_png)]
        fc = f"[0:v]{','.join(vf_parts)}[base];[base][1:v]overlay=0:0:shortest=1[v]"
        cmd += ["-filter_complex", fc, "-map", "[v]"]
    else:
        cmd += ["-vf", ",".join(vf_parts)]
    cmd += ["-t", f"{dur:.2f}", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", str(out_mp4)]
    run_ff(cmd, f"prep {out_mp4.name}")


def prep_still_kenburns(src_img: Path, out_mp4: Path, dur: float, w: int, h: int, zoom_end: float = 1.12, letterbox: bool = True, overlay_png: Path | None = None, flash_in: bool = False):
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    frames = max(1, int(round(dur * 30)))
    z_step = (zoom_end - 1.0) / frames
    vf_parts = [
        f"scale={int(w*1.25)}:{int(h*1.25)}:force_original_aspect_ratio=increase:flags=lanczos",
        f"crop={int(w*1.25)}:{int(h*1.25)}",
        f"zoompan=z='min(zoom+{z_step:.6f},{zoom_end:.3f})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={w}x{h}:fps=30",
        "eq=contrast=1.06:saturation=1.08",
    ]
    if letterbox and w > h:
        bar = int(h * 0.105)
        vf_parts.append(f"drawbox=x=0:y=0:w=iw:h={bar}:color=black:t=fill")
        vf_parts.append(f"drawbox=x=0:y=ih-{bar}:w=iw:h={bar}:color=black:t=fill")
    if flash_in:
        vf_parts.append("fade=t=in:st=0:d=0.14:color=white")

    cmd = ["ffmpeg", "-y", "-loop", "1", "-i", str(src_img)]
    if overlay_png:
        cmd += ["-loop", "1", "-i", str(overlay_png)]
        fc = f"[0:v]{','.join(vf_parts)}[base];[base][1:v]overlay=0:0:shortest=1[v]"
        cmd += ["-filter_complex", fc, "-map", "[v]"]
    else:
        cmd += ["-vf", ",".join(vf_parts)]
    cmd += ["-t", f"{dur:.2f}", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", str(out_mp4)]
    run_ff(cmd, f"kenburns {out_mp4.name}")


def prep_card_clip(card_png: Path, out_mp4: Path, dur: float, fade: float = 0.25):
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    vf = f"fps=30,fade=t=in:st=0:d={fade:.2f},fade=t=out:st={max(0.0, dur - fade):.2f}:d={fade:.2f}"
    run_ff([
        "ffmpeg", "-y", "-loop", "1", "-i", str(card_png),
        "-vf", vf, "-t", f"{dur:.2f}", "-an",
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", str(out_mp4)
    ], f"card {out_mp4.name}")


def concat_segments(seg_list: list[Path], out_mp4: Path):
    lst = WORK / f"{out_mp4.stem}_concat.txt"
    lst.write_text("\n".join(f"file '{p.as_posix()}'" for p in seg_list), encoding="utf-8")
    run_ff([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(lst),
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
        str(out_mp4)
    ], f"concat {out_mp4.name}")


def make_boom_sfx(out_wav: Path):
    if out_wav.exists():
        return
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    # Deep 52Hz->28Hz cinema trailer sub-bass drop
    run_ff([
        "ffmpeg", "-y", "-f", "lavfi",
        "-i", "aevalsrc='0.75*sin(2*PI*(54-26*t/1.4)*t)*exp(-2.6*t)':s=48000:d=1.4",
        "-af", "lowpass=f=140,afade=t=in:st=0:d=0.02,afade=t=out:st=0.9:d=0.5",
        str(out_wav)
    ], "synth cinema sub-bass boom")


def mix_audio_and_mux(video_mp4: Path, final_mp4: Path, total_dur: float, bgm_start: float, bgm_end_fade: float, vo_events: list[tuple[Path, float, float]], boom_times: list[float], silence_start: float | None = None):
    """
    vo_events: list of (audio_path, start_sec, volume)
    boom_times: list of timestamps in seconds for cinema sub-bass hit
    silence_start: optional timestamp where BGM drops to complete silence (for dramatic whisper)
    """
    boom_wav = WORK / "sfx_boom.wav"
    make_boom_sfx(boom_wav)

    cmd = ["ffmpeg", "-y", "-i", str(video_mp4)]
    # Input 1: BGM
    cmd += ["-ss", f"{bgm_start:.2f}", "-t", f"{total_dur:.2f}", "-i", str(RAW_AUD / "bgm_epic_90s.mp3")]

    inputs_idx = 2
    filter_lines = []

    # BGM volume envelope (ducking during VOs + optional silence drop)
    bgm_dur = silence_start if silence_start else total_dur
    bgm_chain = f"[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,atrim=0:{bgm_dur:.2f},afade=t=in:st=0:d=1.2,afade=t=out:st={max(0.0, bgm_dur - bgm_end_fade):.2f}:d={bgm_end_fade:.2f},volume=0.52[bgm]"
    filter_lines.append(bgm_chain)
    mix_labels = ["[bgm]"]

    for vo_path, st, vol in vo_events:
        cmd += ["-i", str(vo_path)]
        ms = int(round(st * 1000))
        lbl = f"[vo{inputs_idx}]"
        filter_lines.append(
            f"[{inputs_idx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
            f"highpass=f=85,compand=attacks=0.05:decays=0.3:points=-80/-80|-20/-16|0/-3,"
            f"volume={vol:.2f},adelay={ms}|{ms}{lbl}"
        )
        mix_labels.append(lbl)
        inputs_idx += 1

    for bt in boom_times:
        cmd += ["-i", str(boom_wav)]
        ms = int(round(bt * 1000))
        lbl = f"[bm{inputs_idx}]"
        filter_lines.append(
            f"[{inputs_idx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
            f"volume=0.85,adelay={ms}|{ms}{lbl}"
        )
        mix_labels.append(lbl)
        inputs_idx += 1

    filter_lines.append(
        f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=longest:dropout_transition=0:normalize=0,"
        f"loudnorm=I=-14:TP=-1.0:LRA=9,atrim=0:{total_dur:.2f}[aout]"
    )

    OUT.mkdir(parents=True, exist_ok=True)
    cmd += [
        "-filter_complex", ";".join(filter_lines),
        "-map", "0:v", "-map", "[aout]",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
        "-movflags", "+faststart",
        str(final_mp4),
    ]
    run_ff(cmd, f"mux final -> {final_mp4.name}")


def build_steam_bilibili_master():
    """1. Steam / Bilibili 16:9 1080p 完整首曝电影级 PV (~68秒)"""
    print("\n================ MASTER 1: Steam / Bilibili (16:9 1080p Epic PV) ================")
    W, H = 1920, 1080
    d = WORK / "m1_steam_bili"
    d.mkdir(parents=True, exist_ok=True)

    # Graphic cards & subtitles
    c_open = d / "c_open.png"
    make_title_card_png(c_open, W, H, "2009 · 哈尔滨方蓝海洋公园", "HARBIN FANGLAN OCEAN PARK  |  CLASSIFIED ARCHIVE", accent=(62, 145, 220), main_size=62)
    c_rules = d / "c_rules.png"
    make_title_card_png(c_rules, W, H, "规则第一条：你身边没有任何同行者", "RULE #1: YOU ARE COMPLETELY ALONE", accent=(210, 48, 56), main_size=58)
    c_speed = d / "c_speed.png"
    make_title_card_png(c_speed, W, H, "7.9 km/s  ━━━▶  16.7 km/s", "FROM EARTH ORBIT TO BEYOND THE SOLAR SYSTEM", accent=(235, 185, 92), main_size=72)
    c_theme = d / "c_theme.png"
    make_title_card_png(c_theme, W, H, "我们没有筑起更高的墙\n我们造了一艘船", "WE BUILT NO HIGHER WALLS. WE BUILT A SHIP.", accent=(235, 185, 92), main_size=64)
    c_end = d / "c_end.png"
    make_title_card_png(c_end, W, H, "方蓝：刺桐雨与冰城初雪", "FANGLAN: RAIN OF QUANZHOU, FIRST SNOW OF HARBIN   |   STEAM 愿望单 & B站预约开启", accent=(210, 48, 56), main_size=78, sub_size=26, tracking=14)

    s1 = d / "sub1.png"
    make_subtitle_overlay_png(s1, W, H, "「北方没有海，只有冰。真撞见天上掉进水里的大鱼，要拿大船送它走。」", "“There is no sea in the north, only ice. Build a ship to send the visitor home.”")
    s2 = d / "sub2.png"
    make_subtitle_overlay_png(s2, W, H, "「为什么她的雪地靴周围，连一滴雪都没有融化？」", "“Why hasn’t a single drop of snow melted around her boots?”")
    s3 = d / "sub3.png"
    make_subtitle_overlay_png(s3, W, H, "「哪怕下面就是地狱，这一次，也是我自己选的路！」", "“Even if hell waits below, this time, I choose my own path!”")
    s4 = d / "sub4.png"
    make_subtitle_overlay_png(s4, W, H, "「今晚，在哈尔滨地底一千米——起一场泉州古港，送王船！」", "“Tonight, 1,000 meters beneath Harbin — we launch the Wangchuan!”")
    s5 = d / "sub5.png"
    make_subtitle_overlay_png(s5, W, H, "「平安。……走吧，去泉州。」", "“Bing An. ...Let’s go to Quanzhou.”")

    segs = []
    def add(name):
        p = d / f"{name}.mp4"
        segs.append(p)
        return p

    # Act I: Quanzhou Omen (0 - 14.5s)
    prep_card_clip(c_open, add("01_card_open"), 2.2)
    prep_video_segment(RAW_VID / "clip_01_jiaobei.mp4", add("02_jiaobei"), 4.8, W, H, fade_in=0.4, overlay_png=s1)
    prep_still_kenburns(ROOT / "pic/scenes/prologue_expand/P01_E10_cg_keeper_ear_whisper.png", add("03_keeper"), 3.6, W, H, zoom_end=1.10, overlay_png=s1)
    prep_still_kenburns(ROOT / "pic/scenes/prologue_expand/P01_E08_insert_wangchuan_scroll.png", add("04_scroll"), 2.4, W, H, zoom_end=1.08, overlay_png=s1)

    # Act II: Harbin Blizzard & Cast (13.0 - 27.5s)
    prep_video_segment(RAW_VID / "clip_02_harbin_gufei.mp4", add("05_gufei"), 4.8, W, H)
    prep_video_segment(RAW_VID / "clip_03_sutinglan_snow.mp4", add("06_sutinglan"), 4.5, W, H, overlay_png=s2)
    prep_still_kenburns(ROOT / "pic/scenes/prologue_expand/P02_E13_insert_dry_snow_boots.png", add("07_boots"), 3.5, W, H, zoom_end=1.12, overlay_png=s2)
    prep_card_clip(c_rules, add("08_card_rules"), 1.8)

    # Act III: Rules & Awakening Escalation (27.6 - 44.5s)
    prep_video_segment(RAW_VID / "clip_04_guijue_timestop.mp4", add("09_guijue"), 4.2, W, H)
    prep_video_segment(RAW_VID / "clip_05_527_rift.mp4", add("10_rift"), 4.6, W, H, overlay_png=s3)
    prep_still_kenburns(ROOT / "pic/scenes/act3_4_expand/A4_E11_insert_watermelon_deep_space.png", add("11_watermelon"), 1.6, W, H, zoom_end=1.14, flash_in=True, overlay_png=s3)
    prep_video_segment(RAW_VID / "clip_06_train_awaken.mp4", add("12_train"), 4.8, W, H, overlay_png=s3)
    prep_card_clip(c_speed, add("13_card_speed"), 1.8)

    # Act IV: Wangchuan 16.7 km/s Climax (44.6 - 63.0s)
    prep_video_segment(RAW_VID / "clip_07_mackerel_galaxy.mp4", add("14_mackerel"), 4.5, W, H, overlay_png=s4)
    prep_video_segment(RAW_VID / "clip_08_songzhixia_hold.mp4", add("15_hold"), 3.8, W, H, overlay_png=s4)
    prep_video_segment(RAW_VID / "clip_09_wangchuan_aurora.mp4", add("16_aurora"), 5.0, W, H, overlay_png=s4)
    prep_card_clip(c_theme, add("17_card_theme"), 2.4)

    # Epilogue Silence + Whisper + Title Slate (60.3 - 70.0s)
    prep_video_segment(RAW_VID / "clip_10_quanzhou_epilogue.mp4", add("18_epilogue"), 4.5, W, H, fade_in=0.5, fade_out=0.8, overlay_png=s5)
    prep_card_clip(c_end, add("19_card_end"), 4.5, fade=0.5)

    raw_concat = d / "video_only.mp4"
    concat_segments(segs, raw_concat)
    total_dur = 2.2+4.8+3.6+2.4 + 4.8+4.5+3.5+1.8 + 4.2+4.6+1.6+4.8+1.8 + 4.5+3.8+5.0+2.4 + 4.5+4.5  # 69.3s

    final_out = OUT / "01_Steam_Bilibili_Official_PV_16x9_1080p.mp4"
    mix_audio_and_mux(
        raw_concat, final_out, total_dur=total_dur,
        bgm_start=0.0, bgm_end_fade=2.2,
        vo_events=[
            (RAW_AUD / "vo_01_keeper.mp3", 1.8, 1.35),
            (RAW_AUD / "vo_02_hook_rules.mp3", 18.2, 1.35),
            (RAW_AUD / "vo_03_chenyu_awaken.mp3", 32.5, 1.40),
            (RAW_AUD / "vo_04_climax_167.mp3", 44.8, 1.45),
            (RAW_AUD / "vo_05_bingan_whisper.mp3", 61.2, 1.45),
        ],
        boom_times=[0.0, 13.0, 25.8, 39.8, 44.6, 57.9, 64.8],
        silence_start=60.8,
    )


def build_douyin_tiktok_vertical():
    """2. 抖音 / TikTok / 小红书 / YouTube Shorts 9:16 竖屏高燃钩子版 (30秒)"""
    print("\n================ MASTER 2: Douyin / TikTok / Xiaohongshu / Shorts (9:16 30s) ================")
    W, H = 1080, 1920
    d = WORK / "m2_vertical_9x16"
    d.mkdir(parents=True, exist_ok=True)

    ov_hook = d / "ov_hook.png"
    make_vertical_hook_banner(ov_hook, W, H, "中式民俗 × 规则怪谈视觉小说", "为什么她的雪地靴周围\n一滴雪都没融化？")
    ov_sub1 = d / "ov_sub1.png"
    make_subtitle_overlay_png(ov_sub1, W, H, "规则第一条：你身边没有任何同行者", "RULE #1: NO ONE IS WITH YOU", vertical=True)
    ov_sub2 = d / "ov_sub2.png"
    make_subtitle_overlay_png(ov_sub2, W, H, "哪怕下面就是地狱，这次由我来选！", "I CHOOSE MY OWN PATH", vertical=True)
    ov_sub3 = d / "ov_sub3.png"
    make_subtitle_overlay_png(ov_sub3, W, H, "16.7 km/s · 泉州古港送王船", "LAUNCHING BEYOND THE SOLAR SYSTEM", vertical=True)

    c_end = d / "c_end_v.png"
    make_title_card_png(c_end, W, H, "方蓝\n刺桐雨与冰城初雪", "立即预约 · 解锁完整版首曝 PV", accent=(210, 48, 56), main_size=76, sub_size=32, tracking=8)

    segs = []
    def add(name):
        p = d / f"{name}.mp4"
        segs.append(p)
        return p

    # 0-4s: Instant 3-second vertical hook!
    prep_still_kenburns(ROOT / "pic/scenes/prologue_expand/P02_E13_insert_dry_snow_boots.png", add("01_hook_boots"), 3.8, W, H, zoom_end=1.18, letterbox=False, overlay_png=ov_hook)
    # 3.8-13.3s: Rapid-fire cast & eerie rules
    prep_video_segment(RAW_VID / "clip_02_harbin_gufei.mp4", add("02_gufei"), 3.2, W, H, start=1.5, letterbox=False, overlay_png=ov_sub1)
    prep_video_segment(RAW_VID / "clip_03_sutinglan_snow.mp4", add("03_sutinglan"), 2.8, W, H, letterbox=False, overlay_png=ov_sub1)
    prep_video_segment(RAW_VID / "clip_04_guijue_timestop.mp4", add("04_guijue"), 2.8, W, H, letterbox=False)
    prep_video_segment(RAW_VID / "clip_05_527_rift.mp4", add("05_rift"), 3.2, W, H, start=1.5, letterbox=False, overlay_png=ov_sub2)
    # 15.8-26.2s: High-energy climax cuts
    prep_video_segment(RAW_VID / "clip_06_train_awaken.mp4", add("06_train"), 3.6, W, H, letterbox=False, overlay_png=ov_sub2)
    prep_video_segment(RAW_VID / "clip_08_songzhixia_hold.mp4", add("07_hold"), 2.6, W, H, letterbox=False, overlay_png=ov_sub3)
    prep_video_segment(RAW_VID / "clip_09_wangchuan_aurora.mp4", add("08_aurora"), 4.2, W, H, letterbox=False, overlay_png=ov_sub3)
    # 26.2-30.0s: Vertical CTA End Slate
    prep_card_clip(c_end, add("09_end_v"), 3.8, fade=0.35)

    raw_concat = d / "video_only.mp4"
    concat_segments(segs, raw_concat)
    total_dur = 3.8 + 3.2 + 2.8 + 2.8 + 3.2 + 3.6 + 2.6 + 4.2 + 3.8  # 30.0s

    final_out = OUT / "02_Douyin_TikTok_Xiaohongshu_Shorts_9x16_30s.mp4"
    mix_audio_and_mux(
        raw_concat, final_out, total_dur=total_dur,
        bgm_start=42.0, bgm_end_fade=1.6,
        vo_events=[
            (RAW_AUD / "vo_02_hook_rules.mp3", 0.3, 1.40),
            (RAW_AUD / "vo_03_chenyu_awaken.mp3", 12.2, 1.40),
            (RAW_AUD / "vo_05_bingan_whisper.mp3", 26.5, 1.40),
        ],
        boom_times=[0.0, 3.8, 12.6, 15.8, 22.0, 26.2],
    )


def build_taptap_weibo_suspense():
    """3. TapTap / 微博 规则怪谈悬疑版 (16:9 1080p · 35秒)"""
    print("\n================ MASTER 3: TapTap / Weibo Suspense Rules Cut (16:9 35s) ================")
    W, H = 1920, 1080
    d = WORK / "m3_taptap_weibo"
    d.mkdir(parents=True, exist_ok=True)

    c_q = d / "c_q.png"
    make_title_card_png(c_q, W, H, "《5.27 住户自查文件》", "得分 ≥ 46 分 · 请立刻关闭屋内所有光源", accent=(210, 48, 56), main_size=64)
    c_end = d / "c_end_tap.png"
    make_title_card_png(c_end, W, H, "方蓝：刺桐雨与冰城初雪", "TapTap 独家预约开启  ·  中式民俗 × 规则怪谈文字冒险", accent=(210, 48, 56), main_size=74, sub_size=28)

    s_a = d / "sa.png"
    make_subtitle_overlay_png(s_a, W, H, "「规则第一条：你身边没有任何同行者。」", "RULE #1: THERE IS NO ONE ELSE BESIDE YOU")
    s_b = d / "sb.png"
    make_subtitle_overlay_png(s_b, W, H, "「不要念出第一块灯箱的名字——不要抬头看天花板。」", "DO NOT READ BOX #1. DO NOT LOOK UP.")
    s_c = d / "sc.png"
    make_subtitle_overlay_png(s_c, W, H, "「他们用规则筑起牢笼，而我们——把海请进地底。」", "THEY BUILT A CAGE OF RULES. WE SUMMONED THE SEA.")

    segs = []
    def add(name):
        p = d / f"{name}.mp4"
        segs.append(p)
        return p

    prep_video_segment(RAW_VID / "clip_01_jiaobei.mp4", add("01_jiaobei"), 3.6, W, H, fade_in=0.3)
    prep_still_kenburns(ROOT / "pic/scenes/act2_expand/A2_E12_insert_file_fl2025_id.png", add("02_file"), 3.0, W, H, zoom_end=1.10, overlay_png=s_a)
    prep_still_kenburns(ROOT / "pic/scenes/prologue_expand/P02_E13_insert_dry_snow_boots.png", add("03_boots"), 3.0, W, H, zoom_end=1.12, overlay_png=s_a)
    prep_card_clip(c_q, add("04_card_q"), 2.0)
    prep_video_segment(RAW_VID / "clip_04_guijue_timestop.mp4", add("05_guijue"), 3.6, W, H)
    prep_video_segment(RAW_VID / "clip_05_527_rift.mp4", add("06_rift"), 4.2, W, H)
    prep_still_kenburns(ROOT / "pic/scenes/act3_4_expand/A4_E11_insert_watermelon_deep_space.png", add("07_watermelon"), 3.4, W, H, zoom_end=1.12, flash_in=True, overlay_png=s_b)
    prep_video_segment(RAW_VID / "clip_06_train_awaken.mp4", add("08_train"), 4.0, W, H, overlay_png=s_c)
    prep_video_segment(RAW_VID / "clip_07_mackerel_galaxy.mp4", add("09_mackerel"), 4.2, W, H, overlay_png=s_c)
    prep_card_clip(c_end, add("10_end"), 4.0, fade=0.4)

    raw_concat = d / "video_only.mp4"
    concat_segments(segs, raw_concat)
    total_dur = 3.6+3.0+3.0+2.0+3.6+4.2+3.4+4.0+4.2+4.0  # 35.0s

    final_out = OUT / "03_TapTap_Weibo_Suspense_Rules_16x9_35s.mp4"
    mix_audio_and_mux(
        raw_concat, final_out, total_dur=total_dur,
        bgm_start=20.0, bgm_end_fade=2.0,
        vo_events=[
            (RAW_AUD / "vo_02_hook_rules.mp3", 2.0, 1.40),
            (RAW_AUD / "vo_04_climax_167.mp3", 19.5, 1.40),
        ],
        boom_times=[0.0, 9.6, 15.2, 19.4, 26.8, 31.0],
    )


def build_x_steam_store_loop():
    """4. X (Twitter) / Steam 商店页静音循环高冲击版 (16:9 1080p · 20秒)"""
    print("\n================ MASTER 4: X / Steam Store Autoplay Visual Loop (16:9 20s) ================")
    W, H = 1920, 1080
    d = WORK / "m4_x_steam_loop"
    d.mkdir(parents=True, exist_ok=True)

    c_end = d / "c_end_x.png"
    make_title_card_png(c_end, W, H, "方蓝 · FANGLAN", "RAIN OF QUANZHOU, FIRST SNOW OF HARBIN   |   WISHLIST ON STEAM", accent=(235, 185, 92), main_size=80, sub_size=26)

    s_1 = d / "sx1.png"
    make_subtitle_overlay_png(s_1, W, H, "泉州刺桐雨  ×  哈尔滨暴雪", "MINNAN FOLKLORE  ×  SCI-FI HORROR VISUAL NOVEL")
    s_2 = d / "sx2.png"
    make_subtitle_overlay_png(s_2, W, H, "16.7 km/s · 突破太阳系逃逸速度", "ESCAPE VELOCITY: 16.7 KM/S")

    segs = []
    def add(name):
        p = d / f"{name}.mp4"
        segs.append(p)
        return p

    # Instant visual spectacle in first 2 seconds for muted autoplay feeds!
    prep_video_segment(RAW_VID / "clip_06_train_awaken.mp4", add("01_train"), 3.6, W, H, overlay_png=s_1)
    prep_video_segment(RAW_VID / "clip_02_harbin_gufei.mp4", add("02_gufei"), 3.2, W, H, start=1.5, overlay_png=s_1)
    prep_video_segment(RAW_VID / "clip_07_mackerel_galaxy.mp4", add("03_mackerel"), 3.4, W, H)
    prep_video_segment(RAW_VID / "clip_08_songzhixia_hold.mp4", add("04_hold"), 2.4, W, H, overlay_png=s_2)
    prep_video_segment(RAW_VID / "clip_09_wangchuan_aurora.mp4", add("05_aurora"), 4.2, W, H, overlay_png=s_2)
    prep_card_clip(c_end, add("06_end"), 3.2, fade=0.35)

    raw_concat = d / "video_only.mp4"
    concat_segments(segs, raw_concat)
    total_dur = 3.6 + 3.2 + 3.4 + 2.4 + 4.2 + 3.2  # 20.0s

    final_out = OUT / "04_X_SteamStore_Autoplay_Loop_16x9_20s.mp4"
    mix_audio_and_mux(
        raw_concat, final_out, total_dur=total_dur,
        bgm_start=58.0, bgm_end_fade=1.8,
        vo_events=[],
        boom_times=[0.0, 6.8, 12.6, 16.8],
    )


def main():
    build_steam_bilibili_master()
    build_douyin_tiktok_vertical()
    build_taptap_weibo_suspense()
    build_x_steam_store_loop()
    print("\nALL 4 PLATFORM TRAILERS MASTERED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
