import argparse
import json
import subprocess
import sys
import time
import uuid
from pathlib import Path

CLI = r"C:\Users\su\bin\dreamina-canvas.exe"
PROJECT_ID = "320b623a-91df-43ae-b15d-7fe5eb52be4f"
ROOT = Path(r"A:\10_Projects\tj_game")
STATE_PATH = ROOT / "pipeline" / "job_state.json"
RAW_AUDIO = ROOT / "trailers" / "raw" / "audio"
RAW_VIDEO = ROOT / "trailers" / "raw" / "video"


def load_state() -> dict:
    if STATE_PATH.exists():
        return json.loads(STATE_PATH.read_text(encoding="utf-8"))
    return {"uploads": {}, "items": {}}


def save_state(state: dict) -> None:
    STATE_PATH.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def run_cli(args: list[str]) -> tuple[int, dict]:
    p = subprocess.run([CLI] + args, capture_output=True, text=True, encoding="utf-8", errors="replace")
    txt = (p.stdout or "").strip() or (p.stderr or "").strip()
    try:
        return p.returncode, json.loads(txt)
    except Exception:
        return p.returncode, {"ok": False, "raw_stdout": p.stdout, "raw_stderr": p.stderr}


def extract_resource_id(wresp: dict) -> str | None:
    wdata = wresp.get("data") or {}
    for key in ("selectedResourceId", "resourceId"):
        if isinstance(wdata.get(key), str):
            return wdata[key]
    def walk(obj):
        if isinstance(obj, dict):
            if isinstance(obj.get("resourceId"), str):
                return obj["resourceId"]
            for v in obj.values():
                r = walk(v)
                if r:
                    return r
        elif isinstance(obj, list):
            for v in obj:
                r = walk(v)
                if r:
                    return r
        return None
    return walk(wdata)


def ensure_uploaded(img_path: Path, state: dict) -> str:
    key = str(img_path.resolve())
    if key in state.get("uploads", {}):
        rid = state["uploads"][key]
        print(f"  [CACHE] {img_path.name} -> {rid}")
        return rid
    # Reuse canvas resourceId if this PNG was already generated on this canvas!
    item = (state.get("items") or {}).get(f"scene:{img_path.stem}") or {}
    if item.get("selectedResourceId") and item.get("status") == "completed":
        rid = item["selectedResourceId"]
        print(f"  [CANVAS REUSE] {img_path.name} -> {rid}")
        return rid
    rid = str(uuid.uuid4())
    for attempt in range(1, 4):
        print(f"  [UPLOAD {attempt}/3] {img_path.name} ...")
        code, resp = run_cli([
            "resource", "upload", "--file", str(img_path),
            "--project-id", PROJECT_ID,
            "--resource-id", rid,
            "--non-interactive", "--format", "json",
        ])
        if code == 0 and resp.get("ok"):
            got = ((resp.get("data") or {}).get("resource") or {}).get("resourceId") or rid
            state.setdefault("uploads", {})[key] = got
            save_state(state)
            print(f"  [OK] Uploaded -> {got}")
            return got
        print(f"  [WARN] Upload attempt {attempt} failed: {json.dumps(resp, ensure_ascii=False)[:220]}")
        time.sleep(2 * attempt)
    raise RuntimeError(f"Failed to upload {img_path}")


def download_res(res_id: str, out_path: Path) -> bool:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if out_path.exists():
        out_path.unlink()
    for attempt in range(1, 5):
        print(f"  [DOWNLOAD {attempt}/4] {res_id} -> {out_path.name}")
        code, resp = run_cli([
            "resource", "download", res_id,
            "--project-id", PROJECT_ID,
            "--output", str(out_path),
            "--non-interactive", "--format", "json",
        ])
        if code == 0 and resp.get("ok") and out_path.exists() and out_path.stat().st_size > 0:
            print(f"  [DONE] {out_path} ({out_path.stat().st_size:,} bytes)")
            return True
        print(f"  [WARN] Download {attempt} failed: {json.dumps(resp, ensure_ascii=False)[:220]}")
        time.sleep(3 * attempt)
    return False


def submit_and_wait(item_key: str, create_args: list[str], out_path: Path, state: dict, credit_ceiling: int = 120) -> bool:
    if out_path.exists() and out_path.stat().st_size > 0:
        print(f"[SKIP] Already exists: {out_path.name}")
        return True

    it = state.setdefault("items", {}).get(item_key) or {}
    # Free download if already generated
    if it.get("selectedResourceId"):
        if download_res(it["selectedResourceId"], out_path):
            it["status"] = "completed"
            state["items"][item_key] = it
            save_state(state)
            return True

    args = create_args + ["--credit-ceiling", str(credit_ceiling), "--run", "--non-interactive", "--format", "json"]
    print(f"\n=== {item_key} ===")
    code, resp = run_cli(args)
    if code == 10:
        cc = resp.get("creditConfirmation") or {}
        need = cc.get("minimumCreditCeiling")
        pd_items = (resp.get("partialData") or {}).get("items") or [{}]
        first = pd_items[0]
        print(f"  [CREDIT CEILING HIT] need={need} (ceiling={credit_ceiling}), nodeId={first.get('nodeId')}")
        state["items"][item_key] = {
            "status": "awaiting_credit_approval",
            "nodeId": first.get("nodeId"),
            "submitId": first.get("submitId"),
            "minimumCreditCeiling": need,
            "outputPath": str(out_path),
        }
        save_state(state)
        return False

    if code != 0 or not resp.get("ok"):
        print(f"  [ERR] Submit failed (exit {code}): {json.dumps(resp, ensure_ascii=False)[:350]}")
        return False

    data = resp.get("data") or {}
    sub = data.get("submission") or {}
    node_id = (data.get("node") or {}).get("nodeId")
    submit_id = sub.get("submitId") or (sub.get("identity") or {}).get("value")
    if not submit_id and data.get("items"):
        submit_id = data["items"][0].get("submitId")
    if not submit_id:
        print(f"  [ERR] Missing submitId: {json.dumps(resp, ensure_ascii=False)[:350]}")
        return False

    state["items"][item_key] = {
        "status": "submitted",
        "nodeId": node_id,
        "submitId": submit_id,
        "outputPath": str(out_path),
    }
    save_state(state)
    print(f"  [SUBMITTED] submitId={submit_id}. Waiting...")

    wcode, wresp = run_cli([
        "operation", "wait", submit_id,
        "--project-id", PROJECT_ID,
        "--timeout", "10m",
        "--non-interactive", "--format", "json",
    ])
    if wcode != 0 or not wresp.get("ok"):
        print(f"  [ERR] Wait failed: {json.dumps(wresp, ensure_ascii=False)[:350]}")
        return False

    res_id = extract_resource_id(wresp)
    if not res_id:
        print(f"  [ERR] No resourceId: {json.dumps(wresp, ensure_ascii=False)[:350]}")
        return False

    state["items"][item_key].update({"status": "generated_pending_download", "selectedResourceId": res_id})
    save_state(state)
    if download_res(res_id, out_path):
        state["items"][item_key]["status"] = "completed"
        save_state(state)
        return True
    return False


AUDIO_JOBS = [
    {
        "id": "bgm_epic_90s",
        "mode": "music",
        "model": "seed_music_1.0",
        "duration": 90,
        "ceiling": 80,
        "ext": "mp3",
        "title": "宣传片原创四幕电影配乐-90秒",
        "prompt": "Epic cinematic movie trailer score, instrumental, no vocals, 90 seconds, four-act progression: 0-20s sparse haunting solo piano with distant ocean breeze and delicate traditional Chinese bamboo flute melody in minor key, mysterious and melancholic; 20-40s deep sub-bass boom, eerie ticking clock percussion, icy crystalline synth pulses building suspense and dread; 40-65s massive Hans Zimmer style brass braaams, frantic cello ostinato, pounding taiko war drums rising to an explosive high-energy climax; 65-90s soaring transcendent full symphony orchestra, emotional solo violin theme with ethereal choir swell, ending on a quiet warm lingering piano chord. Ultra high fidelity film soundtrack mastering.",
    },
    {
        "id": "vo_01_keeper",
        "mode": "tts",
        "model": "minimax_speech_2.8_hd",
        "voice_id": "7595864320450236969",
        "ceiling": 30,
        "ext": "mp3",
        "title": "宣传片旁白01-老庙公古训",
        "prompt": "少年郎，北方没有海，只有冰。真撞见从天上掉进水里的大鱼，别拿刀捅它。要问它从哪座海口漂来，再拿大船，送它走。",
    },
    {
        "id": "vo_02_hook_rules",
        "mode": "tts",
        "model": "minimax_speech_2.8_hd",
        "voice_id": "7595864320450236969",
        "ceiling": 30,
        "ext": "mp3",
        "title": "宣传片旁白02-规则悬念钩子",
        "prompt": "规则第一条，你身边没有任何同行者。可为什么，她的雪地靴周围，连一滴雪都没有融化？",
    },
    {
        "id": "vo_03_chenyu_awaken",
        "mode": "tts",
        "model": "minimax_speech_2.8_hd",
        "voice_id": "7595864590013960747",
        "ceiling": 30,
        "ext": "mp3",
        "title": "宣传片旁白03-陈屿觉醒宣言",
        "prompt": "世界想用高墙和规则，把一切异类锁死在零下三十度的地底。哪怕下面就是地狱，这一次，也是我自己选的路！",
    },
    {
        "id": "vo_04_climax_167",
        "mode": "tts",
        "model": "minimax_speech_2.8_hd",
        "voice_id": "7595863434084749830",
        "ceiling": 30,
        "ext": "mp3",
        "title": "宣传片旁白04-送王船终极高潮",
        "prompt": "突破第一宇宙速度，七点九千米每秒。今晚，在哈尔滨地底一千米，起一场泉州古港，送王船！",
    },
    {
        "id": "vo_05_bingan_whisper",
        "mode": "tts",
        "model": "minimax_speech_2.8_hd",
        "voice_id": "7595864392411910710",
        "ceiling": 30,
        "ext": "mp3",
        "title": "宣传片旁白05-尾声轻声平安",
        "prompt": "平安。走吧，去泉州。",
    },
]

VIDEO_JOBS = [
    {
        "id": "clip_01_jiaobei",
        "title": "PV运镜01-立筊慢镜与青烟卡帧",
        "duration": 5,
        "refs": [r"A:\10_Projects\tj_game\pic\scenes\prologue_expand\P01_E05_insert_standing_jiaobei_1.png"],
        "prompt": "电影35mm超慢镜头贴地缓慢推进：古庙青石砖缝中违背重力直立的红漆木月牙筊杯纹丝不动，背景红漆神龛长明灯火微微摇曳，香炉升起的细长青烟在微风中缓慢凝固拉直，压迫悬疑氛围极强，流畅映画感运镜。",
    },
    {
        "id": "clip_02_harbin_gufei",
        "title": "PV运镜02-暴雪吉普漂移切红衣顾绯登场",
        "duration": 5,
        "refs": [
            r"A:\10_Projects\tj_game\pic\scenes\prologue_expand\P02_E02_wide_jeep_drift_snow.png",
            r"A:\10_Projects\tj_game\pic\scenes\prologue_expand\P02_E03_cg_gufei_red_flare.png",
        ],
        "prompt": "好莱坞动作电影级高速无缝转场运镜：哈尔滨暴雪深夜，墨绿色老吉普车甩尾急刹卷起漫天雪浪，镜头顺着飞扬雪雾丝滑横摇仰拍，车门推开，身穿正红色羊绒大衣的红发少女顾绯大步跨下吉普车，大衣衣摆在暴雪与哈尔滨站霓虹灯光中猎猎翻飞，极具视觉炸裂感。",
    },
    {
        "id": "clip_03_sutinglan_snow",
        "title": "PV运镜03-雪夜苏听澜举起繁体笔记本",
        "duration": 5,
        "refs": [r"A:\10_Projects\tj_game\pic\scenes\prologue_expand\P02_E11_cg_sutinglan_notebook.png"],
        "prompt": "岩井俊二式清冷电影慢镜缓推：哈尔滨雪夜老榆树下，细腻雪花缓缓飘落掠过前景，苍白长黑发少女双手稳稳举着写有工整繁体字的硬壳笔记本，乌黑发丝随寒风轻拂，清澈安静的双眸微微眨动凝视镜头，浅景深虚化唯美神秘。",
    },
    {
        "id": "clip_04_guijue_timestop",
        "title": "PV运镜04-黑白时间静止诡谲擦泪环绕运镜",
        "duration": 5,
        "refs": [r"A:\10_Projects\tj_game\pic\scenes\act1_expand\A1_E12_cg_guijue_wipe_tear.png"],
        "prompt": "顶级剧场版动画子弹时间360度缓慢环绕运镜：高对比黑白静止空间里，无数晶莹水珠和微尘绝对凝固悬停在半空，唯独镜头缓缓平移推进，穿碎花旧小褂的苍白男孩微笑着将苍白指尖轻触惊愕少年眼角的悬停泪珠，少年手腕鲜红妈祖红绳泛着微光。",
    },
    {
        "id": "clip_05_527_rift",
        "title": "PV运镜05-问卷265.4异变直坠地板裂隙深渊",
        "duration": 5,
        "refs": [
            r"A:\10_Projects\tj_game\pic\scenes\act3_4_expand\A3_E11_insert_control_265.png",
            r"A:\10_Projects\tj_game\pic\scenes\act3_4_expand\A3_E08_cg_chenyu_reach_rift_sutinglan.png",
        ],
        "prompt": "惊悚大片高能视觉转场：台灯下暗红菱形问卷纸面突然剧烈震颤扭曲，镜头猛然俯冲拉远切入崩裂的木地板深渊裂隙，幽蓝水光与暗红雾气疯狂翻涌，黑发少年扑在裂隙边缘拼命伸手往下抓，身后红发少女死拉他腰间，下方米白毛衣少女惊恐坠落深渊。",
    },
    {
        "id": "clip_06_train_awaken",
        "title": "PV运镜06-双时空绿皮火车拍飞降噪耳机觉醒",
        "duration": 5,
        "refs": [r"A:\10_Projects\tj_game\pic\scenes\act3_4_expand\A4_E01_cg_train_slap_headphones.png"],
        "prompt": "全剧最高燃剧场版动画高速运镜：老式绿皮火车疾驰，左侧车窗外哈尔滨暴雪疯狂倒退，右侧车窗外泉州盛夏红砖夕阳金光飞掠，深灰羽绒服少年猛然挥手将黑色降噪耳机一把拍飞在耀眼金色光爆中，耳机在慢镜头里旋转飞出，发丝与红绳狂舞，情绪彻底爆发。",
    },
    {
        "id": "clip_07_mackerel_galaxy",
        "title": "PV运镜07-黑曜石水池百条银色鲭鱼跃空指向极地馆",
        "duration": 5,
        "refs": [r"A:\10_Projects\tj_game\pic\scenes\act3_4_expand\A4_E10_cg_mackerel_leap_polar_gate.png"],
        "prompt": "史诗奇幻科幻电影广角升格航拍运镜：漆黑如镜的地下剧场巨型水池轰然破水，成百上千条散发璀璨银蓝流光的银色鲭鱼如星河般优雅跃出水面，在半空划出壮丽发光弧线齐刷刷飞向远方亮起惨白灯牌极地馆的拱门，黑发少年孤勇伫立池畔，光影震撼。",
    },
    {
        "id": "clip_08_songzhixia_hold",
        "title": "PV运镜08-宋知夏暗金烈焰瞳孔硬撑巨石顶板",
        "duration": 5,
        "refs": [r"A:\10_Projects\tj_game\pic\scenes\act5_endings_expand\END_B_E02_cg_songzhixia_hold_ceiling.png"],
        "prompt": "好莱坞灾难大片低机位震动推镜：崩塌剧场烟尘与碎石如暴雨倾泻，穿浅黄羽绒服双麻花辫少女双眸燃起耀眼暗金色烈焰，漫天暗红菱形光屑环绕飞舞，她双臂死死顶住头顶颤动的巨型混凝土顶板，发丝狂舞间对镜头露出悲壮而温柔的浅笑。",
    },
    {
        "id": "clip_09_wangchuan_aurora",
        "title": "PV运镜09-银金极光百米王船冲破哈尔滨苍穹",
        "duration": 5,
        "refs": [
            r"A:\10_Projects\tj_game\pic\scenes\END_D_04_cg_wangchuan_aurora.png",
            r"A:\10_Projects\tj_game\pic\scenes\act5_endings_expand\END_D_E04_wide_harbin_aurora_sky.png",
        ],
        "prompt": "全作最高规格史诗电影仰拍冲天长镜头：银色鲭鱼化作沸腾的银金极光巨浪，托举着挂满暖红灯笼与星光巨帆的百米古式闽南王船垂直破空而出，镜头一路仰拍追随王船化作璀璨金色星光尾迹劈开哈尔滨俄式教堂雪夜苍穹，满城银金双色极光盛大绽放直冲银河深空。",
    },
    {
        "id": "clip_10_quanzhou_epilogue",
        "title": "PV运镜10-泉州崇武海岸刺桐花太阳雨尾声摇镜",
        "duration": 5,
        "refs": [r"A:\10_Projects\tj_game\pic\scenes\END_D_05_cg_chongwu_sunrain.png"],
        "prompt": "新海诚式极度治愈电影缓慢升格摇镜：福建泉州崇武海边盛夏黄昏，细密发亮的太阳雨丝轻飘，绯红刺桐花枝微曳，金色浪花温柔轻拍沙滩，牵手望向无垠蔚蓝大海的少年与红丝带少女背影沐浴在璀璨晚霞暖光里，镜头缓缓向上摇向浩瀚温柔的黄昏星海。",
    },
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--phase", choices=["audio", "video", "all"], required=True)
    ap.add_argument("--id", help="Run a single job id")
    ap.add_argument("--resolution", default="720p")
    ap.add_argument("--video-ceiling", type=int, default=90)
    args = ap.parse_args()

    state = load_state()

    if args.phase in ("audio", "all"):
        ok_cnt = 0
        failed = []
        for j in AUDIO_JOBS:
            if args.id and j["id"] != args.id:
                continue
            out = RAW_AUDIO / f"{j['id']}.{j['ext']}"
            cmd = [
                "node", "create", "audio",
                "--project-id", PROJECT_ID,
                "--mode", j["mode"],
                "--model", j["model"],
                "--prompt", j["prompt"],
                "--title", j["title"],
            ]
            if j["mode"] == "music":
                cmd += ["--duration", str(j["duration"])]
            else:
                cmd += ["--voice-id", j["voice_id"]]
            if submit_and_wait(f"trailer_audio:{j['id']}", cmd, out, state, credit_ceiling=j["ceiling"]):
                ok_cnt += 1
            else:
                failed.append(j["id"])
        print(f"\n=== AUDIO SUMMARY: {ok_cnt} ok, failed={failed} ===")

    if args.phase in ("video", "all"):
        ok_cnt = 0
        failed = []
        for j in VIDEO_JOBS:
            if args.id and j["id"] != args.id:
                continue
            out = RAW_VIDEO / f"{j['id']}.mp4"
            rids = [ensure_uploaded(Path(p), state) for p in j["refs"]]
            cmd = [
                "node", "create", "video",
                "--project-id", PROJECT_ID,
                "--mode", "first_last_frame",
                "--model", "seedance_2.5",
                "--ratio", "16:9",
                "--resolution", args.resolution,
                "--duration", str(j["duration"]),
                "--count", "1",
                "--prompt", j["prompt"],
                "--title", j["title"],
            ]
            for rid in rids:
                cmd += ["--ref", f"res:{rid}"]
            if submit_and_wait(f"trailer_video:{j['id']}", cmd, out, state, credit_ceiling=args.video_ceiling):
                ok_cnt += 1
            else:
                failed.append(j["id"])
        print(f"\n=== VIDEO SUMMARY: {ok_cnt} ok, failed={failed} ===")


if __name__ == "__main__":
    main()
