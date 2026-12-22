# 方蓝：刺桐雨与冰城初雪 (Fanglan: Citong Rain & Harbin Snow)

一部融合闽南乡愁、哈尔滨暴雪群像与规则怪谈悬疑的交互式视觉小说，以及配套的分支剧情编辑器与电影分镜制作管线。

- **体量**：112 个剧情节点 / 1,761 句台词 / 176 张电影级分镜与 CG / 17 套人物立绘与头像 / 4 条独立结局（END A / B / C / D）
- **特色机制**：闽南锚点与诡谲污染度动态数值、高污染 UI 认知异变特效、混合程序化声景与电影音效、6 槽位存档与结局图鉴

## 快速游玩

直接运行独立游戏目录 `game/`：

- **Windows 一键启动**：双击 `game/Start_Game.bat`（自动启动本地 HTTP 服务并在浏览器打开游戏）。
- **命令行启动**：
  ```bash
  cd game
  python -m http.server 8765 --bind 127.0.0.1
  ```
  浏览器打开 `http://127.0.0.1:8765/` 即可开始游玩。

## 目录结构

- `game/`：独立可玩版视觉小说（HTML/CSS/JS + 全部优化后 WebP 素材与音频）
- `editor/`：基于 React + TypeScript + Vite 的分支剧情与场景编辑器（`npm install && npm run dev`）
- `fl1/doc/`：完整世界观设定、人物档案、节点总表 (`00_Node_Map.md`) 与全剧本源码
- `pipeline/`：电影分镜表 (`shotlist_*.json`) 与自动化资产生成脚本
- `trailer_studio/`：Remotion 预告片与角色 PV 工程源码
