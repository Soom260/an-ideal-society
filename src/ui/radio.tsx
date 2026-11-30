import { useEffect, useRef } from 'react';
import { other } from '../game/rules';
import type { Slot, TeamState } from '../game/types';
import { PAL } from './sdArt';

/** 상대 무전이 들어온 뒤 이 시간 동안 "수신 중" */
export const RECEIVE_MS = 12000;

/** 임시 채널 표시 */
export const CHANNEL = 'CH 07 · 143.25';

export function isReceiving(state: TeamState, me: Slot, now = Date.now()): boolean {
  const last = state.messages[state.messages.length - 1];
  return !!last && last.kind === 'radio' && last.from === other(me) && now - last.at < RECEIVE_MS;
}

function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 받은 무전 글: 글자마다 12% 확률로 ▒ 또는 · 로 깨진다. 같은 메시지는 늘 같게 깨진다 */
export function radioNoise(text: string, seed: string): string {
  const r = seeded(seed);
  let out = '';
  for (const ch of text) out += !' ,.?!'.includes(ch) && r() < 0.12 ? (r() < 0.5 ? '▒' : '·') : ch;
  return out;
}

/** 파형 상자 + 신호 막대. 수신 중일 때만 움직인다 */
export function Waveform({ live }: { live: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    let t = 0;
    const draw = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      const mid = c.height / 2;
      ctx.fillStyle = PAL.u2;
      ctx.fillRect(0, mid, c.width, 1);
      ctx.fillStyle = PAL.n1;
      for (let x = 2; x < c.width - 20; x += 2) {
        const env = live ? Math.abs(Math.sin(x * 0.07 + t) * Math.sin(x * 0.013 + t * 0.4)) : 0.05;
        const h = Math.max(1, Math.round(env * (mid - 2) * (0.6 + Math.random() * 0.4)));
        ctx.fillRect(x, mid - h, 1, h * 2);
      }
      // 신호 막대
      const bars = live ? 3 : 1;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i < bars ? PAL.n4 : PAL.u1;
        ctx.fillRect(c.width - 16 + i * 4, c.height - 4 - (i + 1) * 3, 3, (i + 1) * 3);
      }
      t += 0.35;
    };
    draw();
    if (!live) return;
    const id = window.setInterval(draw, 120);
    return () => window.clearInterval(id);
  }, [live]);
  return <canvas ref={ref} className="waveform" width={180} height={36} aria-hidden />;
}

/** 장면창 지지직 줄: 수신 중에만. 줄마다 6% 확률로 그 줄 픽셀 절반을 밝게 */
export function SceneStatic() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const draw = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = PAL.n1;
      for (let y = 0; y < c.height; y++) {
        if (Math.random() >= 0.06) continue;
        for (let x = 0; x < c.width; x++) if (Math.random() < 0.5) ctx.fillRect(x, y, 1, 1);
      }
    };
    draw();
    const id = window.setInterval(draw, 140);
    return () => window.clearInterval(id);
  }, []);
  return <canvas ref={ref} className="scene-static" width={384} height={216} aria-hidden />;
}
