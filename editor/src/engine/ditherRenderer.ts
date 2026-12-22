import { findBuiltinAsset } from '../data/builtinAssets';
import { getColorPreset } from '../data/colorPresets';
import { assetSrc } from './assetStore';
import { SceneContent, StoryProject, TitleCardData } from '../types/story';

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
export const FRAMED_RECT = { x: 148, y: 96, w: 984, h: 402 };

// 4x4 Bayer ordered dithering matrix normalized to [-0.5, 0.5]
const BAYER_4X4 = [
  [-0.46875, 0.03125, -0.34375, 0.15625],
  [0.28125, -0.21875, 0.40625, -0.09375],
  [-0.28125, 0.21875, -0.40625, 0.09375],
  [0.46875, -0.03125, 0.34375, -0.15625],
];

const imageCache = new Map<string, HTMLImageElement>();
const pendingLoads = new Map<string, Promise<HTMLImageElement | null>>();

export function resolveAssetUrl(
  assetId: string,
  project?: Pick<StoryProject, 'localAssets'>
): string | null {
  if (!assetId) return null;
  if (assetId.startsWith('local:') && project?.localAssets[assetId]) {
    const asset = project.localAssets[assetId];
    const src = assetSrc(asset);
    return src || null;
  }
  const builtin = findBuiltinAsset(assetId);
  if (builtin) return builtin.dataUrl;
  if (assetId.startsWith('data:') || assetId.startsWith('http')) return assetId;
  return null;
}

export function getCachedImage(
  url: string | null,
  onLoad?: () => void
): HTMLImageElement | null {
  if (!url) return null;
  const cached = imageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return cached;
  }
  if (!pendingLoads.has(url)) {
    const promise = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        imageCache.set(url, img);
        pendingLoads.delete(url);
        onLoad?.();
        resolve(img);
      };
      img.onerror = () => {
        pendingLoads.delete(url);
        resolve(null);
      };
      img.src = url;
    });
    pendingLoads.set(url, promise);
  } else if (onLoad) {
    pendingLoads.get(url)!.then(() => onLoad());
  }
  return null;
}

export async function preloadSceneAssets(
  scene: SceneContent,
  project?: Pick<StoryProject, 'localAssets'>
): Promise<void> {
  const urls: (string | null)[] = [];
  if (scene.bgEnabled) urls.push(resolveAssetUrl(scene.bgAssetId, project));
  if (scene.avatarEnabled && scene.avatarAssetId)
    urls.push(resolveAssetUrl(scene.avatarAssetId, project));
  for (const sp of scene.sprites) {
    if (sp.visible) urls.push(resolveAssetUrl(sp.assetId, project));
  }
  await Promise.all(
    urls
      .filter((u): u is string => Boolean(u))
      .map(
        (u) =>
          new Promise<void>((resolve) => {
            const existing = getCachedImage(u, () => resolve());
            if (existing) resolve();
          })
      )
  );
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ============================================================================
// Chapter Title Renderer (Distressed Ink Wear + Horizontal Glitch Slicing)
// ============================================================================

export function renderTitleCardToCanvas(
  canvas: HTMLCanvasElement,
  data: TitleCardData,
  transparent = false
): void {
  if (canvas.width !== STAGE_WIDTH || canvas.height !== STAGE_HEIGHT) {
    canvas.width = STAGE_WIDTH;
    canvas.height = STAGE_HEIGHT;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  if (!transparent) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  }

  const titleText = data.title || 'UNTITLED';
  const epText = data.episode.trim()
    ? `[EPISODE ${data.episode.trim()}]`
    : '';

  // Measure title width with custom letterSpacing on an offscreen buffer
  const off = document.createElement('canvas');
  off.width = STAGE_WIDTH;
  off.height = 420;
  const octx = off.getContext('2d')!;
  octx.clearRect(0, 0, off.width, off.height);

  const fontSize = Math.max(80, Math.min(270, data.fontSize));
  const fontSpec = `900 ${fontSize}px 'Anton', Impact, 'Arial Black', 'Noto Sans SC', sans-serif`;
  octx.font = fontSpec;
  octx.textBaseline = 'middle';

  const chars = Array.from(titleText);
  const widths = chars.map((ch) => octx.measureText(ch).width);
  const spacing = data.letterSpacing;
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) +
    Math.max(0, chars.length - 1) * spacing;

  const maxAllowedW = STAGE_WIDTH - 140;
  const fitScale = totalWidth > maxAllowedW ? maxAllowedW / totalWidth : 1;
  const drawnWidth = totalWidth * fitScale;
  const titleLeftX = Math.round((STAGE_WIDTH - drawnWidth) / 2);
  const centerY = off.height / 2;

  octx.save();
  octx.translate(titleLeftX, centerY);
  octx.scale(fitScale, 1);
  octx.fillStyle = '#f2f2f2';
  let cursorX = 0;
  chars.forEach((ch, idx) => {
    octx.fillText(ch, cursorX, 0);
    cursorX += widths[idx] + spacing;
  });
  octx.restore();

  // Apply Ink Wear (distressed cutouts)
  const rng = mulberry32(hashString(`${titleText}:${epText}:${data.inkWear}:${data.glitchSlice}`));
  if (data.inkWear > 0) {
    octx.globalCompositeOperation = 'destination-out';
    const wearRatio = data.inkWear / 100;
    const speckCount = Math.floor(350 + wearRatio * 2600);
    for (let i = 0; i < speckCount; i++) {
      const sx = titleLeftX - 10 + rng() * (drawnWidth + 20);
      const sy = centerY - fontSize * 0.52 + rng() * (fontSize * 1.04);
      const sw = 1.5 + rng() * (4 + wearRatio * 10);
      const sh = 1.2 + rng() * (3 + wearRatio * 7);
      octx.fillStyle = `rgba(0,0,0,${0.45 + rng() * 0.55})`;
      octx.fillRect(sx, sy, sw, sh);
    }
    octx.globalCompositeOperation = 'source-over';
  }

  // Draw Episode label aligned above title start
  const titleDestY = Math.round(STAGE_HEIGHT * 0.52 - centerY);
  if (epText) {
    ctx.save();
    ctx.font = `500 28px 'IBM Plex Mono', Consolas, monospace`;
    ctx.fillStyle = '#d4d4d4';
    ctx.textBaseline = 'bottom';
    const epX = Math.max(80, titleLeftX);
    const epY = Math.round(STAGE_HEIGHT * 0.52 - fontSize * 0.48 - 32);
    ctx.fillText(epText, epX, epY);
    ctx.restore();
  }

  // Apply Horizontal Glitch Slicing onto main canvas
  if (data.glitchSlice <= 0) {
    ctx.drawImage(off, 0, titleDestY);
    return;
  }

  const glitchRatio = data.glitchSlice / 100;
  let y = 0;
  while (y < off.height) {
    const sliceH = Math.max(2, Math.floor(2 + rng() * 11));
    const clampedH = Math.min(sliceH, off.height - y);
    const triggerChance = 0.16 + glitchRatio * 0.42;
    let dx = 0;
    if (rng() < triggerChance) {
      const maxShift = 6 + glitchRatio * 34;
      dx = Math.round((rng() - 0.5) * 2 * maxShift);
    }
    ctx.drawImage(
      off,
      0,
      y,
      off.width,
      clampedH,
      dx,
      titleDestY + y,
      off.width,
      clampedH
    );

    // Occasional thin white scan artifact on high glitch
    if (rng() < glitchRatio * 0.14 && drawnWidth > 40) {
      ctx.fillStyle = 'rgba(245,245,245,0.75)';
      const ax = titleLeftX + rng() * drawnWidth * 0.7;
      const aw = 14 + rng() * 48;
      ctx.fillRect(ax, titleDestY + y, aw, 1.5);
    }

    y += clampedH;
  }
}

// ============================================================================
// LUT Color Grading + Bayer Halftone Filter
// ============================================================================

const lutCache = new Map<string, Uint8Array>();

function getPresetLut(presetId: string): Uint8Array | null {
  const preset = getColorPreset(presetId);
  if (!preset.stops) return null;
  if (lutCache.has(presetId)) return lutCache.get(presetId)!;

  const stops = preset.stops;
  const lut = new Uint8Array(256 * 3);
  const segments = stops.length - 1;
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * segments;
    const idx = Math.min(segments - 1, Math.floor(t));
    const localT = t - idx;
    const c0 = stops[idx];
    const c1 = stops[idx + 1];
    lut[i * 3] = Math.round(c0[0] + (c1[0] - c0[0]) * localT);
    lut[i * 3 + 1] = Math.round(c0[1] + (c1[1] - c0[1]) * localT);
    lut[i * 3 + 2] = Math.round(c0[2] + (c1[2] - c0[2]) * localT);
  }
  lutCache.set(presetId, lut);
  return lut;
}

const bgWorkCanvas = document.createElement('canvas');
const silWorkCanvas = document.createElement('canvas');

function drawSilhouetteSprite(
  targetCtx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const bw = Math.max(2, Math.ceil(w));
  const bh = Math.max(2, Math.ceil(h));
  if (silWorkCanvas.width !== bw || silWorkCanvas.height !== bh) {
    silWorkCanvas.width = bw;
    silWorkCanvas.height = bh;
  }
  const sctx = silWorkCanvas.getContext('2d');
  if (!sctx) {
    targetCtx.drawImage(img, x, y, w, h);
    return;
  }
  sctx.globalCompositeOperation = 'source-over';
  sctx.clearRect(0, 0, bw, bh);
  sctx.drawImage(img, 0, 0, bw, bh);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = '#07080b';
  sctx.fillRect(0, 0, bw, bh);
  sctx.globalCompositeOperation = 'source-over';

  targetCtx.save();
  // Soft cool rim contour keeps dark silhouettes crisp over night backgrounds
  targetCtx.shadowColor = 'rgba(205, 218, 236, 0.56)';
  targetCtx.shadowBlur = 10;
  targetCtx.drawImage(silWorkCanvas, x, y, w, h);
  targetCtx.shadowBlur = 0;
  targetCtx.drawImage(silWorkCanvas, x, y, w, h);
  targetCtx.restore();
}

function renderStyledBackground(
  targetCtx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  rect: { x: number; y: number; w: number; h: number },
  scene: SceneContent
): void {
  const { style } = scene;
  bgWorkCanvas.width = rect.w;
  bgWorkCanvas.height = rect.h;
  const wctx = bgWorkCanvas.getContext('2d', { willReadFrequently: true });
  if (!wctx) return;

  wctx.clearRect(0, 0, rect.w, rect.h);
  wctx.fillStyle = '#080808';
  wctx.fillRect(0, 0, rect.w, rect.h);

  if (img) {
    wctx.save();
    if (style.blur > 0) {
      wctx.filter = `blur(${style.blur.toFixed(1)}px)`;
    }
    const zoom = Math.max(1, style.cameraZoom / 100);
    const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const boxAspect = rect.w / rect.h;

    let baseW = rect.w;
    let baseH = rect.h;
    if (imgAspect > boxAspect) {
      baseH = rect.h;
      baseW = rect.h * imgAspect;
    } else {
      baseW = rect.w;
      baseH = rect.w / imgAspect;
    }

    const drawW = baseW * zoom;
    const drawH = baseH * zoom;
    const overflowX = Math.max(0, drawW - rect.w);
    const overflowY = Math.max(0, drawH - rect.h);
    const drawX = -overflowX * (style.cameraX / 100);
    const drawY = -overflowY * (style.cameraY / 100);

    wctx.drawImage(img, drawX, drawY, drawW, drawH);
    wctx.restore();
  }

  // Pixel pass: exposure, contrast, levels, Bayer halftone, LUT, vignette
  const imageData = wctx.getImageData(0, 0, rect.w, rect.h);
  const data = imageData.data;

  const lut = getPresetLut(style.colorPresetId);
  const exposureShift = (style.exposure - 27) * 2.4; // neutral at 27
  const contrastNorm = (style.contrast - 50) * 2.55;
  const contrastFactor =
    (259 * (contrastNorm + 255)) / (255 * (259 - contrastNorm));
  const levelsStrength = style.levels / 100;
  const posterSteps = Math.max(3, Math.round(28 - levelsStrength * 23));
  const halftoneStrength = (style.halftone / 100) * 104;
  const vignetteStrength = style.vignette / 100;

  const halfW = rect.w / 2;
  const halfH = rect.h / 2;
  const invMaxR = 1 / Math.hypot(halfW, halfH);

  for (let y = 0; y < rect.h; y++) {
    const bayerRow = BAYER_4X4[y & 3];
    const dy = (y - halfH) * invMaxR;
    const dy2 = dy * dy;

    for (let x = 0; x < rect.w; x++) {
      const idx = (y * rect.w + x) * 4;
      let r = data[idx];
      let g = data[idx + 1];
      let b = data[idx + 2];

      // Exposure + Contrast
      r = contrastFactor * (r + exposureShift - 128) + 128;
      g = contrastFactor * (g + exposureShift - 128) + 128;
      b = contrastFactor * (b + exposureShift - 128) + 128;

      // Vignette
      if (vignetteStrength > 0.01) {
        const dx = (x - halfW) * invMaxR;
        const dist2 = dx * dx + dy2;
        const vig = Math.max(0, 1 - dist2 * vignetteStrength * 1.45);
        r *= vig;
        g *= vig;
        b *= vig;
      }

      // Blend ordered Bayer 4x4 with fast integer hash micro-grain
      const h = ((x * 374761393 + y * 668265263) ^ (x * y)) & 255;
      const grain = h / 255 - 0.5;
      const ditherOffset =
        (bayerRow[x & 3] * 0.72 + grain * 0.28) * halftoneStrength;

      if (lut) {
        let lum = 0.299 * r + 0.587 * g + 0.114 * b + ditherOffset;
        lum = Math.max(0, Math.min(255, lum));
        if (levelsStrength > 0.05) {
          const q = Math.round((lum / 255) * posterSteps) / posterSteps;
          lum = lum * (1 - levelsStrength * 0.65) + q * 255 * (levelsStrength * 0.65);
        }
        const li = Math.max(0, Math.min(255, Math.round(lum))) * 3;
        data[idx] = lut[li];
        data[idx + 1] = lut[li + 1];
        data[idx + 2] = lut[li + 2];
      } else {
        r = Math.max(0, Math.min(255, r + ditherOffset));
        g = Math.max(0, Math.min(255, g + ditherOffset));
        b = Math.max(0, Math.min(255, b + ditherOffset));
        if (levelsStrength > 0.05) {
          const step = 255 / posterSteps;
          const qr = Math.round(r / step) * step;
          const qg = Math.round(g / step) * step;
          const qb = Math.round(b / step) * step;
          const mix = levelsStrength * 0.55;
          r = r * (1 - mix) + qr * mix;
          g = g * (1 - mix) + qg * mix;
          b = b * (1 - mix) + qb * mix;
        }
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
      }
    }
  }

  wctx.putImageData(imageData, 0, 0);
  targetCtx.drawImage(bgWorkCanvas, rect.x, rect.y);
}

// ============================================================================
// Text Wrapping Helper (CJK + Latin mixed)
// ============================================================================

function wrapMixedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    let cur = '';
    for (const ch of para) {
      const test = cur + ch;
      if (ctx.measureText(test).width > maxWidth && cur.length > 0) {
        lines.push(cur);
        cur = ch;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
  }
  return lines;
}

// ============================================================================
// Main Scene Stage Renderer (1280 x 720)
// ============================================================================

export interface SceneRenderOptions {
  project?: Pick<StoryProject, 'localAssets'>;
  onAssetLoad?: () => void;
  revealedChars?: number;
  timeSec?: number;
  resolvedText?: string;
}

export function renderSceneToCanvas(
  canvas: HTMLCanvasElement,
  scene: SceneContent,
  options: SceneRenderOptions = {}
): void {
  if (canvas.width !== STAGE_WIDTH || canvas.height !== STAGE_HEIGHT) {
    canvas.width = STAGE_WIDTH;
    canvas.height = STAGE_HEIGHT;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const {
    project,
    onAssetLoad,
    revealedChars,
    resolvedText,
  } = options;

  ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

  const isFramed = scene.bgMode === 'framed';
  const frameRect = isFramed
    ? FRAMED_RECT
    : { x: 0, y: 0, w: STAGE_WIDTH, h: STAGE_HEIGHT };

  // 1. Background
  if (scene.bgEnabled) {
    const bgUrl = resolveAssetUrl(scene.bgAssetId, project);
    const bgImg = getCachedImage(bgUrl, onAssetLoad);
    renderStyledBackground(ctx, bgImg, frameRect, scene);
  } else if (isFramed) {
    ctx.fillStyle = '#050505';
    ctx.fillRect(frameRect.x, frameRect.y, frameRect.w, frameRect.h);
  }

  // Framed box outline
  if (isFramed) {
    ctx.save();
    ctx.strokeStyle = '#cfcfcf';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      frameRect.x + 0.5,
      frameRect.y + 0.5,
      frameRect.w - 1,
      frameRect.h - 1
    );
    ctx.restore();
  }

  // 2. Character Sprites (layered above frame border, below dialogue box)
  const boxTop = Math.max(450, Math.min(600, scene.boxY));
  if (scene.sprites.length > 0) {
    ctx.save();
    // Clip horizontally inside frame, and stop cleanly at dialogue top when dialogue is shown
    const clipX = isFramed ? frameRect.x : 0;
    const clipW = isFramed ? frameRect.w : STAGE_WIDTH;
    const clipY = isFramed ? 24 : 0;
    const clipBottom = scene.dialogueEnabled ? boxTop + 2 : STAGE_HEIGHT;
    ctx.beginPath();
    ctx.rect(clipX, clipY, clipW, Math.max(0, clipBottom - clipY));
    ctx.clip();

    for (const sp of scene.sprites) {
      if (!sp.visible) continue;
      const spUrl = resolveAssetUrl(sp.assetId, project);
      const spImg = getCachedImage(spUrl, onAssetLoad);
      if (!spImg) continue;

      const anchorX =
        sp.quickPos === 'left'
          ? 340
          : sp.quickPos === 'right'
          ? 940
          : 640;
      const targetH = 490 * (sp.scale / 100);
      const aspect = spImg.naturalWidth / Math.max(1, spImg.naturalHeight);
      const drawH = targetH;
      const drawW = drawH * aspect;

      const cx = anchorX + sp.offsetX;
      const topY = 72 + sp.offsetY;

      ctx.save();
      ctx.translate(cx, topY);
      if (sp.flipX) ctx.scale(-1, 1);
      if (sp.silhouette) {
        drawSilhouetteSprite(ctx, spImg, -drawW / 2, 0, drawW, drawH);
      } else {
        ctx.drawImage(spImg, -drawW / 2, 0, drawW, drawH);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // 3. Date Display
  if (scene.dateEnabled && scene.dateText.trim()) {
    ctx.save();
    ctx.font = `400 20px 'Noto Serif SC', Georgia, serif`;
    ctx.fillStyle = '#e5e5e5';
    ctx.textBaseline = 'middle';
    if (!isFramed) {
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 8;
    }
    ctx.fillText(scene.dateText, scene.dateX, scene.dateY);
    ctx.restore();
  }

  // 4. Dialogue Box + Nameplate + Corner Avatar + Footer Menu
  if (scene.dialogueEnabled) {
    const boxX = FRAMED_RECT.x;
    const boxW = FRAMED_RECT.w;
    const boxH = STAGE_HEIGHT - boxTop;

    ctx.save();
    ctx.fillStyle = isFramed ? '#050505' : 'rgba(5, 5, 5, 0.94)';
    ctx.fillRect(boxX, boxTop, boxW, boxH);

    ctx.strokeStyle = '#cfcfcf';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(boxX, STAGE_HEIGHT);
    ctx.lineTo(boxX, boxTop);
    ctx.lineTo(boxX + boxW, boxTop);
    ctx.lineTo(boxX + boxW, STAGE_HEIGHT);
    ctx.stroke();

    const hasActiveAvatar =
      scene.avatarEnabled && Boolean(resolveAssetUrl(scene.avatarAssetId, project));

    // Nameplate tab (shifts right if left avatar is active to avoid overlap)
    if (scene.nameplateEnabled && scene.speakerName.trim()) {
      const label = `[${scene.speakerName.trim()}]`;
      ctx.font = `500 22px 'Noto Serif SC', Georgia, serif`;
      const textW = ctx.measureText(label).width;
      const tabW = Math.max(120, textW + 44);
      const tabH = 42;
      const leftAvOffset =
        hasActiveAvatar && scene.avatarPosition === 'left'
          ? Math.round(scene.avatarSize * 0.72) + 38
          : 24;
      const tabX = boxX + leftAvOffset;
      const tabY = boxTop - 22;

      ctx.fillStyle = '#060606';
      ctx.fillRect(tabX, tabY, tabW, tabH);
      ctx.strokeStyle = '#d4d4d4';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tabX, tabY, tabW, tabH);

      ctx.fillStyle = '#f2f2f2';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(label, tabX + tabW / 2, tabY + tabH / 2 + 1);
      ctx.textAlign = 'left';
    }

    // Corner Avatar (skipped entirely when no avatar image is assigned)
    let avatarReservedLeft = 0;
    let avatarReservedRight = 0;
    const avUrl = hasActiveAvatar ? resolveAssetUrl(scene.avatarAssetId, project) : null;
    const avImg = getCachedImage(avUrl, onAssetLoad);
    if (hasActiveAvatar && avImg) {
      const avSize = Math.round(scene.avatarSize * 0.72);
      const avX =
        scene.avatarPosition === 'left'
          ? boxX + 22
          : boxX + boxW - avSize - 22;
      const avY = boxTop - 22;

      ctx.fillStyle = '#070707';
      ctx.fillRect(avX, avY, avSize, avSize);
      ctx.strokeStyle = '#d8d8d8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(avX, avY, avSize, avSize);
      ctx.strokeStyle = '#4e4e4e';
      ctx.lineWidth = 1;
      ctx.strokeRect(avX + 4, avY + 4, avSize - 8, avSize - 8);

      ctx.save();
      ctx.beginPath();
      ctx.rect(avX + 5, avY + 5, avSize - 10, avSize - 10);
      ctx.clip();
      if (scene.avatarSilhouette) {
        drawSilhouetteSprite(ctx, avImg, avX + 5, avY + 5, avSize - 10, avSize - 10);
        if (!scene.avatarAssetId.includes('mystery')) {
          ctx.font = `700 ${Math.round(avSize * 0.28)}px 'Noto Serif SC', Georgia, serif`;
          ctx.fillStyle = 'rgba(223, 229, 238, 0.85)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('？', avX + avSize / 2, avY + avSize * 0.54);
        }
      } else {
        ctx.drawImage(avImg, avX + 5, avY + 5, avSize - 10, avSize - 10);
      }
      ctx.restore();

      if (scene.avatarPosition === 'left') {
        avatarReservedLeft = avSize + 36;
      } else {
        avatarReservedRight = avSize + 36;
      }
    }

    // Dialogue Text
    const fullText = resolvedText ?? scene.dialogueText;
    const shownText =
      revealedChars !== undefined
        ? fullText.slice(0, Math.max(0, revealedChars))
        : fullText;

    const textStartX = boxX + 56 + avatarReservedLeft;
    const textMaxW = boxW - 112 - avatarReservedLeft - avatarReservedRight;
    const textTopY =
      boxTop +
      (scene.nameplateEnabled ? 42 : 34);
    const fontSize = Math.max(18, Math.min(42, scene.fontSize));
    const lineHeight = Math.round(fontSize * 1.52);

    ctx.font = `400 ${fontSize}px 'Noto Serif SC', Georgia, serif`;
    ctx.fillStyle = '#ededed';
    ctx.textBaseline = 'top';
    const lines = wrapMixedText(ctx, shownText, Math.max(180, textMaxW));
    lines.slice(0, 5).forEach((line, idx) => {
      ctx.fillText(line, textStartX, textTopY + idx * lineHeight);
    });

    // Bottom VN Menu Bar
    if (scene.style.showFooterMenu) {
      const items = ['返回', '日志', '快进', '自动', '保存', '快存', '快取', '设置'];
      ctx.font = `400 13px 'Noto Serif SC', Georgia, serif`;
      ctx.fillStyle = '#7c7c7c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(items.join('    '), STAGE_WIDTH / 2, STAGE_HEIGHT - 20);
      ctx.textAlign = 'left';
    }

    ctx.restore();
  }
}
