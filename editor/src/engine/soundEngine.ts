/**
 * Hybrid Audio Engine for 《方蓝：刺桐雨与冰城初雪》
 * Combines real licensed/produced audio files (BGM + cinema SFX) with
 * procedural Web Audio API atmospheric soundscapes (Quanzhou coast, Harbin snow,
 * Abyss oceanarium, Lockdown suspense, Contamination distortion) and crisp UI SFX.
 */

export type AudioMood =
  | 'silent'
  | 'quanzhou'
  | 'harbin'
  | 'abyss'
  | 'suspense'
  | 'contamination'
  | 'climax';

export interface AudioSettings {
  muted: boolean;
  masterVolume: number; // 0..1
  bgmVolume: number; // 0..1
  sfxVolume: number; // 0..1
  typewriterSfx: boolean;
}

const STORAGE_KEY = 'fanglan_audio_settings_v1';

const DEFAULT_SETTINGS: AudioSettings = {
  muted: false,
  masterVolume: 0.85,
  bgmVolume: 0.65,
  sfxVolume: 0.75,
  typewriterSfx: true,
};

export function inferAudioMood(
  nodeId: string,
  cueNote?: string,
  dateText?: string,
  contamination = 0
): AudioMood {
  const cue = (cueNote || '').toLowerCase();
  const dt = (dateText || '').toLowerCase();
  const nid = (nodeId || '').toUpperCase();

  if (nid.startsWith('END_D_05') || nid.startsWith('END_B_05') || nid.startsWith('END_A_04')) {
    return 'quanzhou';
  }
  if (nid.startsWith('END_C_')) {
    return 'contamination';
  }
  if (nid.startsWith('A5_') || nid.startsWith('END_') || nid === 'CHOICE_BD_SPLIT') {
    return 'climax';
  }
  if (contamination >= 55 || cue.includes('刺耳') || cue.includes('失真') || cue.includes('酸味') || cue.includes('方向')) {
    return 'contamination';
  }
  if (nid.startsWith('P_01') || dt.includes('泉州') || cue.includes('南音') || cue.includes('蝉鸣')) {
    return 'quanzhou';
  }
  if (nid.startsWith('A3_') || cue.includes('封控') || cue.includes('心跳') || cue.includes('脚步') || cue.includes('诡异')) {
    return 'suspense';
  }
  if (
    nid.startsWith('A1_') ||
    nid.startsWith('A4_') ||
    dt.includes('前海') ||
    dt.includes('1037') ||
    cue.includes('水泵') ||
    cue.includes('海豚') ||
    cue.includes('水声')
  ) {
    return 'abyss';
  }
  if (nid.startsWith('P_02') || nid.startsWith('P_03') || nid.startsWith('A2_') || dt.includes('哈尔滨') || cue.includes('风雪')) {
    return 'harbin';
  }
  return 'harbin';
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private settings: AudioSettings = { ...DEFAULT_SETTINGS };
  private currentMood: AudioMood = 'silent';
  private activeNodes: AudioNode[] = [];
  private activeTimers: number[] = [];
  private climaxAudio: HTMLAudioElement | null = null;
  private basePath = '/media/game/audio';
  private lastTickTime = 0;

  constructor() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {
      // ignore
    }
  }

  setBasePath(path: string) {
    this.basePath = path.replace(/\/+$/, '');
  }

  getSettings(): AudioSettings {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<AudioSettings>) {
    this.settings = { ...this.settings, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
    this.applyGains();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyGains();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensureContext();
  }

  private applyGains() {
    const m = this.settings.muted ? 0 : this.settings.masterVolume;
    const now = this.ctx?.currentTime ?? 0;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(m, now, 0.08);
    }
    if (this.bgmGain) {
      this.bgmGain.gain.setTargetAtTime(this.settings.bgmVolume, now, 0.08);
    }
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.05);
    }
    if (this.climaxAudio) {
      this.climaxAudio.volume = Math.max(0, Math.min(1, m * this.settings.bgmVolume * 0.55));
    }
  }

  stopMood() {
    for (const id of this.activeTimers) {
      window.clearInterval(id);
    }
    this.activeTimers = [];
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeNodes = [];
    if (this.climaxAudio) {
      this.climaxAudio.pause();
      this.climaxAudio.currentTime = 0;
    }
    this.currentMood = 'silent';
  }

  setMood(mood: AudioMood) {
    if (mood === this.currentMood) return;
    this.stopMood();
    this.currentMood = mood;
    if (mood === 'silent') return;

    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain) return;

    if (mood === 'climax') {
      try {
        if (!this.climaxAudio) {
          this.climaxAudio = new Audio(`${this.basePath}/bgm_epic_90s.mp3`);
          this.climaxAudio.loop = true;
        }
        this.applyGains();
        this.climaxAudio.play().catch(() => {});
      } catch {
        // fallback to suspense pad
      }
      return;
    }

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.001, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.8);
    bus.connect(this.bgmGain);
    this.activeNodes.push(bus);

    if (mood === 'quanzhou') {
      // Warm coastal drone + gentle pentatonic pluck
      this.spawnDrone(ctx, bus, 130.81, 'sine', 0.08);
      this.spawnDrone(ctx, bus, 196.0, 'triangle', 0.04);
      this.spawnFilteredNoise(ctx, bus, 420, 0.7, 0.025);
      const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
      const timer = window.setInterval(() => {
        if (this.currentMood !== 'quanzhou' || this.settings.muted) return;
        const freq = scale[Math.floor(Math.random() * scale.length)];
        this.playPluck(ctx, bus, freq, 0.045, 2.4);
      }, 2800);
      this.activeTimers.push(timer);
    } else if (mood === 'harbin') {
      // Cold howling snow wind + sparse minor chimes
      this.spawnFilteredNoise(ctx, bus, 680, 3.2, 0.045);
      this.spawnDrone(ctx, bus, 110.0, 'sine', 0.06);
      const notes = [220.0, 261.63, 329.63, 392.0, 493.88];
      const timer = window.setInterval(() => {
        if (this.currentMood !== 'harbin' || this.settings.muted) return;
        const freq = notes[Math.floor(Math.random() * notes.length)];
        this.playPluck(ctx, bus, freq, 0.035, 3.2);
      }, 3600);
      this.activeTimers.push(timer);
    } else if (mood === 'abyss') {
      // Deep underwater oceanarium sub-bass + distant sonar
      this.spawnDrone(ctx, bus, 55.0, 'sine', 0.14);
      this.spawnDrone(ctx, bus, 82.41, 'triangle', 0.04);
      this.spawnFilteredNoise(ctx, bus, 240, 1.5, 0.035);
      const timer = window.setInterval(() => {
        if (this.currentMood !== 'abyss' || this.settings.muted) return;
        this.playPluck(ctx, bus, 622.25, 0.025, 3.5);
      }, 5200);
      this.activeTimers.push(timer);
    } else if (mood === 'suspense') {
      // Dark tense drone + subtle heartbeat pulse
      this.spawnDrone(ctx, bus, 65.41, 'sawtooth', 0.035, 160);
      this.spawnDrone(ctx, bus, 69.3, 'sine', 0.06);
      const timer = window.setInterval(() => {
        if (this.currentMood !== 'suspense' || this.settings.muted) return;
        this.playHeartbeat(ctx, bus);
      }, 2200);
      this.activeTimers.push(timer);
    } else if (mood === 'contamination') {
      // Eerie dissonant shimmer + static crackle
      this.spawnDrone(ctx, bus, 58.27, 'sawtooth', 0.045, 220);
      this.spawnDrone(ctx, bus, 61.74, 'triangle', 0.05);
      this.spawnFilteredNoise(ctx, bus, 1400, 4.0, 0.025);
    }
  }

  private spawnDrone(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    type: OscillatorType,
    gainVal: number,
    lowpassFreq?: number
  ) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gainVal;
    if (lowpassFreq) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpassFreq;
      osc.connect(f);
      f.connect(g);
      this.activeNodes.push(f);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start();
    this.activeNodes.push(osc, g);
  }

  private spawnFilteredNoise(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    q: number,
    gainVal: number
  ) {
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gainVal;
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start();
    this.activeNodes.push(src, filter, g);
  }

  private playPluck(ctx: AudioContext, dest: AudioNode, freq: number, vol: number, dur: number) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  private playHeartbeat(ctx: AudioContext, dest: AudioNode) {
    const now = ctx.currentTime;
    [0, 0.24].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.12 : 0.08, now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(g);
      g.connect(dest);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    });
  }

  playUi(kind: 'tick' | 'advance' | 'choice' | 'hover' | 'save') {
    if (this.settings.muted) return;
    if (kind === 'tick' && !this.settings.typewriterSfx) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    if (kind === 'tick') {
      if (now - this.lastTickTime < 0.048) return;
      this.lastTickTime = now;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520 + Math.random() * 110, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.022, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.03);
      return;
    }

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    if (kind === 'advance') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.05);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    } else if (kind === 'hover') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      g.gain.setValueAtTime(0.03, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    } else if (kind === 'choice') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.12);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.07);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    }
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playCinemaSfx(name: 'glitch_hit' | 'impact_boom' | 'cinematic_whoosh' | 'trailer_riser') {
    if (this.settings.muted) return;
    try {
      const a = new Audio(`${this.basePath}/${name}.wav`);
      a.volume = Math.max(0, Math.min(1, this.settings.masterVolume * this.settings.sfxVolume * 0.65));
      a.play().catch(() => {});
    } catch {
      // ignore
    }
  }
}

export const soundEngine = new SoundEngine();
