/**
 * 효과음. 파일 없이 Web Audio로 8비트풍 소리를 합성한다.
 * 브라우저 규칙상 첫 클릭·키 입력 뒤부터 소리가 난다.
 */

export type Sfx =
  | 'click'
  | 'move'
  | 'confirm'
  | 'denied'
  | 'type'
  | 'boot'
  | 'part'
  | 'day'
  | 'radioOn'
  | 'radioOff'
  | 'radioRx'
  | 'radioSend'
  | 'talk'
  | 'levelUp'
  | 'record'
  | 'sleep'
  | 'wake'
  | 'page'
  | 'hit'
  | 'cutin';

const KEY = 'ias:sound2';
/** 전체 크기 */
const GAIN = 1.1;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
/** 배경음 크기 (효과음 대비) */
const MUSIC_GAIN = 0.55;
let settings = load();
const listeners = new Set<() => void>();

function load(): { on: boolean; volume: number; music: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (typeof v?.on === 'boolean' && typeof v?.volume === 'number') return { music: true, ...v };
  } catch {
    /* 저장소를 못 쓰면 기본값 */
  }
  return { on: true, volume: 0.7, music: true };
}

export function soundSettings() {
  return settings;
}
export function setSound(next: Partial<typeof settings>) {
  settings = { ...settings, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* 무시 */
  }
  if (master) master.gain.value = settings.volume * GAIN;
  if (musicBus) musicBus.gain.value = settings.volume * MUSIC_GAIN;
  listeners.forEach((f) => f());
}
export function onSoundChange(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

function audio(): AudioContext | null {
  if (!settings.on) return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = settings.volume * GAIN;
      // 소리를 키워도 찢어지지 않게 눌러 준다
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      master.connect(comp).connect(ctx.destination);
      musicBus = ctx.createGain();
      musicBus.gain.value = settings.volume * MUSIC_GAIN;
      musicBus.connect(comp);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** 배경음용: 소리가 켜져 있으면 오디오와 배경음 출력 */
export function musicOut(): { c: AudioContext; out: GainNode } | null {
  if (!settings.music) return null;
  const c = audio();
  return c && musicBus ? { c, out: musicBus } : null;
}

/** 첫 입력 때 소리를 깨워 둔다 */
export function unlockAudio() {
  const once = () => {
    audio();
    window.removeEventListener('pointerdown', once);
    window.removeEventListener('keydown', once);
  };
  window.addEventListener('pointerdown', once);
  window.addEventListener('keydown', once);
}

type Wave = OscillatorType;

/** 음 하나: 파형, 시작·끝 주파수, 길이(초), 시작 지연, 음량 */
function tone(c: AudioContext, wave: Wave, f0: number, f1: number, dur: number, at = 0, vol = 0.5) {
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.004);
  g.gain.setValueAtTime(vol, t + dur * 0.6);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** 잡음: 무전 지지직. band가 있으면 그 대역만 남긴다 */
function noise(c: AudioContext, dur: number, at = 0, vol = 0.3, band?: number, crush = 1) {
  const t = c.currentTime + at;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let hold = 0;
  for (let i = 0; i < len; i++) {
    if (i % crush === 0) hold = Math.random() * 2 - 1;
    // 지지직: 군데군데 끊긴다
    d[i] = Math.sin(i / 900) > -0.2 ? hold : hold * 0.15;
  }
  const s = c.createBufferSource();
  s.buffer = buf;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.linearRampToValueAtTime(0, t + dur);
  let node: AudioNode = s;
  if (band) {
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = band;
    f.Q.value = 1.2;
    node.connect(f);
    node = f;
  }
  node.connect(g).connect(master!);
  s.start(t);
  s.stop(t + dur + 0.02);
}

/** 짧은 잡음 딸깍: 금속이 맞물리는 소리의 '딸깍' 부분 */
function tick(c: AudioContext, band: number, at = 0, vol = 0.3, dur = 0.018) {
  const t = c.currentTime + at;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = band;
  f.Q.value = 1.6;
  const g = c.createGain();
  g.gain.value = vol * 2.2;
  s.connect(f).connect(g).connect(master!);
  s.start(t);
}

/** 낮게 떨어지는 쿵: 소리에 무게를 준다 */
function thump(c: AudioContext, f0: number, f1: number, dur: number, at = 0, vol = 0.35) {
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  // 노트북·폰 스피커에서도 들리게 한 단계 올려 낸다
  o.type = 'triangle';
  o.frequency.setValueAtTime(f0 * 1.7, t);
  o.frequency.exponentialRampToValueAtTime(f1 * 1.7, t + dur);
  g.gain.setValueAtTime(vol * 1.6, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** 종이가 스치는 소리: 잡음의 대역을 쓸어 내린다 */
function swish(c: AudioContext, dur: number, from: number, to: number, at = 0, vol = 0.25) {
  const t = c.currentTime + at;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 0.9;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol * 1.8, t + dur * 0.3);
  g.gain.linearRampToValueAtTime(0, t + dur);
  s.connect(f).connect(g).connect(master!);
  s.start(t);
}

/** 철컥: 짧은 딸깍 + 한 박자 뒤 낮은 딸깍과 쿵 */
function chunk(c: AudioContext, at = 0, vol = 1) {
  tick(c, 1700, at, 0.28 * vol, 0.012);
  tick(c, 650, at + 0.045, 0.45 * vol, 0.03);
  thump(c, 130, 55, 0.09, at + 0.045, 0.35 * vol);
}

let lastAt: Partial<Record<Sfx, number>> = {};

export function play(name: Sfx) {
  const c = audio();
  if (!c || !master) return;
  // 같은 소리가 한꺼번에 겹치지 않게
  const now = performance.now();
  if (now - (lastAt[name] ?? 0) < 40) return;
  lastAt = { ...lastAt, [name]: now };

  switch (name) {
    case 'click':
      tick(c, 1100, 0, 0.3, 0.012);
      thump(c, 160, 90, 0.03, 0, 0.15);
      break;
    case 'move':
      // 조준경 돌리는 작은 철컥
      tick(c, 1400, 0, 0.22, 0.01);
      tick(c, 750, 0.03, 0.3, 0.018);
      thump(c, 110, 70, 0.045, 0.03, 0.18);
      break;
    case 'confirm':
      chunk(c);
      break;
    case 'hit':
      // 둔탁한 타격
      noise(c, 0.08, 0, 0.5, 900);
      thump(c, 150, 45, 0.16, 0, 0.55);
      tick(c, 500, 0.02, 0.35, 0.03);
      break;
    case 'cutin':
      // 장전 → 휙 → 쾅
      chunk(c, 0, 1.1);
      swish(c, 0.28, 400, 2400, 0.12, 0.3);
      thump(c, 120, 40, 0.3, 0.38, 0.6);
      noise(c, 0.18, 0.38, 0.45, 700);
      break;
    case 'denied':
      thump(c, 85, 60, 0.09, 0, 0.4);
      tick(c, 350, 0, 0.3, 0.04);
      thump(c, 85, 60, 0.09, 0.12, 0.4);
      break;
    case 'type':
      tick(c, 1300 + Math.random() * 500, 0, 0.18, 0.01);
      break;
    case 'page':
      swish(c, 0.14, 2600, 700, 0, 0.22);
      tick(c, 500, 0.11, 0.15, 0.02);
      break;
    case 'boot':
      tone(c, 'sawtooth', 110, 440, 0.35, 0, 0.18);
      tone(c, 'square', 523, 523, 0.08, 0.4, 0.2);
      tone(c, 'square', 659, 659, 0.08, 0.5, 0.2);
      tone(c, 'square', 1047, 1047, 0.18, 0.6, 0.2);
      break;
    case 'part':
      chunk(c);
      thump(c, 82, 50, 0.35, 0.08, 0.3);
      break;
    case 'day':
      chunk(c);
      [147, 196, 220].forEach((f, i) => tone(c, 'triangle', f, f, 0.12, 0.15 + i * 0.14, 0.3));
      tone(c, 'triangle', 294, 294, 0.4, 0.57, 0.3);
      break;
    case 'radioOn':
      tick(c, 900, 0, 0.35, 0.02);
      noise(c, 0.2, 0.02, 0.18, 1000, 4);
      break;
    case 'radioOff':
      noise(c, 0.08, 0, 0.15, 1000, 4);
      tick(c, 600, 0.08, 0.35, 0.025);
      break;
    case 'radioRx':
      tone(c, 'triangle', 330, 330, 0.05, 0, 0.25);
      tone(c, 'triangle', 330, 330, 0.05, 0.09, 0.25);
      noise(c, 0.45, 0.15, 0.16, 1000, 5);
      break;
    case 'radioSend':
      tick(c, 800, 0, 0.35, 0.02);
      noise(c, 0.12, 0.02, 0.15, 1100, 4);
      tick(c, 600, 0.14, 0.25, 0.02);
      break;
    case 'talk':
      thump(c, 240, 190, 0.05, 0, 0.25);
      tick(c, 1000, 0, 0.1, 0.01);
      break;
    case 'record':
      swish(c, 0.16, 2400, 800, 0, 0.2);
      tone(c, 'triangle', 262, 262, 0.08, 0.14, 0.28);
      tone(c, 'triangle', 392, 392, 0.2, 0.23, 0.28);
      break;
    case 'levelUp':
      chunk(c);
      [196, 262, 330].forEach((f, i) => tone(c, 'triangle', f, f, 0.09, 0.12 + i * 0.09, 0.3));
      tone(c, 'triangle', 392, 392, 0.45, 0.39, 0.3);
      break;
    case 'sleep':
      tone(c, 'triangle', 262, 196, 0.3, 0, 0.28);
      tone(c, 'triangle', 196, 131, 0.5, 0.3, 0.24);
      break;
    case 'wake':
      tone(c, 'triangle', 196, 262, 0.15, 0, 0.28);
      break;
  }
}
