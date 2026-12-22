# 方蓝：刺桐雨与冰城初雪 — 即梦 CLI + TMDB 电影构图生图 Pipeline

## 目录结构

- `.env`：TMDB Token/Key 与即梦画布配置（已 `.gitignore`）
- `manifest.json`：全剧 74 个细分 `[BG:]` 场景与 7 张核心人物立绘配置
- `shotlist_act1.json`：`P_03 + 第一幕` 导演级多视角分镜表（26 镜：全景 / 人物 POV / 道具特写 / 人物入画 CG）
- `fetch_tmdb_refs.py`：使用 TMDB v4 Bearer Token 按场景/分镜表批量抓取 1080p 真电影构图参考图至 `pic/ref/tmdb/`
- `generate_jimeng.py`：调用即梦画布 CLI (`dreamina-canvas.exe`, `Seedream 5.5 / 2K`) 上传参考图（带缓存）、垫图生图、原生透明底立绘生成、自动重试下载与断点续传
- `job_state.json`：持久化画布 ID、上传资源缓存、节点与提交记录（不保存任何 Token）

## 常用命令

```powershell
# 1. 拉取某幕分镜表的 TMDB 电影构图参考（0 积分）
python pipeline\fetch_tmdb_refs.py --shotlist pipeline\shotlist_act1.json --per-scene 3

# 2. 生成单张场景分镜（可换 --ref-index 0/1/2 切换不同电影垫图）
python pipeline\generate_jimeng.py --type scene --shotlist pipeline\shotlist_act1.json --id P03_01_wide_site

# 3. 批量生成整幕分镜（自动跳过已生成图片）
python pipeline\generate_jimeng.py --type scene --shotlist pipeline\shotlist_act1.json --all

# 4. 重新生成单张人物立绘（覆盖原图加 --force）
python pipeline\generate_jimeng.py --type portrait --id 严承洲_0 --force
```
