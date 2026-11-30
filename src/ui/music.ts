/**
 * 임시 배경음: 파일 없이 Web Audio로 합성하는 반복곡.
 * 나중에 진짜 곡 파일이 생기면 setTrack 안에서 <audio>로 바꿔 끼우면 된다.
 */
import { musicOut, onSoundChange } from './sound';

export type Track = 'home' | 'explore' | 'night' | 'battle';

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

interface Ctx {
  c: AudioContext;
  out: AudioNode;
  t: number;
  step: number;
  bar: number;
  /** 16분음표 하나 길이(초) */
  len: number;
}

function note(x: Ctx, wave: OscillatorType, midi: number, dur: number, vol: number, cutoff = 0, at = 0) {
  const t = x.t + at;
  const o = x.c.createOscillator();
  const g = x.c.createGain();
  o.type = wave;
  o.frequency.value = mtof(midi);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur / 4));
  g.gain.setTargetAtTime(0, t + dur * 0.5, dur / 4);
  let node: AudioNode = o;
  if (cutoff) {
    const f = x.c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    node = o.connect(f);
  }
  node.connect(g).connect(x.out);
  o.start(t);
  o.stop(t + dur * 1.6 + 0.05);
}

let noiseBuf: AudioBuffer | null = null;
function hiss(x: Ctx, dur: number, vol: number, band: number, q = 1) {
  if (!noiseBuf || noiseBuf.sampleRate !== x.c.sampleRate) {
    noiseBuf = x.c.createBuffer(1, x.c.sampleRate, x.c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = x.c.createBufferSource();
  s.buffer = noiseBuf;
  const f = x.c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = band;
  f.Q.value = q;
  const g = x.c.createGain();
  g.gain.setValueAtTime(vol, x.t);
  g.gain.exponentialRampToValueAtTime(0.001, x.t + dur);
  s.connect(f).connect(g).connect(x.out);
  s.start(x.t, Math.random() * 0.5);
  s.stop(x.t + dur + 0.02);
}

function kick(x: Ctx, vol = 0.7) {
  const o = x.c.createOscillator();
  const g = x.c.createGain();
  o.frequency.setValueAtTime(140, x.t);
  o.frequency.exponentialRampToValueAtTime(42, x.t + 0.12);
  g.gain.setValueAtTime(vol, x.t);
  g.gain.exponentialRampToValueAtTime(0.001, x.t + 0.22);
  o.connect(g).connect(x.out);
  o.start(x.t);
  o.stop(x.t + 0.25);
}

/** 화음: 근음(미디 번호)과 단·장 */
type Chord = [number, 'm' | 'M'];
const tones = ([root, q]: Chord) => [root, root + (q === 'm' ? 3 : 4), root + 7];

interface Song {
  bpm: number;
  chords: Chord[];
  step: (x: Ctx, ch: Chord) => void;
}

const SONGS: Record<Track, Song> = {
  // 단말 앞: 차분하고 조금 쓸쓸한 패드 + 느린 분산화음
  home: {
    bpm: 76,
    chords: [
      [50, 'm'],
      [46, 'M'],
      [53, 'M'],
      [48, 'M'],
    ],
    step(x, ch) {
      const t = tones(ch);
      if (x.step === 0) {
        t.forEach((m) => note(x, 'triangle', m + 12, x.len * 16, 0.06, 1400));
        note(x, 'sine', ch[0] - 12, x.len * 16, 0.12);
      }
      const arp: Record<number, number> = { 0: 0, 3: 1, 6: 2, 8: 1, 11: 2, 14: 0 };
      if (x.step in arp) note(x, 'square', t[arp[x.step]] + 24, x.len * 2.5, 0.025, 2200);
    },
  },
  // 조사: 낮게 깔리는 웅웅거림 + 맥박 + 가끔 금속성 울림
  explore: {
    bpm: 92,
    chords: [
      [40, 'm'],
      [36, 'M'],
      [33, 'm'],
      [35, 'M'],
    ],
    step(x, ch) {
      const t = tones(ch);
      if (x.step === 0) note(x, 'sawtooth', ch[0], x.len * 16, 0.07, 260);
      if (x.step % 4 === 0) note(x, 'triangle', ch[0] + 12, x.len * 0.8, x.step === 0 ? 0.12 : 0.07, 500);
      if (x.step === 6 || (x.step === 14 && x.bar % 2)) note(x, 'sine', t[(x.bar + x.step) % 3] + 36, x.len * 6, 0.035);
      if (x.step % 2 === 1) hiss(x, 0.03, 0.012, 7000, 2);
    },
  },
  // 밤: 아주 작은 패드와 띄엄띄엄 울리는 음
  night: {
    bpm: 58,
    chords: [
      [41, 'm'],
      [37, 'M'],
      [44, 'M'],
      [39, 'M'],
    ],
    step(x, ch) {
      const t = tones(ch);
      if (x.step === 0) t.forEach((m) => note(x, 'triangle', m + 12, x.len * 16, 0.045, 900));
      if (x.step === 0 || x.step === 10) note(x, 'sine', t[x.step ? 2 : 1] + 24, x.len * 5, 0.03);
    },
  },
  // 전투: 빠른 8분 베이스 + 북 + 짧은 리프
  battle: {
    bpm: 148,
    chords: [
      [45, 'm'],
      [41, 'M'],
      [43, 'M'],
      [40, 'M'],
    ],
    step(x, ch) {
      const t = tones(ch);
      const s = x.step;
      if (s === 0 || s === 8 || (s === 10 && x.bar % 2)) kick(x);
      if (s === 4 || s === 12) hiss(x, 0.14, 0.22, 1800, 0.8);
      if (s % 2 === 0) hiss(x, 0.025, 0.05, 8000, 1.5);
      if (s % 2 === 0) note(x, 'square', ch[0] - 12 + (s % 4 === 2 ? 12 : 0), x.len * 1.6, 0.09, 700);
      const riff: Record<number, number> = { 0: 2, 3: 1, 6: 0, 10: 1, 12: 2, 14: 1 };
      if (x.bar % 4 !== 3 && s in riff) note(x, 'square', t[riff[s]] + 12, x.len * 1.4, 0.035, 1800);
      if (x.bar % 4 === 3 && s % 4 === 0) note(x, 'square', t[2] + 12 + s / 4, x.len * 3, 0.04, 1800);
    },
  },
};

let current: Track | null = null;
let gain: GainNode | null = null;
let timer = 0;
let pos = { t: 0, step: 0, bar: 0 };

function stop() {
  window.clearInterval(timer);
  timer = 0;
  if (gain) {
    const g = gain;
    const c = g.context;
    g.gain.setTargetAtTime(0, c.currentTime, 0.25);
    window.setTimeout(() => g.disconnect(), 1500);
  }
  gain = null;
}

function start(track: Track) {
  const o = musicOut();
  if (!o) return;
  const { c, out } = o;
  gain = c.createGain();
  gain.gain.setValueAtTime(0, c.currentTime);
  gain.gain.linearRampToValueAtTime(1, c.currentTime + 0.8);
  gain.connect(out);
  const song = SONGS[track];
  const len = 60 / song.bpm / 4;
  pos = { t: c.currentTime + 0.1, step: 0, bar: 0 };
  const g = gain;
  const tick = () => {
    // 탭이 숨어 있다 돌아오면 밀린 박자를 건너뛴다
    if (pos.t < c.currentTime - 0.5) pos.t = c.currentTime + 0.05;
    while (pos.t < c.currentTime + 0.25) {
      song.step({ c, out: g, t: pos.t, step: pos.step, bar: pos.bar, len }, song.chords[pos.bar % song.chords.length]);
      pos.t += len;
      pos.step = (pos.step + 1) % 16;
      if (pos.step === 0) pos.bar++;
    }
  };
  tick();
  timer = window.setInterval(tick, 60);
}

/** 지금 화면에 맞는 곡. null이면 끈다 */
export function setTrack(track: Track | null) {
  if (track === current && (timer || !track)) return;
  current = track;
  stop();
  if (track) start(track);
}

// 소리·음악을 켜고 끄면 따라간다
onSoundChange(() => {
  const want = current;
  const playing = !!timer;
  const can = !!want && musicOut() !== null;
  if (playing && !can) stop();
  else if (!playing && can) start(want!);
});

// 첫 입력 전엔 오디오가 막혀 있으니, 입력이 오면 그때 시작
const kickoff = () => {
  if (current && !timer) start(current);
};
window.addEventListener('pointerdown', kickoff);
window.addEventListener('keydown', kickoff);
