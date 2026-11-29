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
  | 'page';

const KEY = 'ias:sound';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let settings = load();
const listeners = new Set<() => void>();

function load(): { on: boolean; volume: number } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (typeof v?.on === 'boolean' && typeof v?.volume === 'number') return v;
  } catch {
    /* 저장소를 못 쓰면 기본값 */
  }
  return { on: true, volume: 0.5 };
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
  if (master) master.gain.value = settings.volume * 0.35;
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
      master.gain.value = settings.volume * 0.35;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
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
      tone(c, 'square', 1200, 900, 0.03, 0, 0.18);
      break;
    case 'move':
      tone(c, 'square', 660, 880, 0.05, 0, 0.2);
      break;
    case 'page':
      tone(c, 'triangle', 520, 700, 0.05, 0, 0.3);
      noise(c, 0.04, 0, 0.06, 3000);
      break;
    case 'confirm':
      tone(c, 'square', 784, 784, 0.06, 0, 0.22);
      tone(c, 'square', 1175, 1175, 0.09, 0.06, 0.22);
      break;
    case 'denied':
      tone(c, 'square', 220, 160, 0.12, 0, 0.25);
      tone(c, 'square', 220, 160, 0.12, 0.14, 0.25);
      break;
    case 'type':
      tone(c, 'square', 1800 + Math.random() * 400, 1600, 0.018, 0, 0.12);
      break;
    case 'boot':
      tone(c, 'sawtooth', 110, 440, 0.35, 0, 0.18);
      tone(c, 'square', 523, 523, 0.08, 0.4, 0.2);
      tone(c, 'square', 659, 659, 0.08, 0.5, 0.2);
      tone(c, 'square', 1047, 1047, 0.18, 0.6, 0.2);
      break;
    case 'part':
      tone(c, 'triangle', 523, 523, 0.12, 0, 0.35);
      tone(c, 'triangle', 392, 392, 0.2, 0.13, 0.35);
      break;
    case 'day':
      tone(c, 'triangle', 392, 392, 0.12, 0, 0.35);
      tone(c, 'triangle', 523, 523, 0.12, 0.13, 0.35);
      tone(c, 'triangle', 659, 659, 0.12, 0.26, 0.35);
      tone(c, 'triangle', 784, 784, 0.35, 0.39, 0.35);
      break;
    case 'radioOn':
      noise(c, 0.18, 0, 0.25, 1800, 3);
      tone(c, 'square', 1400, 1400, 0.05, 0.18, 0.15);
      break;
    case 'radioOff':
      tone(c, 'square', 1400, 700, 0.06, 0, 0.15);
      noise(c, 0.08, 0.05, 0.15, 1800, 3);
      break;
    case 'radioRx':
      tone(c, 'square', 1568, 1568, 0.05, 0, 0.15);
      tone(c, 'square', 1568, 1568, 0.05, 0.08, 0.15);
      noise(c, 0.45, 0.14, 0.2, 1500, 4);
      break;
    case 'radioSend':
      noise(c, 0.12, 0, 0.2, 2200, 3);
      tone(c, 'square', 1000, 1600, 0.06, 0.1, 0.15);
      break;
    case 'talk':
      tone(c, 'triangle', 880, 990, 0.05, 0, 0.3);
      break;
    case 'record':
      tone(c, 'square', 988, 988, 0.07, 0, 0.2);
      tone(c, 'square', 1319, 1319, 0.07, 0.08, 0.2);
      tone(c, 'square', 1976, 1976, 0.15, 0.16, 0.16);
      break;
    case 'levelUp':
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(c, 'square', f, f, 0.07, i * 0.07, 0.2));
      tone(c, 'triangle', 1047, 1047, 0.4, 0.35, 0.3);
      break;
    case 'sleep':
      tone(c, 'triangle', 523, 392, 0.3, 0, 0.3);
      tone(c, 'triangle', 392, 262, 0.5, 0.3, 0.25);
      break;
    case 'wake':
      tone(c, 'triangle', 392, 523, 0.15, 0, 0.3);
      break;
  }
}
