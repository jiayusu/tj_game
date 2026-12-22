import { COLOR_PRESETS } from '../data/colorPresets';
import { resolveAssetUrl } from './ditherRenderer';
import { urlToDataUrl } from './assetStore';
import { StoryProject } from '../types/story';

/**
 * Collects only the assets actually referenced by nodes in the project and inlines
 * them as data URLs, so the exported single-file HTML works 100% offline. Asset
 * files live in media/ on disk, hence the async fetch step.
 */
async function collectAssetDataMap(project: StoryProject): Promise<Record<string, string>> {
  const ids = new Set<string>();
  const addId = (assetId: string | null | undefined) => {
    if (!assetId) return;
    ids.add(assetId);
  };

  for (const node of Object.values(project.nodes)) {
    if (node.sceneData.bgEnabled) addId(node.sceneData.bgAssetId);
    if (node.sceneData.avatarEnabled) addId(node.sceneData.avatarAssetId);
    for (const sp of node.sceneData.sprites) {
      addId(sp.assetId);
    }
    if (node.sceneData.beats) {
      for (const b of node.sceneData.beats) {
        if (b.bgAssetId) addId(b.bgAssetId);
        if (b.spriteAssetId) addId(b.spriteAssetId);
        if (b.avatarAssetId) addId(b.avatarAssetId);
        if (b.sprites) {
          for (const sp of b.sprites) addId(sp.assetId);
        }
      }
    }
  }

  const map: Record<string, string> = {};
  await Promise.all(
    Array.from(ids).map(async (assetId) => {
      const url = resolveAssetUrl(assetId, project);
      if (!url) return;
      const dataUrl = await urlToDataUrl(url);
      if (dataUrl) map[assetId] = dataUrl;
    })
  );
  return map;
}

function escapeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/<\//g, '<\\/');
}

export async function generatePlayableHtml(project: StoryProject): Promise<string> {
  const assetsMap = await collectAssetDataMap(project);
  const payload = {
    title: project.title,
    startNodeId: project.startNodeId,
    variables: project.variables,
    nodes: project.nodes,
    assets: assetsMap,
    presets: COLOR_PRESETS,
  };

  const safeTitle = project.title.replace(/[<>&"]/g, '');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Z.A.T.O. Interactive VN</title>
  <style>
    * { box-sizing: border-box; border-radius: 0; }
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #040404; color: #f0f0f0; font-family: 'Noto Serif SC', Georgia, serif; overflow: hidden; }
    .topbar { height: 42px; border-bottom: 1px solid #242424; background: #080808; display: flex; align-items: center; justify-content: space-between; padding: 0 14px; font-size: 12px; }
    .btn { background: #0f0f0f; border: 1px solid #303030; color: #e5e5e5; padding: 4px 10px; font-size: 12px; cursor: pointer; font-family: inherit; }
    .btn:hover { background: #1d1d1d; border-color: #dcdcdc; }
    .btn.active { background: #f0f0f0; color: #060606; border-color: #f0f0f0; }
    .stage-wrap { height: calc(100vh - 42px); display: flex; align-items: center; justify-content: center; padding: 14px; position: relative; }
    .stage-box { position: relative; width: 100%; max-width: calc((100vh - 76px) * 16 / 9); border: 1px solid #262626; background: #000; }
    canvas { width: 100%; height: auto; aspect-ratio: 16 / 9; display: block; }
    .choices { position: absolute; left: 0; right: 0; top: 0; bottom: 32%; background: rgba(0,0,0,0.2); display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 10px; padding: 0 12%; }
    .choice-btn { width: 100%; max-width: 560px; padding: 11px 18px; background: rgba(8,8,8,0.94); border: 1px solid #e5e5e5; color: #f4f4f4; font-size: 15px; text-align: left; display: flex; justify-content: space-between; cursor: pointer; font-family: inherit; }
    .choice-btn:hover:not(:disabled) { background: #f0f0f0; color: #060606; }
    .choice-btn:disabled { opacity: 0.48; cursor: not-allowed; border-color: #444; }
    .ending-bar { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); background: rgba(8,8,8,0.95); border: 1px solid #cf6a6a; padding: 12px 22px; display: flex; align-items: center; gap: 16px; }
    .modal { position: fixed; inset: 0; background: rgba(0,0,0,0.88); display: none; align-items: center; justify-content: center; padding: 20px; z-index: 50; }
    .modal.open { display: flex; }
    .modal-inner { width: min(680px, 100%); max-height: 82vh; overflow-y: auto; border: 1px solid #3c3c3c; background: #0a0a0a; padding: 18px; }
  </style>
</head>
<body>
  <div class="topbar">
    <div>
      <strong style="letter-spacing:1px">${safeTitle}</strong>
      <span id="node-tag" style="margin-left:10px;color:#888;font-family:monospace"></span>
      <span id="toast" style="margin-left:10px;color:#76b88e;font-family:monospace"></span>
    </div>
    <div style="display:flex;gap:6px;align-items:center">
      <button class="btn" id="btn-back">返回</button>
      <button class="btn" id="btn-log">日志</button>
      <button class="btn" id="btn-auto">自动</button>
      <button class="btn" id="btn-save">快存</button>
      <button class="btn" id="btn-load">快取</button>
      <button class="btn" id="btn-restart">重开</button>
      <button class="btn" id="btn-full">全屏</button>
    </div>
  </div>
  <div class="stage-wrap">
    <div class="stage-box" id="stage-box">
      <canvas id="stage" width="1280" height="720"></canvas>
      <div class="choices" id="choices" style="display:none"></div>
      <div class="ending-bar" id="ending-bar" style="display:none">
        <div>
          <div id="end-code" style="font-family:monospace;color:#cf6a6a;font-size:12px"></div>
          <div id="end-summary" style="font-size:13px;margin-top:2px"></div>
        </div>
        <button class="btn" id="btn-end-restart">重新开始</button>
      </div>
    </div>
  </div>
  <div class="modal" id="log-modal">
    <div class="modal-inner">
      <div style="display:flex;justify-content:space-between;border-bottom:1px solid #252525;padding-bottom:8px;margin-bottom:12px">
        <span>对话日志</span>
        <button class="btn" id="btn-close-log">关闭</button>
      </div>
      <div id="log-list" style="display:flex;flex-direction:column;gap:8px;font-size:13px"></div>
    </div>
  </div>

  <script id="story-data" type="application/json">${escapeJsonForScript(payload)}</script>
  <script>
    (function () {
      const DATA = JSON.parse(document.getElementById('story-data').textContent);
      const W = 1280, H = 720, FRAMED = { x: 148, y: 96, w: 984, h: 402 };
      const BAYER = [
        [-0.46875, 0.03125, -0.34375, 0.15625],
        [0.28125, -0.21875, 0.40625, -0.09375],
        [-0.28125, 0.21875, -0.40625, 0.09375],
        [0.46875, -0.03125, 0.34375, -0.15625],
      ];
      const canvas = document.getElementById('stage');
      const ctx = canvas.getContext('2d');
      const work = document.createElement('canvas');
      const imgCache = {};
      const lutCache = {};

      function loadImg(id) {
        if (!id || !DATA.assets[id]) return null;
        if (imgCache[id]) return imgCache[id].complete ? imgCache[id] : null;
        const img = new Image();
        img.onload = () => drawCurrent();
        img.src = DATA.assets[id];
        imgCache[id] = img;
        return img.complete ? img : null;
      }

      function getLut(id) {
        if (lutCache[id] !== undefined) return lutCache[id];
        const p = DATA.presets.find((x) => x.id === id);
        if (!p || !p.stops) { lutCache[id] = null; return null; }
        const lut = new Uint8Array(256 * 3), s = p.stops, seg = s.length - 1;
        for (let i = 0; i < 256; i++) {
          const t = (i / 255) * seg, idx = Math.min(seg - 1, Math.floor(t)), lt = t - idx;
          lut[i * 3] = Math.round(s[idx][0] + (s[idx + 1][0] - s[idx][0]) * lt);
          lut[i * 3 + 1] = Math.round(s[idx][1] + (s[idx + 1][1] - s[idx][1]) * lt);
          lut[i * 3 + 2] = Math.round(s[idx][2] + (s[idx + 1][2] - s[idx][2]) * lt);
        }
        lutCache[id] = lut;
        return lut;
      }

      function mulberry32(a) {
        return function () {
          a |= 0; a = (a + 0x6d2b79f5) | 0;
          let t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }
      function hashStr(s) {
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        return h >>> 0;
      }

      function initVars() {
        const m = {};
        DATA.variables.forEach((v) => { m[v.id] = v.initialValue; });
        return m;
      }
      function coerce(raw, type) {
        if (type === 'number') { const n = Number(raw); return isFinite(n) ? n : 0; }
        if (type === 'boolean') return ['true', '1', '是', 'yes'].includes(String(raw).trim().toLowerCase());
        return String(raw);
      }
      function evalCond(c, vars) {
        if (!c) return true;
        const d = DATA.variables.find((v) => v.id === c.variableId);
        if (!d) return true;
        const a = vars[d.id] !== undefined ? vars[d.id] : d.initialValue;
        const b = coerce(c.value, d.type);
        if (d.type === 'number') {
          const na = Number(a), nb = Number(b);
          return c.op === '==' ? na === nb : c.op === '!=' ? na !== nb : c.op === '>=' ? na >= nb : c.op === '<=' ? na <= nb : c.op === '>' ? na > nb : na < nb;
        }
        if (d.type === 'boolean') return c.op === '!=' ? Boolean(a) !== Boolean(b) : Boolean(a) === Boolean(b);
        return c.op === '==' ? String(a) === String(b) : String(a) !== String(b);
      }
      function applyEff(effs, vars) {
        if (!effs || !effs.length) return vars;
        const n = Object.assign({}, vars);
        effs.forEach((ef) => {
          const d = DATA.variables.find((v) => v.id === ef.variableId);
          if (!d) return;
          if (d.type === 'number') {
            const cur = Number(n[d.id] || 0), val = Number(ef.value || 0);
            n[d.id] = ef.op === '=' ? val : ef.op === '+=' ? cur + val : cur - val;
          } else if (d.type === 'boolean') n[d.id] = coerce(ef.value, 'boolean');
          else n[d.id] = ef.op === '+=' ? String(n[d.id] || '') + ef.value : ef.value;
        });
        return n;
      }
      function interp(text, vars) {
        if (!text || !text.includes('{{')) return text || '';
        return text.replace(/\\{\\{\\s*([^}]+)\\s*\\}\\}/g, (full, k) => {
          const d = DATA.variables.find((v) => v.name === k.trim() || v.label === k.trim() || v.id === k.trim());
          if (!d) return full;
          const val = vars[d.id];
          return typeof val === 'boolean' ? (val ? '是' : '否') : String(val);
        });
      }

      function drawTitle(data) {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
        const off = document.createElement('canvas'); off.width = W; off.height = 420;
        const oc = off.getContext('2d');
        const fs = Math.max(80, Math.min(270, data.fontSize));
        oc.font = '900 ' + fs + 'px Impact, Arial Black, sans-serif';
        oc.textBaseline = 'middle';
        const chars = Array.from(data.title || 'UNTITLED');
        const ws = chars.map((c) => oc.measureText(c).width);
        const tw = ws.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * data.letterSpacing;
        const scale = tw > W - 140 ? (W - 140) / tw : 1;
        const dw = tw * scale, lx = Math.round((W - dw) / 2), cy = off.height / 2;
        oc.save(); oc.translate(lx, cy); oc.scale(scale, 1); oc.fillStyle = '#f2f2f2';
        let cx = 0; chars.forEach((c, i) => { oc.fillText(c, cx, 0); cx += ws[i] + data.letterSpacing; });
        oc.restore();

        const rng = mulberry32(hashStr(data.title + ':' + data.inkWear + ':' + data.glitchSlice));
        if (data.inkWear > 0) {
          oc.globalCompositeOperation = 'destination-out';
          const cnt = Math.floor(350 + (data.inkWear / 100) * 2600);
          for (let i = 0; i < cnt; i++) {
            oc.fillStyle = 'rgba(0,0,0,' + (0.45 + rng() * 0.55) + ')';
            oc.fillRect(lx - 10 + rng() * (dw + 20), cy - fs * 0.52 + rng() * fs * 1.04, 2 + rng() * 10, 1.5 + rng() * 6);
          }
          oc.globalCompositeOperation = 'source-over';
        }
        if (data.episode) {
          ctx.font = '500 28px monospace'; ctx.fillStyle = '#d4d4d4'; ctx.textBaseline = 'bottom';
          ctx.fillText('[EPISODE ' + data.episode + ']', Math.max(80, lx), Math.round(H * 0.52 - fs * 0.48 - 32));
        }
        const dy = Math.round(H * 0.52 - cy);
        const gr = data.glitchSlice / 100;
        let y = 0;
        while (y < off.height) {
          const sh = Math.min(Math.max(2, Math.floor(2 + rng() * 11)), off.height - y);
          const dx = rng() < 0.16 + gr * 0.42 ? Math.round((rng() - 0.5) * 2 * (6 + gr * 34)) : 0;
          ctx.drawImage(off, 0, y, W, sh, dx, dy + y, W, sh);
          y += sh;
        }
      }

      function wrap(text, maxW) {
        const lines = [];
        text.split('\\n').forEach((p) => {
          let cur = '';
          for (const ch of p) {
            if (ctx.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch;
          }
          lines.push(cur);
        });
        return lines;
      }

      function drawScene(sc, rev, tSec) {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
        const framed = sc.bgMode === 'framed';
        const r = framed ? FRAMED : { x: 0, y: 0, w: W, h: H };
        if (sc.bgEnabled) {
          const img = loadImg(sc.bgAssetId);
          work.width = r.w; work.height = r.h;
          const wc = work.getContext('2d');
          wc.fillStyle = '#080808'; wc.fillRect(0, 0, r.w, r.h);
          if (img) {
            wc.save();
            if (sc.style.blur > 0) wc.filter = 'blur(' + sc.style.blur + 'px)';
            const z = Math.max(1, sc.style.cameraZoom / 100);
            const ia = img.naturalWidth / Math.max(1, img.naturalHeight), ba = r.w / r.h;
            const bw = ia > ba ? r.h * ia : r.w, bh = ia > ba ? r.h : r.w / ia;
            const dw = bw * z, dh = bh * z;
            wc.drawImage(img, -Math.max(0, dw - r.w) * (sc.style.cameraX / 100), -Math.max(0, dh - r.h) * (sc.style.cameraY / 100), dw, dh);
            wc.restore();
          }
          const id = wc.getImageData(0, 0, r.w, r.h), d = id.data;
          const lut = getLut(sc.style.colorPresetId);
          const exp = (sc.style.exposure - 27) * 2.4, cn = (sc.style.contrast - 50) * 2.55;
          const cf = (259 * (cn + 255)) / (255 * (259 - cn)), ls = sc.style.levels / 100;
          const steps = Math.max(3, Math.round(28 - ls * 23)), hs = (sc.style.halftone / 100) * 78, vs = sc.style.vignette / 100;
          const hw = r.w / 2, hh = r.h / 2, invR = 1 / Math.hypot(hw, hh);
          for (let y = 0; y < r.h; y++) {
            const br = BAYER[y & 3], dy = (y - hh) * invR, dy2 = dy * dy;
            for (let x = 0; x < r.w; x++) {
              const i = (y * r.w + x) * 4;
              let R = cf * (d[i] + exp - 128) + 128, G = cf * (d[i + 1] + exp - 128) + 128, B = cf * (d[i + 2] + exp - 128) + 128;
              if (vs > 0.01) { const dx = (x - hw) * invR, v = Math.max(0, 1 - (dx * dx + dy2) * vs * 1.45); R *= v; G *= v; B *= v; }
              const dof = br[x & 3] * hs;
              if (lut) {
                let lum = Math.max(0, Math.min(255, 0.299 * R + 0.587 * G + 0.114 * B + dof));
                if (ls > 0.05) { const q = Math.round((lum / 255) * steps) / steps; lum = lum * (1 - ls * 0.65) + q * 255 * ls * 0.65; }
                const li = Math.max(0, Math.min(255, Math.round(lum))) * 3;
                d[i] = lut[li]; d[i + 1] = lut[li + 1]; d[i + 2] = lut[li + 2];
              } else {
                d[i] = Math.max(0, Math.min(255, R + dof)); d[i + 1] = Math.max(0, Math.min(255, G + dof)); d[i + 2] = Math.max(0, Math.min(255, B + dof));
              }
            }
          }
          wc.putImageData(id, 0, 0); ctx.drawImage(work, r.x, r.y);
        }
        if (framed) { ctx.strokeStyle = '#cfcfcf'; ctx.lineWidth = 1.5; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1); }

        const boxTop = Math.max(450, Math.min(600, sc.boxY));
        const sil = document.createElement('canvas');
        function drawSil(img, x, y, w, h) {
          const bw = Math.max(2, Math.ceil(w)), bh = Math.max(2, Math.ceil(h));
          sil.width = bw; sil.height = bh;
          const sc2 = sil.getContext('2d');
          sc2.globalCompositeOperation = 'source-over';
          sc2.clearRect(0, 0, bw, bh); sc2.drawImage(img, 0, 0, bw, bh);
          sc2.globalCompositeOperation = 'source-in'; sc2.fillStyle = '#07080b'; sc2.fillRect(0, 0, bw, bh);
          sc2.globalCompositeOperation = 'source-over';
          ctx.save(); ctx.shadowColor = 'rgba(205,218,236,0.56)'; ctx.shadowBlur = 10;
          ctx.drawImage(sil, x, y, w, h); ctx.shadowBlur = 0; ctx.drawImage(sil, x, y, w, h); ctx.restore();
        }
        if (sc.sprites.length) {
          ctx.save();
          ctx.beginPath(); ctx.rect(framed ? r.x : 0, framed ? 24 : 0, framed ? r.w : W, sc.dialogueEnabled ? boxTop - (framed ? 22 : -2) : H); ctx.clip();
          sc.sprites.forEach((sp) => {
            if (!sp.visible) return;
            const img = loadImg(sp.assetId); if (!img) return;
            const ax = sp.quickPos === 'left' ? 340 : sp.quickPos === 'right' ? 940 : 640;
            const dh = 490 * (sp.scale / 100), dw = dh * (img.naturalWidth / Math.max(1, img.naturalHeight));
            ctx.save(); ctx.translate(ax + sp.offsetX, 72 + sp.offsetY);
            if (sp.flipX) ctx.scale(-1, 1);
            if (sp.silhouette) drawSil(img, -dw / 2, 0, dw, dh);
            else ctx.drawImage(img, -dw / 2, 0, dw, dh);
            ctx.restore();
          });
          ctx.restore();
        }
        if (sc.dateEnabled && sc.dateText) {
          ctx.save();
          ctx.font = '400 20px "Noto Serif SC", Georgia, serif'; ctx.fillStyle = '#e5e5e5'; ctx.textBaseline = 'middle';
          if (!framed) { ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 8; }
          ctx.fillText(sc.dateText, sc.dateX, sc.dateY);
          ctx.restore();
        }
        if (sc.dialogueEnabled) {
          const bx = FRAMED.x, bw = FRAMED.w;
          ctx.fillStyle = framed ? '#050505' : 'rgba(5,5,5,0.94)'; ctx.fillRect(bx, boxTop, bw, H - boxTop);
          ctx.strokeStyle = '#cfcfcf'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(bx, H); ctx.lineTo(bx, boxTop); ctx.lineTo(bx + bw, boxTop); ctx.lineTo(bx + bw, H); ctx.stroke();

          let avL = 0, avR = 0;
          const hasAv = sc.avatarEnabled && !!sc.avatarAssetId;
          if (hasAv) {
            const as = Math.round(sc.avatarSize * 0.72), ax = sc.avatarPosition === 'left' ? bx + 22 : bx + bw - as - 22, ay = boxTop - 22;
            ctx.fillStyle = '#070707'; ctx.fillRect(ax, ay, as, as);
            ctx.strokeStyle = '#d8d8d8'; ctx.strokeRect(ax, ay, as, as);
            const av = loadImg(sc.avatarAssetId);
            if (av) {
              if (sc.avatarSilhouette) {
                drawSil(av, ax + 5, ay + 5, as - 10, as - 10);
                if (!String(sc.avatarAssetId || '').includes('mystery')) {
                  ctx.font = '700 ' + Math.round(as * 0.28) + 'px "Noto Serif SC", Georgia, serif';
                  ctx.fillStyle = 'rgba(223,229,238,0.85)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                  ctx.fillText('？', ax + as / 2, ay + as * 0.54); ctx.textAlign = 'left';
                }
              } else {
                ctx.drawImage(av, ax + 5, ay + 5, as - 10, as - 10);
              }
            }
            if (sc.avatarPosition === 'left') avL = as + 36; else avR = as + 36;
          }
          if (sc.nameplateEnabled && sc.speakerName) {
            const lbl = '[' + sc.speakerName + ']';
            ctx.font = '500 22px "Noto Serif SC", Georgia, serif';
            const tw = Math.max(120, ctx.measureText(lbl).width + 44), tx = bx + (avL ? avL : 24), ty = boxTop - 22;
            ctx.fillStyle = '#060606'; ctx.fillRect(tx, ty, tw, 42);
            ctx.strokeStyle = '#d4d4d4'; ctx.strokeRect(tx, ty, tw, 42);
            ctx.fillStyle = '#f2f2f2'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(lbl, tx + tw / 2, ty + 22); ctx.textAlign = 'left';
          }
          const full = interp(sc.dialogueText, state.vars), shown = full.slice(0, rev);
          ctx.font = '400 ' + sc.fontSize + 'px "Noto Serif SC", Georgia, serif'; ctx.fillStyle = '#ededed'; ctx.textBaseline = 'top';
          wrap(shown, Math.max(180, bw - 112 - avL - avR)).slice(0, 5).forEach((ln, i) => {
            ctx.fillText(ln, bx + 56 + avL, boxTop + (sc.nameplateEnabled ? 42 : 34) + i * Math.round(sc.fontSize * 1.52));
          });
          if (sc.style.showFooterMenu) {
            ctx.font = '400 13px "Noto Serif SC", Georgia, serif'; ctx.fillStyle = '#7c7c7c'; ctx.textAlign = 'center';
            ctx.fillText('返回    日志    快进    自动    保存    快存    快取    设置', W / 2, H - 26); ctx.textAlign = 'left';
          }
        }
      }

      function evalRule(rule, vars) {
        if (rule.allConditions && rule.allConditions.length) {
          return rule.conditionCombinator === 'or'
            ? rule.allConditions.some((c) => evalCond(c, vars))
            : rule.allConditions.every((c) => evalCond(c, vars));
        }
        return evalCond(rule.condition, vars);
      }
      function resolveBeat(baseSc, bIdx) {
        const bs = baseSc.beats;
        if (!bs || !bs.length) return { sc: baseSc, beat: null, total: 1 };
        const idx = Math.max(0, Math.min(bs.length - 1, bIdx || 0));
        const b = bs[idx];
        let sprs = baseSc.sprites;
        if (b.sprites !== undefined) {
          sprs = b.sprites;
        } else if (b.spriteAssetId === null) sprs = [];
        else if (typeof b.spriteAssetId === 'string' && b.spriteAssetId) {
          sprs = baseSc.sprites.length
            ? [Object.assign({}, baseSc.sprites[0], { assetId: b.spriteAssetId, visible: true }), ...baseSc.sprites.slice(1)]
            : [{ id: 'b_' + b.id, name: b.spriteLabel || '立绘', assetId: b.spriteAssetId, visible: true, quickPos: 'center', scale: 100, offsetX: 0, offsetY: 0, flipX: false }];
        }
        const avId = typeof b.avatarAssetId === 'string' ? b.avatarAssetId : baseSc.avatarAssetId;
        const avOn = b.avatarEnabled !== undefined ? b.avatarEnabled : (b.avatarAssetId === null || b.avatarAssetId === '') ? false : b.avatarAssetId ? true : baseSc.avatarEnabled;
        const sc = Object.assign({}, baseSc, {
          dialogueText: b.text,
          speakerName: b.speakerName !== undefined ? b.speakerName : baseSc.speakerName,
          nameplateEnabled: b.nameplateEnabled !== undefined ? b.nameplateEnabled : baseSc.nameplateEnabled,
          bgAssetId: b.bgAssetId || baseSc.bgAssetId,
          avatarEnabled: avOn,
          avatarAssetId: avId,
          avatarSilhouette: b.avatarSilhouette !== undefined ? b.avatarSilhouette : baseSc.avatarSilhouette,
          dateText: b.dateText !== undefined ? b.dateText : baseSc.dateText,
          sprites: sprs,
          style: Object.assign({}, baseSc.style, {
            colorPresetId: b.colorPresetId || baseSc.style.colorPresetId
          })
        });
        return { sc, beat: b, total: bs.length };
      }

      let state = { node: null, beatIdx: 0, vars: initVars(), history: [], rev: 0, auto: false };
      let typeTimer = null, startTime = performance.now();

      function getCurResolved() {
        if (!state.node || state.node.type === 'title') return { sc: null, beat: null, total: 1 };
        return resolveBeat(state.node.sceneData, state.beatIdx);
      }

      function route(id, vars) {
        let cur = id, v = vars, guard = 0;
        while (cur && DATA.nodes[cur] && guard++ < 32) {
          const n = DATA.nodes[cur];
          v = applyEff(n.onEnterEffects, v);
          if (n.type !== 'condition') return { node: n, vars: v };
          let nxt = null;
          for (const b of n.conditionBranches) { if (evalRule(b, v)) { nxt = b.targetNodeId; break; } }
          cur = nxt;
        }
        return { node: null, vars: v };
      }

      function startTypeForCur() {
        if (typeTimer) clearInterval(typeTimer);
        state.rev = 0;
        const { sc, total } = getCurResolved();
        document.getElementById('node-tag').textContent = state.node ? '[' + state.node.label + (total > 1 ? ' ' + (state.beatIdx + 1) + '/' + total : '') + ']' : '';
        if (state.node && state.node.type !== 'title' && sc && sc.dialogueEnabled) {
          const full = interp(sc.dialogueText, state.vars);
          typeTimer = setInterval(() => {
            if (state.rev >= full.length) { clearInterval(typeTimer); updateOverlays(); }
            else { state.rev++; drawCurrent(); }
          }, Math.max(14, Math.round(1000 / Math.max(8, sc.typeSpeed))));
        }
        updateOverlays(); drawCurrent();
      }

      function enter(id, vars, picked) {
        if (state.node) {
          const { sc } = getCurResolved();
          state.history.push({
            nodeId: state.node.id, beatIdx: state.beatIdx, vars: state.vars,
            speaker: state.node.type === 'title' ? 'EP ' + state.node.titleData.episode : (sc && sc.nameplateEnabled ? sc.speakerName : ''),
            text: state.node.type === 'title' ? state.node.titleData.title : interp(sc ? sc.dialogueText : '', state.vars),
            picked
          });
        }
        const r = route(id, vars);
        state.node = r.node; state.beatIdx = 0; state.vars = r.vars;
        startTypeForCur();
      }

      function esc(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
      function updateOverlays() {
        const chBox = document.getElementById('choices');
        const endBar = document.getElementById('ending-bar');
        chBox.style.display = 'none'; endBar.style.display = 'none';
        if (!state.node) return;
        const { sc, total } = getCurResolved();
        const atLast = state.node.type === 'title' || state.beatIdx >= total - 1;
        const full = state.node.type === 'title' ? '' : interp(sc ? sc.dialogueText : '', state.vars);
        const done = state.node.type === 'title' || !sc || !sc.dialogueEnabled || state.rev >= full.length;
        if (!done || !atLast) return;
        if (state.node.type === 'ending') {
          document.getElementById('end-code').textContent = state.node.endingCode || 'THE END';
          document.getElementById('end-summary').textContent = state.node.endingSummary || '';
          endBar.style.display = 'flex';
        } else if (state.node.type === 'scene' && state.node.choices.length > 0) {
          chBox.innerHTML = '';
          state.node.choices.forEach((c, idx) => {
            const ok = evalRule(c, state.vars);
            if (!ok && c.hideWhenLocked) return;
            const btn = document.createElement('button');
            btn.className = 'choice-btn';
            btn.disabled = !ok;
            btn.innerHTML = '<span><strong style="color:#d6b66f;font-family:monospace">[0' + (idx + 1) + ']</strong> ' + esc(interp(c.text, state.vars)) + '</span>' + (ok ? '' : '<span style="color:#cf6a6a;font-size:12px">[' + esc(c.lockedHint || '锁定') + ']</span>');
            btn.onclick = (e) => { e.stopPropagation(); enter(c.targetNodeId, applyEff(c.effects, state.vars), interp(c.text, state.vars)); };
            chBox.appendChild(btn);
          });
          chBox.style.display = 'flex';
        }
      }

      function drawCurrent() {
        if (!state.node) return;
        if (state.node.type === 'title') drawTitle(state.node.titleData);
        else {
          const { sc } = getCurResolved();
          drawScene(sc || state.node.sceneData, state.rev, (performance.now() - startTime) / 1000);
        }
      }


      function advance() {
        if (!state.node) return;
        const { sc, total } = getCurResolved();
        if (state.node.type !== 'title' && sc && sc.dialogueEnabled) {
          const full = interp(sc.dialogueText, state.vars);
          if (state.rev < full.length) { state.rev = full.length; clearInterval(typeTimer); drawCurrent(); updateOverlays(); return; }
        }
        if (state.node.type !== 'title' && state.beatIdx < total - 1) {
          state.history.push({
            nodeId: state.node.id, beatIdx: state.beatIdx, vars: state.vars,
            speaker: sc && sc.nameplateEnabled ? sc.speakerName : '',
            text: interp(sc ? sc.dialogueText : '', state.vars)
          });
          state.beatIdx++;
          startTypeForCur();
          return;
        }
        if (state.node.type === 'ending' || (state.node.type === 'scene' && state.node.choices.length > 0)) return;
        if (state.node.nextNodeId) enter(state.node.nextNodeId, state.vars);
      }

      document.getElementById('stage').onclick = advance;
      document.getElementById('btn-back').onclick = () => {
        if (!state.history.length) return;
        const last = state.history.pop();
        state.vars = last.vars; state.node = DATA.nodes[last.nodeId]; state.beatIdx = last.beatIdx || 0; state.rev = 9999;
        drawCurrent(); updateOverlays();
      };
      document.getElementById('btn-log').onclick = () => {
        const el = document.getElementById('log-list');
        el.innerHTML = state.history.map((h) => '<div style="border-bottom:1px solid #1e1e1e;padding-bottom:6px">' + (h.speaker ? '<div style="color:#aaa;font-family:monospace">[' + esc(h.speaker) + ']</div>' : '') + '<div>' + esc(h.text) + '</div>' + (h.picked ? '<div style="color:#d6b66f;font-size:11px">↳ ' + esc(h.picked) + '</div>' : '') + '</div>').join('') || '<div style="color:#666">暂无历史</div>';
        document.getElementById('log-modal').classList.add('open');
      };
      document.getElementById('btn-close-log').onclick = () => document.getElementById('log-modal').classList.remove('open');
      const saveKey = 'zato_vn_save_' + (DATA.title || 'game');
      document.getElementById('btn-save').onclick = () => {
        localStorage.setItem(saveKey, JSON.stringify({ nodeId: state.node && state.node.id, beatIdx: state.beatIdx, vars: state.vars, history: state.history }));
        document.getElementById('toast').textContent = '[已存档]';
        setTimeout(() => document.getElementById('toast').textContent = '', 1600);
      };
      document.getElementById('btn-load').onclick = () => {
        const raw = localStorage.getItem(saveKey); if (!raw) return;
        const d = JSON.parse(raw); if (d.nodeId && DATA.nodes[d.nodeId]) { state.node = DATA.nodes[d.nodeId]; state.beatIdx = d.beatIdx || 0; state.vars = d.vars; state.history = d.history || []; state.rev = 9999; drawCurrent(); updateOverlays(); }
      };
      const restart = () => { state.history = []; enter(DATA.startNodeId, initVars()); };
      document.getElementById('btn-restart').onclick = restart;
      document.getElementById('btn-end-restart').onclick = restart;
      document.getElementById('btn-full').onclick = () => {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
        else document.exitFullscreen().catch(() => {});
      };
      let autoTimer = null;
      document.getElementById('btn-auto').onclick = function () {
        state.auto = !state.auto; this.classList.toggle('active', state.auto);
        if (autoTimer) clearInterval(autoTimer);
        if (state.auto) autoTimer = setInterval(() => {
          const { total } = getCurResolved();
          const atLast = !state.node || state.node.type === 'title' || state.beatIdx >= total - 1;
          if (state.node && !(atLast && (state.node.type === 'ending' || (state.node.choices && state.node.choices.length)))) advance();
        }, 1800);
      };
      window.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); advance(); } });

      const initR = route(DATA.startNodeId, initVars());
      state.node = initR.node; state.beatIdx = 0; state.vars = initR.vars;
      startTypeForCur();
    })();
  </script>
</body>
</html>`;
}
