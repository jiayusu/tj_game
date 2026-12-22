"""Slice Seed Audio 1.5 omni-dubbing session into 5 cinema-mastered takes and remux lossless video with upgraded audio."""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(r"A:\10_Projects\tj_game")
RAW_AUD = ROOT / "trailers" / "raw" / "audio"
SFX_DIR = ROOT / "trailer_studio" / "public" / "sfx"
FINAL_V2 = ROOT / "trailers" / "final_v2_cinema"
WORK = ROOT / "trailers" / "work" / "audio_v2"
WORK.mkdir(parents=True, exist_ok=True)

SESSION_MP3 = RAW_AUD / "vo_v2_omni_session_raw.mp3"

# Exact verified slice timestamps from listening + silencedetect
SLICES = [
    ("vo_v2_01_keeper.mp3", 0.70, 12.60),
    ("vo_v2_02_hook_rules.mp3", 14.30, 23.85),
    ("vo_v2_03_chenyu_awaken.mp3", 25.10, 30.50),
    ("vo_v2_04_climax_167.mp3", 31.30, 40.15),
    ("vo_v2_05_bingan_whisper.mp3", 41.80, 46.68),
]


def run_ff(cmd: list[str], desc: str):
    print(f"[FFMPEG] {desc}")
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if p.returncode != 0:
        print(p.stderr[-1200:], file=sys.stderr)
        raise RuntimeError(f"ffmpeg failed: {desc}")


def probe_dur(path: Path) -> float:
    return float(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
            text=True,
        ).strip()
    )


def slice_and_master_vos():
    for name, start, end in SLICES:
        out = RAW_AUD / name
        # Subtle cinema studio warmth, gentle de-ess, very soft theater air reverb
        af = (
            "highpass=f=70,"
            "equalizer=f=165:t=q:w=1.2:g=2.2,"
            "equalizer=f=3200:t=q:w=1.4:g=1.4,"
            "equalizer=f=6800:t=q:w=2.0:g=-2.5,"
            "aecho=0.84:0.86:28|48:0.10|0.05,"
            "afade=t=in:st=0:d=0.05,"
            f"afade=t=out:st={max(0.1, end - start - 0.12):.2f}:d=0.12,"
            "loudnorm=I=-15:TP=-1.5:LRA=9"
        )
        run_ff(
            [
                "ffmpeg", "-y", "-ss", f"{start:.2f}", "-to", f"{end:.2f}",
                "-i", str(SESSION_MP3), "-af", af,
                "-c:a", "libmp3lame", "-b:a", "256k", str(out),
            ],
            f"slice+master {name} ({end-start:.2f}s)",
        )


def remux_with_cinema_mix(
    video_mp4: Path,
    out_mp4: Path,
    bgm_start: float,
    vo_cues: list[tuple[Path, float, float]],  # (path, start_sec, vol)
    sfx_cues: list[tuple[Path, float, float]], # (path, start_sec, vol)
    silence_start: float | None = None,
    fade_out_start: float | None = None,
):
    total_dur = probe_dur(video_mp4)
    tmp_out = WORK / f"tmp_{out_mp4.name}"

    cmd = ["ffmpeg", "-y", "-i", str(video_mp4), "-ss", f"{bgm_start:.2f}", "-i", str(RAW_AUD / "bgm_epic_90s.mp3")]
    idx = 2
    vo_inputs = []
    for p, st, vol in vo_cues:
        cmd += ["-i", str(p)]
        vo_inputs.append((idx, st, probe_dur(p), vol))
        idx += 1
    sfx_inputs = []
    for p, st, vol in sfx_cues:
        cmd += ["-i", str(p)]
        sfx_inputs.append((idx, st, vol))
        idx += 1

    # Build smooth BGM ducking expression under VO cues
    vol_terms = ["0.72"]
    for _, st, dur, _ in vo_inputs:
        vol_terms.append(f"if(between(t,{st-0.25:.2f},{st+dur+0.35:.2f}),0.48,1.0)")
    vol_expr = "*".join(vol_terms)

    bgm_filters = [
        f"atrim=0:{total_dur:.2f}",
        "asetpts=PTS-STARTPTS",
        f"volume='{vol_expr}':eval=frame",
        "afade=t=in:st=0:d=0.8",
    ]
    if silence_start is not None:
        bgm_filters.append(f"afade=t=out:st={silence_start:.2f}:d=0.35")
        bgm_filters.append(f"volume='if(gt(t,{silence_start+0.35:.2f}),0,1)':eval=frame")
    elif fade_out_start is not None:
        bgm_filters.append(f"afade=t=out:st={fade_out_start:.2f}:d={max(0.5, total_dur - fade_out_start):.2f}")

    filters = [f"[1:a]{','.join(bgm_filters)}[bgm]"]
    mix_labels = ["[bgm]"]

    for i_idx, st, _, vol in vo_inputs:
        ms = int(st * 1000)
        filters.append(f"[{i_idx}:a]adelay={ms}|{ms},volume={vol:.2f}[vo{i_idx}]")
        mix_labels.append(f"[vo{i_idx}]")

    for i_idx, st, vol in sfx_inputs:
        ms = int(st * 1000)
        filters.append(f"[{i_idx}:a]adelay={ms}|{ms},volume={vol:.2f}[sfx{i_idx}]")
        mix_labels.append(f"[sfx{i_idx}]")

    filters.append(
        f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=longest:dropout_transition=0:normalize=0,"
        f"loudnorm=I=-14:TP=-1.0:LRA=9,atrim=0:{total_dur:.2f}[aout]"
    )

    cmd += [
        "-filter_complex", ";".join(filters),
        "-map", "0:v", "-map", "[aout]",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
        "-movflags", "+faststart",
        str(tmp_out),
    ]
    run_ff(cmd, f"remux -> {out_mp4.name}")
    shutil.move(str(tmp_out), str(out_mp4))


def main():
    slice_and_master_vos()

    v1 = RAW_AUD / "vo_v2_01_keeper.mp3"
    v2 = RAW_AUD / "vo_v2_02_hook_rules.mp3"
    v3 = RAW_AUD / "vo_v2_03_chenyu_awaken.mp3"
    v4 = RAW_AUD / "vo_v2_04_climax_167.mp3"
    v5 = RAW_AUD / "vo_v2_05_bingan_whisper.mp3"

    boom = SFX_DIR / "impact_boom.wav"
    whoosh = SFX_DIR / "cinematic_whoosh.wav"
    riser = SFX_DIR / "trailer_riser.wav"
    glitch = SFX_DIR / "glitch_hit.wav"

    # 1. Steam / Bilibili Official PV (with theatrical Seed Audio 1.5 acting)
    m1 = FINAL_V2 / "01_Steam_Bilibili_Cinema_PV_16x9_1080p.mp4"
    m1_sfx = [
        (boom, 0.0, 0.55), (boom, 10.2, 0.58), (glitch, 21.3, 0.68),
        (glitch, 23.2, 0.62), (whoosh, 26.6, 0.55), (riser, 36.2, 0.62),
        (boom, 38.2, 0.72), (boom, 45.0, 0.70), (boom, 57.2, 0.62),
    ]
    remux_with_cinema_mix(
        m1, m1, bgm_start=0.0,
        vo_cues=[(v1, 1.8, 1.30), (v2, 14.5, 1.30), (v3, 28.5, 1.35), (v4, 38.8, 1.40), (v5, 52.8, 1.45)],
        sfx_cues=m1_sfx, silence_start=52.3,
    )

    # 1B. Pure Score + SFX + Only Final Whisper (A24 / Shinkai style!)
    m1_pure = FINAL_V2 / "01B_Steam_Bilibili_Cinema_PV_PureScore_NoVO.mp4"
    remux_with_cinema_mix(
        m1, m1_pure, bgm_start=0.0,
        vo_cues=[(v5, 52.8, 1.40)],
        sfx_cues=m1_sfx, silence_start=52.3,
    )

    # 2. Douyin / TikTok / Xiaohongshu 9:16 30s
    m2 = FINAL_V2 / "02_Douyin_TikTok_Xiaohongshu_Cinema_9x16_30s.mp4"
    remux_with_cinema_mix(
        m2, m2, bgm_start=24.0,
        vo_cues=[(v2, 0.3, 1.32), (v4, 15.8, 1.38)],
        sfx_cues=[(boom, 0.0, 0.58), (glitch, 7.2, 0.68), (whoosh, 13.8, 0.58), (boom, 17.2, 0.72), (boom, 25.0, 0.62)],
        fade_out_start=27.8,
    )

    # 3. TapTap / Weibo Suspense 35s
    m3 = FINAL_V2 / "03_TapTap_Weibo_Cinema_Suspense_16x9_35s.mp4"
    remux_with_cinema_mix(
        m3, m3, bgm_start=16.0,
        vo_cues=[(v2, 7.5, 1.32), (v3, 19.5, 1.35)],
        sfx_cues=[(boom, 0.0, 0.55), (glitch, 11.6, 0.68), (glitch, 13.6, 0.62), (riser, 24.8, 0.62), (boom, 27.0, 0.72), (boom, 30.8, 0.62)],
        fade_out_start=32.5,
    )

    print("\nALL CINEMA AUDIO V2 REMUXED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
