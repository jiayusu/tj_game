(() => {
  'use strict';

  const SAVE_PREFIX = 'fanglan_vn_v1_';
  const SETTINGS_KEY = SAVE_PREFIX + 'settings';
  const ENDINGS_KEY = SAVE_PREFIX + 'endings';
  const SLOTS_KEY = SAVE_PREFIX + 'slots';
  const AUTOSAVE_KEY = SAVE_PREFIX + 'autosave';
  const QUICKSAVE_KEY = SAVE_PREFIX + 'quicksave';

  const SPEAKER_COLORS = {
    '陈屿': '#f2ede4',
    '苏听澜': '#8ad8f0',
    '顾绯': '#ef6461',
    '宋知夏': '#f2c166',
    '严承洲': '#d4af37',
    '林宇轩': '#7bd89e',
    '王志鱧': '#a2b2c8',
    '李兆楠': '#6ea8fe',
    '诡谲': '#c084fc',
    '姑婆': '#e6a972',
    '老庙公': '#d6b48c',
    '？？？': '#d94c4c',
  };

  const CHAPTERS = [
    { id: 'TITLE_P', code: 'PROLOGUE', name: '序幕：刺桐雨与冰城初雪', desc: '泉州西街红砖海神庙告别，北上哈尔滨暴雪初夜。' },
    { id: 'TITLE_A1', code: 'ACT I', name: '第一幕：残破手册与 2009 的幽灵', desc: '坠入前海展区、虎鲸标本间十一分钟、诡谲初现。' },
    { id: 'TITLE_A2', code: 'ACT II', name: '第二幕：冰层下的旧日与 902 档案', desc: '王志鱧的掩盖、黑入档案馆、李兆楠真相与东京来信。' },
    { id: 'TITLE_A3', code: 'ACT III', name: '第三幕：5.27 住户自查与门外的心跳', desc: '道里区封控七日、自查问卷异变、暴雪阳台摊牌与焚纸召援。' },
    { id: 'TITLE_A4', code: 'ACT IV', name: '第四幕：-1037 米深渊与规则的背叛', desc: '重返塌陷区、动物顺序质问、6分24秒金属展柜与西瓜分叉口。' },
    { id: 'TITLE_A5', code: 'ACT V', name: '第五幕：失重剧场与终极命运分歧', desc: '7.9 km/s 第一宇宙速度，或 16.7 km/s 破空送王船。' },
  ];

  const ENDING_META = [
    {
      id: 'END_A_05',
      code: 'END A // 蓝色手环 (7.9 km/s)',
      title: '终幕 CG：酸雨与方向',
      cgAsset: 'local:sc_END_A_05_cg_quanzhou_acid_rain',
      hint: '常规路线：在终极水池前未能集齐全部救赎拼图，留下遗憾的 7.9 km/s 悲歌。',
    },
    {
      id: 'END_B_05',
      code: 'END B // 南下列车 · 刺桐花开',
      title: '尾声：南下列车与刺桐花开',
      cgAsset: 'local:sc_END_B_05_cg_southbound_train',
      hint: '救赎路线：高苏听澜羁绊、破译 902 序列、唤醒李兆楠真名并保留闽南锚点。',
    },
    {
      id: 'END_C_04',
      code: 'END C // 方向 · 诡谲的呼唤',
      title: '终幕 CG：第 114 封文件',
      cgAsset: 'local:sc_END_C_04_cg_document_114',
      hint: '同化路线：高污染度、多次与诡谲交易、锚点崩溃或金属展柜破戒。',
    },
    {
      id: 'END_D_05',
      code: 'END D // 送王船 (16.7 km/s 真解)',
      title: '尾声：守海人与来自奥尔特云的回信',
      cgAsset: 'local:sc_END_D_05_cg_quanzhou_rooftop_tea',
      hint: '隐藏真结局：集齐《古渡海防抄本》、114号铬离子密信、宋知夏高羁绊及全部 B 线钥匙。',
    },
  ];

  // =========================================================================
  // Audio Engine (Hybrid Web Audio + Cinema Files)
  // =========================================================================
  class AudioManager {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.bgm = null;
      this.sfx = null;
      this.mood = 'silent';
      this.nodes = [];
      this.timers = [];
      this.climaxAudio = null;
      this.lastTick = 0;
      this.settings = {
        muted: false,
        masterVolume: 0.85,
        bgmVolume: 0.65,
        sfxVolume: 0.75,
        typewriterSfx: true,
        textSpeed: 1.0,
        showHud: true,
      };
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) Object.assign(this.settings, JSON.parse(raw));
      } catch {}
    }

    saveSettings() {
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch {}
      this.applyGains();
    }

    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.bgm = this.ctx.createGain();
        this.sfx = this.ctx.createGain();
        this.bgm.connect(this.master);
        this.sfx.connect(this.master);
        this.master.connect(this.ctx.destination);
        this.applyGains();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    applyGains() {
      const m = this.settings.muted ? 0 : this.settings.masterVolume;
      const now = this.ctx ? this.ctx.currentTime : 0;
      if (this.master) this.master.gain.setTargetAtTime(m, now, 0.08);
      if (this.bgm) this.bgm.gain.setTargetAtTime(this.settings.bgmVolume, now, 0.08);
      if (this.sfx) this.sfx.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.05);
      if (this.climaxAudio) {
        this.climaxAudio.volume = Math.max(0, Math.min(1, m * this.settings.bgmVolume * 0.55));
      }
    }

    stopMood() {
      this.timers.forEach((t) => clearInterval(t));
      this.timers = [];
      this.nodes.forEach((n) => {
        try { if (typeof n.stop === 'function') n.stop(); n.disconnect(); } catch {}
      });
      this.nodes = [];
      if (this.climaxAudio) {
        this.climaxAudio.pause();
        this.climaxAudio.currentTime = 0;
      }
      this.mood = 'silent';
    }

    inferMood(nodeId, cueNote, dateText, contam) {
      const nid = (nodeId || '').toUpperCase();
      const cue = (cueNote || '').toLowerCase();
      const dt = (dateText || '').toLowerCase();
      if (nid.startsWith('END_D_05') || nid.startsWith('END_B_05') || nid.startsWith('END_A_04')) return 'quanzhou';
      if (nid.startsWith('END_C_')) return 'contamination';
      if (nid.startsWith('A5_') || nid.startsWith('END_') || nid === 'CHOICE_BD_SPLIT') return 'climax';
      if (contam >= 55 || cue.includes('失真') || cue.includes('酸味') || cue.includes('刺耳')) return 'contamination';
      if (nid.startsWith('P_01') || dt.includes('泉州') || cue.includes('南音') || cue.includes('蝉鸣')) return 'quanzhou';
      if (nid.startsWith('A3_') || cue.includes('心跳') || cue.includes('封控') || cue.includes('脚步')) return 'suspense';
      if (nid.startsWith('A1_') || nid.startsWith('A4_') || dt.includes('前海') || dt.includes('1037') || cue.includes('水泵')) return 'abyss';
      return 'harbin';
    }

    setMood(mood) {
      if (mood === this.mood) return;
      this.stopMood();
      this.mood = mood;
      if (mood === 'silent') return;
      const ctx = this.ensure();
      if (!ctx || !this.bgm) return;

      if (mood === 'climax') {
        try {
          if (!this.climaxAudio) {
            this.climaxAudio = new Audio('media/game/audio/bgm_epic_90s.mp3');
            this.climaxAudio.loop = true;
          }
          this.applyGains();
          this.climaxAudio.play().catch(() => {});
        } catch {}
        return;
      }

      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0.001, ctx.currentTime);
      bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.6);
      bus.connect(this.bgm);
      this.nodes.push(bus);

      if (mood === 'quanzhou') {
        this._drone(ctx, bus, 130.81, 'sine', 0.075);
        this._drone(ctx, bus, 196.0, 'triangle', 0.035);
        this._noise(ctx, bus, 420, 0.7, 0.022);
        const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
        this.timers.push(setInterval(() => {
          if (this.mood !== 'quanzhou' || this.settings.muted) return;
          this._pluck(ctx, bus, scale[Math.floor(Math.random() * scale.length)], 0.04, 2.4);
        }, 2900));
      } else if (mood === 'harbin') {
        this._noise(ctx, bus, 680, 3.0, 0.04);
        this._drone(ctx, bus, 110.0, 'sine', 0.055);
        const notes = [220.0, 261.63, 329.63, 392.0, 493.88];
        this.timers.push(setInterval(() => {
          if (this.mood !== 'harbin' || this.settings.muted) return;
          this._pluck(ctx, bus, notes[Math.floor(Math.random() * notes.length)], 0.032, 3.2);
        }, 3600));
      } else if (mood === 'abyss') {
        this._drone(ctx, bus, 55.0, 'sine', 0.13);
        this._drone(ctx, bus, 82.41, 'triangle', 0.038);
        this._noise(ctx, bus, 240, 1.5, 0.032);
        this.timers.push(setInterval(() => {
          if (this.mood !== 'abyss' || this.settings.muted) return;
          this._pluck(ctx, bus, 622.25, 0.024, 3.4);
        }, 5200));
      } else if (mood === 'suspense') {
        this._drone(ctx, bus, 65.41, 'sawtooth', 0.03, 160);
        this._drone(ctx, bus, 69.3, 'sine', 0.055);
        this.timers.push(setInterval(() => {
          if (this.mood !== 'suspense' || this.settings.muted) return;
          this._heartbeat(ctx, bus);
        }, 2200));
      } else if (mood === 'contamination') {
        this._drone(ctx, bus, 58.27, 'sawtooth', 0.04, 220);
        this._drone(ctx, bus, 61.74, 'triangle', 0.045);
        this._noise(ctx, bus, 1400, 4.0, 0.024);
      }
    }

    _drone(ctx, dest, freq, type, vol, lp) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = vol;
      if (lp) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = lp;
        osc.connect(f); f.connect(g);
        this.nodes.push(f);
      } else {
        osc.connect(g);
      }
      g.connect(dest);
      osc.start();
      this.nodes.push(osc, g);
    }

    _noise(ctx, dest, freq, q, vol) {
      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = last * 3.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(dest);
      src.start();
      this.nodes.push(src, f, g);
    }

    _pluck(ctx, dest, freq, vol, dur) {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g); g.connect(dest);
      osc.start(now); osc.stop(now + dur + 0.05);
    }

    _heartbeat(ctx, dest) {
      const now = ctx.currentTime;
      [0, 0.24].forEach((off, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, now + off);
        osc.frequency.exponentialRampToValueAtTime(28, now + off + 0.16);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + off);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.07, now + off + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.18);
        osc.connect(g); g.connect(dest);
        osc.start(now + off); osc.stop(now + off + 0.2);
      });
    }

    ui(kind) {
      if (this.settings.muted) return;
      if (kind === 'tick' && !this.settings.typewriterSfx) return;
      const ctx = this.ensure();
      if (!ctx || !this.sfx) return;
      const now = ctx.currentTime;
      if (kind === 'tick') {
        if (now - this.lastTick < 0.052) return;
        this.lastTick = now;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520 + Math.random() * 90, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.02, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
        osc.connect(g); g.connect(this.sfx);
        osc.start(now); osc.stop(now + 0.03);
        return;
      }
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      if (kind === 'advance') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(500, now + 0.05);
        g.gain.setValueAtTime(0.05, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      } else if (kind === 'choice') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(660, now + 0.12);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.07);
        g.gain.setValueAtTime(0.07, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      }
      osc.connect(g); g.connect(this.sfx);
      osc.start(now); osc.stop(now + 0.25);
    }

    cinema(name) {
      if (this.settings.muted) return;
      try {
        const a = new Audio(`media/game/audio/${name}.wav`);
        a.volume = Math.max(0, Math.min(1, this.settings.masterVolume * this.settings.sfxVolume * 0.6));
        a.play().catch(() => {});
      } catch {}
    }
  }

  // =========================================================================
  // Core Game State & DOM Refs
  // =========================================================================
  const audio = new AudioManager();
  let STORY = null;
  let VAR_BY_ID = {};
  let VAR_BY_NAME = {};

  let state = {
    screen: 'loading', // loading | title | game
    nodeId: null,
    beatIdx: 0,
    vars: {},
    history: [], // { nodeId, beatIdx, vars, speaker, text, choicePicked }
    revealed: 0,
    fullText: '',
    typingTimer: null,
    autoTimer: null,
    skipTimer: null,
    autoMode: false,
    skipMode: false,
    uiHidden: false,
    activeBgLayer: 'a',
    currentBgUrl: '',
    modalOpen: false,
  };

  const $ = (id) => document.getElementById(id);
  const preloadedUrls = new Set();

  // =========================================================================
  // Variable & Expression Helpers
  // =========================================================================
  function initVars() {
    const out = {};
    for (const v of STORY.variables) out[v.id] = v.initialValue;
    return out;
  }

  function parseTypedVal(vtype, raw) {
    if (vtype === 'boolean') return String(raw).toLowerCase() === 'true';
    if (vtype === 'number') return Number(raw) || 0;
    return String(raw ?? '');
  }

  function applyEffects(effects, vars) {
    if (!effects || !effects.length) return vars;
    const next = { ...vars };
    for (const e of effects) {
      const def = VAR_BY_ID[e.variableId];
      if (!def) continue;
      const val = parseTypedVal(def.type, e.value);
      if (e.op === '=') next[def.id] = val;
      else if (e.op === '+=' && def.type === 'number') next[def.id] = Number(next[def.id] || 0) + Number(val);
      else if (e.op === '-=' && def.type === 'number') next[def.id] = Number(next[def.id] || 0) - Number(val);
    }
    return next;
  }

  function evalClause(c, vars) {
    if (!c) return true;
    const def = VAR_BY_ID[c.variableId];
    if (!def) return true;
    const lhs = vars[def.id];
    const rhs = parseTypedVal(def.type, c.value);
    switch (c.op) {
      case '==': return lhs === rhs;
      case '!=': return lhs !== rhs;
      case '>=': return Number(lhs) >= Number(rhs);
      case '<=': return Number(lhs) <= Number(rhs);
      case '>': return Number(lhs) > Number(rhs);
      case '<': return Number(lhs) < Number(rhs);
      default: return true;
    }
  }

  function evalCondObj(obj, vars) {
    if (obj.allConditions && obj.allConditions.length) {
      if (obj.conditionCombinator === 'or') {
        return obj.allConditions.some((c) => evalClause(c, vars));
      }
      return obj.allConditions.every((c) => evalClause(c, vars));
    }
    return evalClause(obj.condition, vars);
  }

  function interpolate(text, vars) {
    if (!text) return '';
    return text.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_, name) => {
      const def = VAR_BY_NAME[name];
      if (!def) return `{{${name}}}`;
      const val = vars[def.id];
      return typeof val === 'boolean' ? (val ? '是' : '否') : String(val);
    });
  }

  function resolveConditionRoute(startId, vars) {
    let curId = startId;
    let curVars = vars;
    let guard = 0;
    while (curId && STORY.nodes[curId] && guard < 32) {
      guard++;
      const node = STORY.nodes[curId];
      curVars = applyEffects(node.onEnterEffects, curVars);
      if (node.type !== 'condition') return { nodeId: curId, vars: curVars };
      let nextId = null;
      for (const br of node.conditionBranches || []) {
        if (evalCondObj(br, curVars)) {
          nextId = br.targetNodeId;
          break;
        }
      }
      curId = nextId;
    }
    return { nodeId: null, vars: curVars };
  }

  function resolveBeat(node, beatIdx) {
    const sd = node.sceneData;
    const beats = sd.beats && sd.beats.length ? sd.beats : null;
    if (!beats) return { beat: null, scene: sd, total: 1 };
    const idx = Math.max(0, Math.min(beats.length - 1, beatIdx));
    const b = beats[idx];
    let sprites = sd.sprites || [];
    if (b.sprites !== undefined) sprites = b.sprites;
    else if (b.spriteAssetId === null) sprites = [];
    else if (typeof b.spriteAssetId === 'string' && b.spriteAssetId) {
      sprites = [{
        id: 'sp_' + b.id,
        name: b.spriteLabel || '',
        assetId: b.spriteAssetId,
        visible: true,
        quickPos: 'center',
        scale: 100,
        offsetX: 0,
        offsetY: 0,
        flipX: false,
      }];
    }
    const avId = typeof b.avatarAssetId === 'string' ? b.avatarAssetId : sd.avatarAssetId;
    const avOn = b.avatarEnabled !== undefined ? b.avatarEnabled : Boolean(avId);
    return {
      beat: b,
      total: beats.length,
      scene: {
        ...sd,
        dialogueText: b.text || '',
        speakerName: b.speakerName !== undefined ? b.speakerName : sd.speakerName,
        nameplateEnabled: b.nameplateEnabled !== undefined ? b.nameplateEnabled : sd.nameplateEnabled,
        bgAssetId: b.bgAssetId || sd.bgAssetId,
        avatarEnabled: avOn,
        avatarAssetId: avId || '',
        avatarSilhouette: b.avatarSilhouette !== undefined ? b.avatarSilhouette : sd.avatarSilhouette,
        dateText: b.dateText !== undefined ? b.dateText : sd.dateText,
        sprites,
        cueNote: b.cueNote || '',
      },
    };
  }

  function assetUrl(assetId) {
    return (assetId && STORY.assets[assetId]) || '';
  }

  function preloadUrl(url) {
    if (!url || preloadedUrls.has(url)) return;
    preloadedUrls.add(url);
    const img = new Image();
    img.src = url;
  }

  function preloadUpcoming(node, beatIdx) {
    const beats = node.sceneData?.beats || [];
    for (let k = 1; k <= 3; k++) {
      const b = beats[beatIdx + k];
      if (!b) break;
      preloadUrl(assetUrl(b.bgAssetId));
      if (b.avatarAssetId) preloadUrl(assetUrl(b.avatarAssetId));
      for (const sp of b.sprites || []) preloadUrl(assetUrl(sp.assetId));
    }
  }

  // =========================================================================
  // Persistence: Saves & Unlocked Endings
  // =========================================================================
  function getUnlockedEndings() {
    try { return JSON.parse(localStorage.getItem(ENDINGS_KEY) || '[]'); } catch { return []; }
  }

  function unlockEnding(nodeId) {
    const list = getUnlockedEndings();
    if (!list.includes(nodeId)) {
      list.push(nodeId);
      try { localStorage.setItem(ENDINGS_KEY, JSON.stringify(list)); } catch {}
    }
    updateTitleBadges();
  }

  function getSlots() {
    try { return JSON.parse(localStorage.getItem(SLOTS_KEY) || '{}'); } catch { return {}; }
  }

  function buildSavePayload() {
    const node = STORY.nodes[state.nodeId];
    const { scene } = node && node.type !== 'title' ? resolveBeat(node, state.beatIdx) : { scene: null };
    return {
      nodeId: state.nodeId,
      beatIdx: state.beatIdx,
      vars: state.vars,
      history: state.history.slice(-120),
      label: node ? node.label : '',
      dateText: scene?.dateText || '',
      preview: (scene?.dialogueText || node?.titleData?.title || '').slice(0, 46),
      savedAt: Date.now(),
    };
  }

  function saveToSlot(slotNum) {
    const slots = getSlots();
    slots[slotNum] = buildSavePayload();
    try { localStorage.setItem(SLOTS_KEY, JSON.stringify(slots)); } catch {}
    audio.ui('save');
    showToast(`已保存至存档位 #${slotNum}`);
  }

  function autoSave() {
    if (!state.nodeId) return;
    try { localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(buildSavePayload())); } catch {}
  }

  function quickSave() {
    if (!state.nodeId) return;
    try { localStorage.setItem(QUICKSAVE_KEY, JSON.stringify(buildSavePayload())); } catch {}
    audio.ui('save');
    showToast('快速存档完成 (F5)');
  }

  function loadPayload(payload) {
    if (!payload || !payload.nodeId || !STORY.nodes[payload.nodeId]) {
      showToast('存档数据无效');
      return;
    }
    stopModes();
    state.nodeId = payload.nodeId;
    state.beatIdx = payload.beatIdx || 0;
    state.vars = payload.vars || initVars();
    state.history = payload.history || [];
    showScreen('game');
    renderCurrent();
    audio.ui('save');
    showToast('已读取存档');
  }

  function quickLoad() {
    try {
      const raw = localStorage.getItem(QUICKSAVE_KEY);
      if (!raw) { showToast('暂无快速存档'); return; }
      loadPayload(JSON.parse(raw));
    } catch { showToast('读取快速存档失败'); }
  }

  // =========================================================================
  // UI Helpers
  // =========================================================================
  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function showScreen(name) {
    state.screen = name;
    $('loading-screen').classList.toggle('active', name === 'loading');
    $('title-screen').classList.toggle('active', name === 'title');
    $('game-screen').classList.toggle('active', name === 'game');
    if (name === 'title') {
      stopModes();
      audio.stopMood();
      updateTitleBadges();
    }
  }

  function stopModes() {
    state.autoMode = false;
    state.skipMode = false;
    clearTimeout(state.autoTimer);
    clearTimeout(state.skipTimer);
    clearInterval(state.typingTimer);
    $('btn-auto')?.classList.remove('active');
    $('btn-skip')?.classList.remove('active');
  }

  function setBackground(url) {
    if (!url || url === state.currentBgUrl) return;
    state.currentBgUrl = url;
    const nextLayer = state.activeBgLayer === 'a' ? 'b' : 'a';
    const currEl = $('bg-layer-' + state.activeBgLayer);
    const nextEl = $('bg-layer-' + nextLayer);
    nextEl.style.backgroundImage = `url("${url}")`;
    nextEl.classList.add('active');
    currEl.classList.remove('active');
    state.activeBgLayer = nextLayer;
  }

  function renderSprites(sprites) {
    const container = $('sprites-layer');
    container.innerHTML = '';
    const visible = (sprites || []).filter((s) => s.visible !== false && assetUrl(s.assetId));
    for (const sp of visible) {
      const img = document.createElement('img');
      img.src = assetUrl(sp.assetId);
      img.className = 'sprite-img' + (sp.silhouette ? ' silhouette' : '');
      const posX = sp.quickPos === 'left' ? 24 : sp.quickPos === 'right' ? 76 : 50;
      const ox = (sp.offsetX || 0) / 12.8;
      const oy = -(sp.offsetY || 0) / 7.2;
      const sc = (sp.scale || 100) / 100;
      const fx = sp.flipX ? -1 : 1;
      img.style.left = `calc(${posX + ox}%)`;
      img.style.transform = `translateX(-50%) translateY(${oy}%) scale(${sc * fx}, ${sc})`;
      container.appendChild(img);
    }
  }

  function triggerImpactFx(cueNote) {
    if (!cueNote) return;
    if (/巨响|炸开|坠落|撞击|震动|警报|尖啸/.test(cueNote)) {
      const stage = $('stage');
      stage.classList.remove('shake');
      void stage.offsetWidth;
      stage.classList.add('shake');
      const flash = $('fx-flash');
      flash.classList.add('on');
      setTimeout(() => flash.classList.remove('on'), 180);
      audio.cinema('impact_boom');
    } else if (/失真|乱码|故障|白噪音|诡谲/.test(cueNote)) {
      audio.cinema('glitch_hit');
    }
  }

  // =========================================================================
  // Main Render Loop
  // =========================================================================
  function renderCurrent() {
    const node = STORY.nodes[state.nodeId];
    if (!node) return;

    // Reset overlays
    $('title-card-overlay').classList.remove('active');
    $('choices-overlay').classList.remove('active');
    $('ending-overlay').classList.remove('active');
    $('dialogue-wrap').style.display = 'block';

    // Update HUD stats
    const anchorDef = VAR_BY_NAME['Anchor_Minnan'];
    const contamDef = VAR_BY_NAME['Contamination'];
    const anchorVal = anchorDef ? Number(state.vars[anchorDef.id] ?? 100) : 100;
    const contamVal = contamDef ? Number(state.vars[contamDef.id] ?? 0) : 0;

    $('hud-stats').style.display = audio.settings.showHud ? 'flex' : 'none';
    $('val-anchor').textContent = Math.round(anchorVal);
    $('bar-anchor').style.width = `${Math.max(0, Math.min(100, anchorVal))}%`;
    $('val-contam').textContent = Math.round(contamVal);
    $('bar-contam').style.width = `${Math.max(0, Math.min(100, contamVal))}%`;
    $('pill-contam').style.display = contamVal > 0 ? 'flex' : 'none';

    // Contamination visual distortion
    const fxContam = $('fx-contamination');
    fxContam.className = 'fx-contamination';
    if (contamVal >= 70 || state.nodeId.startsWith('END_C')) {
      fxContam.classList.add('lvl2');
    } else if (contamVal >= 35) {
      fxContam.classList.add('lvl1');
    }

    // Chapter Title Card Node
    if (node.type === 'title') {
      $('dialogue-wrap').style.display = 'none';
      $('hud-date').textContent = '';
      $('hud-chapter').textContent = node.label;
      $('hud-beat').textContent = 'CHAPTER';
      const ep = node.titleData?.episode ? `[ EPISODE ${node.titleData.episode} ]` : '';
      const t = node.titleData?.title || node.label;
      $('tc-episode').textContent = ep;
      $('tc-title').textContent = t;
      $('tc-title-g1').textContent = t;
      $('tc-title-g2').textContent = t;
      $('title-card-overlay').classList.add('active');
      audio.cinema('glitch_hit');
      autoSave();
      return;
    }

    // Scene or Ending Node
    const { scene, total } = resolveBeat(node, state.beatIdx);
    setBackground(assetUrl(scene.bgAssetId));
    renderSprites(scene.sprites);
    preloadUpcoming(node, state.beatIdx);

    // Mood & SFX
    const mood = audio.inferMood(state.nodeId, scene.cueNote, scene.dateText, contamVal);
    audio.setMood(mood);
    triggerImpactFx(scene.cueNote);

    // Top HUD
    $('hud-date').textContent = scene.dateText || '';
    $('hud-chapter').textContent = node.label;
    $('hud-beat').textContent = `${state.beatIdx + 1} / ${total}`;

    // Speaker & Avatar
    const speaker = scene.nameplateEnabled && scene.speakerName ? scene.speakerName : '';
    const spEl = $('speaker-name');
    spEl.textContent = speaker;
    spEl.style.color = SPEAKER_COLORS[speaker] || '#e4b668';
    $('cue-badge').textContent = scene.cueNote ? `♪ ${scene.cueNote.slice(0, 38)}` : '';

    const avUrl = speaker && scene.avatarEnabled ? assetUrl(scene.avatarAssetId) : '';
    const avFrame = $('avatar-frame');
    const avImg = $('avatar-img');
    if (avUrl) {
      avImg.src = avUrl;
      avImg.className = scene.avatarSilhouette ? 'silhouette' : '';
      avFrame.classList.add('visible');
    } else {
      avFrame.classList.remove('visible');
    }

    // Typewriter reveal
    const full = interpolate(scene.dialogueText, state.vars);
    state.fullText = full;
    state.revealed = 0;
    clearInterval(state.typingTimer);
    clearTimeout(state.autoTimer);
    $('dialogue-text').textContent = '';
    $('next-caret').classList.remove('visible');

    if (!full.length) {
      finishTyping();
      return;
    }

    const baseSpeed = Math.max(12, (scene.typeSpeed || 30) * audio.settings.textSpeed);
    const ms = Math.max(12, Math.round(1000 / baseSpeed));
    state.typingTimer = setInterval(() => {
      state.revealed++;
      $('dialogue-text').textContent = full.slice(0, state.revealed);
      if (state.revealed % 2 === 1) audio.ui('tick');
      if (state.revealed >= full.length) {
        finishTyping();
      }
    }, ms);
  }

  function finishTyping() {
    clearInterval(state.typingTimer);
    state.revealed = state.fullText.length;
    $('dialogue-text').textContent = state.fullText;
    $('next-caret').classList.add('visible');

    const node = STORY.nodes[state.nodeId];
    if (!node) return;
    const { total } = resolveBeat(node, state.beatIdx);
    const isLastBeat = state.beatIdx >= total - 1;

    // Show choices immediately on final beat if choices exist
    if (isLastBeat && node.choices && node.choices.length > 0) {
      stopModes();
      renderChoices(node);
      return;
    }

    // Auto-advance timer
    if (state.autoMode && !(isLastBeat && node.type === 'ending')) {
      clearTimeout(state.autoTimer);
      state.autoTimer = setTimeout(() => advance(), 1600);
    }
  }

  function renderChoices(node) {
    const box = $('choices-overlay');
    box.innerHTML = '';
    let visibleIdx = 0;
    for (const ch of node.choices) {
      const ok = evalCondObj(ch, state.vars);
      if (!ok && ch.hideWhenLocked) continue;
      visibleIdx++;
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.disabled = !ok;
      btn.innerHTML = `
        <span><span class="choice-idx">[${visibleIdx}]</span>${escapeHtml(interpolate(ch.text, state.vars))}</span>
        ${!ok ? `<span class="choice-lock">🔒 ${escapeHtml(ch.lockedHint || '条件未满足')}</span>` : ''}
      `;
      if (ok) {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          pickChoice(ch);
        });
      }
      box.appendChild(btn);
    }
    box.classList.add('active');
  }

  function pickChoice(ch) {
    audio.ui('choice');
    const nextVars = applyEffects(ch.effects, state.vars);
    pushHistory(ch.text);
    const routed = resolveConditionRoute(ch.targetNodeId, nextVars);
    if (!routed.nodeId) {
      showToast('该分支尚未连接目标节点');
      return;
    }
    state.nodeId = routed.nodeId;
    state.beatIdx = 0;
    state.vars = routed.vars;
    autoSave();
    renderCurrent();
  }

  function pushHistory(choicePicked) {
    const node = STORY.nodes[state.nodeId];
    if (!node) return;
    const { scene } = node.type !== 'title' ? resolveBeat(node, state.beatIdx) : { scene: null };
    state.history.push({
      nodeId: state.nodeId,
      beatIdx: state.beatIdx,
      vars: { ...state.vars },
      speaker: scene?.nameplateEnabled ? scene.speakerName : '',
      text: scene ? interpolate(scene.dialogueText, state.vars) : node.titleData?.title || node.label,
      choicePicked,
    });
    if (state.history.length > 250) state.history.shift();
  }

  function showEndingOverlay(node) {
    stopModes();
    unlockEnding(node.id);
    audio.cinema('impact_boom');
    $('end-code').textContent = node.endingCode || node.id;
    $('end-title').textContent = node.label;
    $('end-summary').textContent = node.endingSummary || '旅程至此告一段落。';

    const statsEl = $('end-stats');
    statsEl.innerHTML = '';
    const showVars = ['Anchor_Minnan', 'Contamination', 'Bond_HA', 'Bond_HC', 'GuiJue_Deals'];
    for (const vname of showVars) {
      const def = VAR_BY_NAME[vname];
      if (!def) continue;
      const chip = document.createElement('div');
      chip.className = 'end-chip';
      chip.textContent = `${def.label}: ${state.vars[def.id]}`;
      statsEl.appendChild(chip);
    }
    $('ending-overlay').classList.add('active');
  }

  function advance() {
    if (state.screen !== 'game' || state.modalOpen) return;
    if (state.uiHidden) {
      toggleHideUi();
      return;
    }
    const node = STORY.nodes[state.nodeId];
    if (!node) return;

    audio.ensure();

    if (node.type === 'title') {
      audio.ui('advance');
      const routed = resolveConditionRoute(node.nextNodeId, state.vars);
      if (routed.nodeId) {
        state.nodeId = routed.nodeId;
        state.beatIdx = 0;
        state.vars = routed.vars;
        renderCurrent();
      }
      return;
    }

    // If still typing, reveal full line immediately
    if (state.revealed < state.fullText.length) {
      finishTyping();
      return;
    }

    const { total } = resolveBeat(node, state.beatIdx);
    if (state.beatIdx < total - 1) {
      audio.ui('advance');
      pushHistory();
      state.beatIdx++;
      renderCurrent();
      return;
    }

    // Final beat of node
    if (node.choices && node.choices.length > 0) {
      if (!$('choices-overlay').classList.contains('active')) renderChoices(node);
      return;
    }

    if (node.type === 'ending') {
      showEndingOverlay(node);
      return;
    }

    if (node.nextNodeId) {
      audio.ui('advance');
      pushHistory();
      const routed = resolveConditionRoute(node.nextNodeId, state.vars);
      if (routed.nodeId) {
        state.nodeId = routed.nodeId;
        state.beatIdx = 0;
        state.vars = routed.vars;
        autoSave();
        renderCurrent();
      }
    }
  }

  function stepBack() {
    if (!state.history.length) { showToast('已在起点'); return; }
    stopModes();
    const prev = state.history.pop();
    state.nodeId = prev.nodeId;
    state.beatIdx = prev.beatIdx;
    state.vars = prev.vars;
    audio.ui('advance');
    renderCurrent();
  }

  function toggleAuto() {
    state.autoMode = !state.autoMode;
    if (state.autoMode) state.skipMode = false;
    $('btn-auto').classList.toggle('active', state.autoMode);
    $('btn-skip').classList.remove('active');
    clearTimeout(state.skipTimer);
    if (state.autoMode && state.revealed >= state.fullText.length) {
      state.autoTimer = setTimeout(() => advance(), 900);
    }
  }

  function toggleSkip() {
    state.skipMode = !state.skipMode;
    if (state.skipMode) state.autoMode = false;
    $('btn-skip').classList.toggle('active', state.skipMode);
    $('btn-auto').classList.remove('active');
    clearTimeout(state.autoTimer);
    if (state.skipMode) runSkipTick();
  }

  function runSkipTick() {
    if (!state.skipMode || state.screen !== 'game' || state.modalOpen) return;
    const node = STORY.nodes[state.nodeId];
    if (!node) return;
    if ($('choices-overlay').classList.contains('active') || $('ending-overlay').classList.contains('active')) {
      stopModes();
      return;
    }
    advance();
    state.skipTimer = setTimeout(runSkipTick, 95);
  }

  function toggleHideUi() {
    state.uiHidden = !state.uiHidden;
    $('stage').classList.toggle('ui-hidden', state.uiHidden);
  }

  function toggleMute() {
    audio.settings.muted = !audio.settings.muted;
    audio.saveSettings();
    $('btn-mute').textContent = audio.settings.muted ? '已静音' : '声音';
    $('btn-mute').classList.toggle('active', audio.settings.muted);
    showToast(audio.settings.muted ? '已静音' : '已开启声音');
  }

  function startNewGame(startNodeId) {
    audio.ensure();
    audio.ui('choice');
    stopModes();
    const base = initVars();
    const routed = resolveConditionRoute(startNodeId || STORY.startNodeId, base);
    state.nodeId = routed.nodeId;
    state.beatIdx = 0;
    state.vars = routed.vars;
    state.history = [];
    state.uiHidden = false;
    $('stage').classList.remove('ui-hidden');
    showScreen('game');
    renderCurrent();
  }

  // =========================================================================
  // Modals: Save / Load / Backlog / Chapters / Ending Gallery / Settings
  // =========================================================================
  function openModal(title, renderFn) {
    stopModes();
    state.modalOpen = true;
    $('modal-title').textContent = title;
    const body = $('modal-body');
    body.innerHTML = '';
    renderFn(body);
    $('modal-backdrop').classList.add('open');
  }

  function closeModal() {
    state.modalOpen = false;
    $('modal-backdrop').classList.remove('open');
  }

  function openSaveLoadModal(mode) {
    openModal(mode === 'save' ? '保存进度' : '读取存档', (body) => {
      const grid = document.createElement('div');
      grid.className = 'slot-grid';
      const slots = getSlots();

      if (mode === 'load') {
        const autoRaw = localStorage.getItem(AUTOSAVE_KEY);
        if (autoRaw) {
          const auto = JSON.parse(autoRaw);
          const card = document.createElement('div');
          card.className = 'slot-card';
          card.innerHTML = `
            <div class="slot-title"><span>自动存档</span><span>${formatTime(auto.savedAt)}</span></div>
            <div class="slot-meta">${escapeHtml(auto.dateText || auto.label)}</div>
            <div class="slot-preview">${escapeHtml(auto.preview || '…')}</div>
          `;
          card.onclick = () => { closeModal(); loadPayload(auto); };
          grid.appendChild(card);
        }
      }

      for (let i = 1; i <= 6; i++) {
        const s = slots[i];
        const card = document.createElement('div');
        card.className = 'slot-card';
        card.innerHTML = s
          ? `
            <div class="slot-title"><span>存档位 #${i}</span><span>${formatTime(s.savedAt)}</span></div>
            <div class="slot-meta">${escapeHtml(s.dateText || s.label)}</div>
            <div class="slot-preview">${escapeHtml(s.preview || '…')}</div>
          `
          : `
            <div class="slot-title"><span>存档位 #${i}</span><span>空</span></div>
            <div class="slot-meta">${mode === 'save' ? '点击保存当前进度' : '暂无存档'}</div>
          `;
        card.onclick = () => {
          if (mode === 'save') {
            saveToSlot(i);
            closeModal();
          } else if (s) {
            closeModal();
            loadPayload(s);
          }
        };
        grid.appendChild(card);
      }
      body.appendChild(grid);
    });
  }

  function openBacklogModal() {
    openModal('对话日志', (body) => {
      if (!state.history.length) {
        body.innerHTML = '<div style="color:var(--muted);padding:20px;text-align:center">暂无历史记录</div>';
        return;
      }
      state.history.slice(-80).reverse().forEach((h, revIdx) => {
        const origIdx = state.history.length - 1 - revIdx;
        const item = document.createElement('div');
        item.className = 'log-item';
        item.innerHTML = `
          ${h.speaker ? `<div class="log-speaker">${escapeHtml(h.speaker)}</div>` : ''}
          <div class="log-text">${escapeHtml(h.text || '')}</div>
          ${h.choicePicked ? `<div class="log-choice">▸ 选择：${escapeHtml(h.choicePicked)}</div>` : ''}
        `;
        item.style.cursor = 'pointer';
        item.title = '点击回溯到此处';
        item.onclick = () => {
          state.history = state.history.slice(0, origIdx);
          state.nodeId = h.nodeId;
          state.beatIdx = h.beatIdx;
          state.vars = { ...h.vars };
          closeModal();
          renderCurrent();
        };
        body.appendChild(item);
      });
    });
  }

  function openChaptersModal() {
    openModal('章节直达', (body) => {
      const grid = document.createElement('div');
      grid.className = 'chapter-grid';
      for (const ch of CHAPTERS) {
        if (!STORY.nodes[ch.id]) continue;
        const card = document.createElement('div');
        card.className = 'chapter-card';
        card.innerHTML = `
          <div class="slot-title"><span>${escapeHtml(ch.name)}</span><span>${ch.code}</span></div>
          <div class="slot-meta">${escapeHtml(ch.desc)}</div>
        `;
        card.onclick = () => {
          closeModal();
          startNewGame(ch.id);
        };
        grid.appendChild(card);
      }
      body.appendChild(grid);
    });
  }

  function openGalleryModal() {
    const unlocked = getUnlockedEndings();
    openModal(`结局图鉴 (${unlocked.length} / ${ENDING_META.length})`, (body) => {
      const grid = document.createElement('div');
      grid.className = 'gallery-grid';
      for (const e of ENDING_META) {
        const isUnlocked = unlocked.includes(e.id);
        const cgUrl = assetUrl(e.cgAsset);
        const card = document.createElement('div');
        card.className = 'gallery-card' + (isUnlocked ? '' : ' locked');
        card.innerHTML = `
          ${cgUrl ? `<img src="${cgUrl}" alt="" />` : ''}
          <div class="slot-title">
            <span>${escapeHtml(e.code)}</span>
            <span>${isUnlocked ? '★ 已解锁' : '🔒 未解锁'}</span>
          </div>
          <div class="slot-meta">${escapeHtml(isUnlocked ? e.title : '解锁提示：' + e.hint)}</div>
        `;
        grid.appendChild(card);
      }
      body.appendChild(grid);
    });
  }

  function openSettingsModal() {
    openModal('音频与显示设置', (body) => {
      const rows = [
        { label: '主音量', key: 'masterVolume', min: 0, max: 1, step: 0.05 },
        { label: '背景音乐 / 环境音', key: 'bgmVolume', min: 0, max: 1, step: 0.05 },
        { label: '音效与界面提示音', key: 'sfxVolume', min: 0, max: 1, step: 0.05 },
        { label: '文字打字机速度', key: 'textSpeed', min: 0.5, max: 2.5, step: 0.1 },
      ];
      for (const r of rows) {
        const row = document.createElement('div');
        row.className = 'setting-row';
        const val = audio.settings[r.key];
        row.innerHTML = `
          <label>${r.label}</label>
          <div style="display:flex;align-items:center;gap:10px">
            <input type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${val}" />
            <span style="font-family:var(--mono);width:42px;text-align:right">${Math.round(val * 100)}%</span>
          </div>
        `;
        const inp = row.querySelector('input');
        const sp = row.querySelector('span');
        inp.oninput = () => {
          const v = Number(inp.value);
          audio.settings[r.key] = v;
          sp.textContent = `${Math.round(v * 100)}%`;
          audio.saveSettings();
        };
        body.appendChild(row);
      }

      const toggles = [
        { label: '打字机按键微音', key: 'typewriterSfx' },
        { label: '显示右上角锚点与污染度状态栏', key: 'showHud' },
      ];
      for (const t of toggles) {
        const row = document.createElement('div');
        row.className = 'setting-row';
        row.innerHTML = `
          <label>${t.label}</label>
          <input type="checkbox" ${audio.settings[t.key] ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--gold)" />
        `;
        const chk = row.querySelector('input');
        chk.onchange = () => {
          audio.settings[t.key] = chk.checked;
          audio.saveSettings();
          if (state.screen === 'game') {
            $('hud-stats').style.display = audio.settings.showHud ? 'flex' : 'none';
          }
        };
        body.appendChild(row);
      }
    });
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  // =========================================================================
  // Title Screen Snow/Ember Particles & Key-Art Slideshow
  // =========================================================================
  function initTitleVisuals() {
    const bgs = [
      assetUrl('local:sc_P03_01_wide_site'),
      assetUrl('local:sc_END_D_E04_wide_harbin_aurora_sky'),
      assetUrl('local:sc_END_B_05_cg_southbound_train'),
    ].filter(Boolean);
    let idx = 0;
    const bgA = $('title-bg-a');
    const bgB = $('title-bg-b');
    let useA = true;
    if (bgs.length) {
      bgA.style.backgroundImage = `url("${bgs[0]}")`;
      bgA.classList.add('visible');
      if (bgs.length > 1) {
        setInterval(() => {
          if (state.screen !== 'title') return;
          idx = (idx + 1) % bgs.length;
          const next = useA ? bgB : bgA;
          const prev = useA ? bgA : bgB;
          next.style.backgroundImage = `url("${bgs[idx]}")`;
          next.classList.add('visible');
          prev.classList.remove('visible');
          useA = !useA;
        }, 9000);
      }
    }

    const canvas = $('title-particles');
    const ctx = canvas.getContext('2d');
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 68 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 1 + Math.random() * 2.4,
      vx: -0.35 - Math.random() * 0.55,
      vy: 0.45 + Math.random() * 1.1,
      warm: Math.random() < 0.22,
      alpha: 0.25 + Math.random() * 0.55,
    }));

    function tick() {
      if (state.screen === 'title') {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > canvas.height + 6) { p.y = -6; p.x = Math.random() * canvas.width; }
          if (p.x < -6) p.x = canvas.width + 6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = p.warm
            ? `rgba(228, 182, 104, ${p.alpha})`
            : `rgba(210, 232, 248, ${p.alpha})`;
          ctx.fill();
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function updateTitleBadges() {
    const unlocked = getUnlockedEndings();
    $('title-ending-badge').textContent = `已解锁结局：${unlocked.length} / ${ENDING_META.length}`;
    const autoRaw = localStorage.getItem(AUTOSAVE_KEY);
    const contBtn = $('btn-title-continue');
    if (autoRaw) {
      try {
        const auto = JSON.parse(autoRaw);
        contBtn.style.display = 'flex';
        $('continue-sub').textContent = (auto.dateText || auto.label || 'CONTINUE').slice(0, 14);
      } catch {
        contBtn.style.display = 'none';
      }
    } else {
      contBtn.style.display = 'none';
    }
  }

  // =========================================================================
  // Event Wiring
  // =========================================================================
  function bindEvents() {
    $('btn-title-new').onclick = () => startNewGame();
    $('btn-title-continue').onclick = () => {
      try {
        const raw = localStorage.getItem(AUTOSAVE_KEY);
        if (raw) loadPayload(JSON.parse(raw));
      } catch {}
    };
    $('btn-title-load').onclick = () => openSaveLoadModal('load');
    $('btn-title-chapters').onclick = () => openChaptersModal();
    $('btn-title-gallery').onclick = () => openGalleryModal();
    $('btn-title-settings').onclick = () => openSettingsModal();

    $('stage').addEventListener('click', (e) => {
      if (e.target.closest('button') || e.target.closest('.action-bar') || e.target.closest('.ending-card')) return;
      advance();
    });

    $('btn-back').onclick = (e) => { e.stopPropagation(); stepBack(); };
    $('btn-log').onclick = (e) => { e.stopPropagation(); openBacklogModal(); };
    $('btn-auto').onclick = (e) => { e.stopPropagation(); toggleAuto(); };
    $('btn-skip').onclick = (e) => { e.stopPropagation(); toggleSkip(); };
    $('btn-hide').onclick = (e) => { e.stopPropagation(); toggleHideUi(); };
    $('btn-save').onclick = (e) => { e.stopPropagation(); openSaveLoadModal('save'); };
    $('btn-load').onclick = (e) => { e.stopPropagation(); openSaveLoadModal('load'); };
    $('btn-qsave').onclick = (e) => { e.stopPropagation(); quickSave(); };
    $('btn-qload').onclick = (e) => { e.stopPropagation(); quickLoad(); };
    $('btn-mute').onclick = (e) => { e.stopPropagation(); toggleMute(); };
    $('btn-settings').onclick = (e) => { e.stopPropagation(); openSettingsModal(); };
    $('btn-home').onclick = (e) => { e.stopPropagation(); autoSave(); showScreen('title'); };
    $('btn-full').onclick = (e) => {
      e.stopPropagation();
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    };

    $('btn-end-gallery').onclick = () => openGalleryModal();
    $('btn-end-title').onclick = () => showScreen('title');
    $('btn-end-restart').onclick = () => startNewGame();

    $('modal-close').onclick = () => closeModal();
    $('modal-backdrop').onclick = (e) => {
      if (e.target === $('modal-backdrop')) closeModal();
    };

    window.addEventListener('keydown', (e) => {
      if (state.modalOpen) {
        if (e.key === 'Escape') closeModal();
        return;
      }
      if (state.screen !== 'game') return;

      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault();
        advance();
      } else if (e.key === 'Backspace' || e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBack();
      } else if (e.key.toLowerCase() === 'l') {
        openBacklogModal();
      } else if (e.key.toLowerCase() === 'a') {
        toggleAuto();
      } else if (e.key.toLowerCase() === 's') {
        toggleSkip();
      } else if (e.key.toLowerCase() === 'h') {
        toggleHideUi();
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
        else document.exitFullscreen?.().catch(() => {});
      } else if (e.key === 'F5') {
        e.preventDefault();
        quickSave();
      } else if (e.key === 'F9') {
        e.preventDefault();
        quickLoad();
      } else if (e.key === 'Escape') {
        if (state.uiHidden) toggleHideUi();
        else { autoSave(); showScreen('title'); }
      } else if (e.key >= '1' && e.key <= '9' && $('choices-overlay').classList.contains('active')) {
        const btns = Array.from($('choices-overlay').querySelectorAll('button:not(:disabled)'));
        const idx = Number(e.key) - 1;
        if (btns[idx]) btns[idx].click();
      }
    });
  }

  // =========================================================================
  // Boot
  // =========================================================================
  async function boot() {
    try {
      $('loading-fill').style.width = '55%';
      const resp = await fetch('data/story.json');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      STORY = await resp.json();
      VAR_BY_ID = Object.fromEntries(STORY.variables.map((v) => [v.id, v]));
      VAR_BY_NAME = Object.fromEntries(STORY.variables.map((v) => [v.name, v]));
      $('loading-fill').style.width = '100%';
      $('loading-status').textContent = `已载入 ${Object.keys(STORY.nodes).length} 个剧情节点与 ${Object.keys(STORY.assets).length} 项视觉素材`;

      bindEvents();
      initTitleVisuals();
      updateTitleBadges();
      $('btn-mute').textContent = audio.settings.muted ? '已静音' : '声音';
      $('btn-mute').classList.toggle('active', audio.settings.muted);

      setTimeout(() => showScreen('title'), 320);
    } catch (err) {
      $('loading-status').textContent = `载入失败：${err.message}（请双击 Start_Game.bat 通过本地服务器运行）`;
    }
  }

  boot();
})();
