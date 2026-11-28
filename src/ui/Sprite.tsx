import { useMemo } from 'react';
import type { Character, SdLook } from '../game/types';

/** 기본 SD 도트 파츠. 숨 결정: 파츠마다 5~6개 */
export const HAIR_STYLES = ['짧은 머리', '긴 머리', '단발', '삐침 머리', '묶은 머리'];
export const HAIR_COLORS = ['#2b2226', '#6b4a3a', '#c8a26a', '#d9d4cc', '#7a2f3a', '#3d4f7a'];
export const SKINS = ['#f6dcc8', '#eac3a2', '#d3a27c', '#a9744f', '#7a5034'];
export const OUTFITS = ['#3f4a3c', '#2f3e57', '#5c5e66', '#6e3b3b', '#c9c2b2', '#1f1f24'];

const W = 12;
const BODY = [
  '............',
  '............',
  '...ssssss...',
  '..ssssssss..',
  '..sseSSess..',
  '..ssssssss..',
  '...ssssss...',
  '....ssss....',
  '..oooooooo..',
  '.oooooooooo.',
  '.soooooooos.',
  '.soooooooos.',
  '...pppppp...',
  '...pp..pp...',
  '...pp..pp...',
  '..kkk..kkk..',
];

const HAIR: string[][] = [
  ['...hhhhhh...', '..hhhhhhhh..', '..hhhhhhhh..', '..h......h..'],
  ['...hhhhhh...', '..hhhhhhhh..', '.hhhhhhhhhh.', '.hh......hh.', '.h........h.', '.h........h.', '.hh......hh.', '.hh......hh.', '.hh......hh.'],
  ['...hhhhhh...', '..hhhhhhhh..', '.hhhhhhhhhh.', '.hhh....hhh.', '.hh......hh.', '.hh......hh.'],
  ['..h.hh.h.h..', '..hhhhhhhh..', '.hhhhhhhhhh.', '..hh.h..h...'],
  ['.........hh.', '...hhhhhhhh.', '..hhhhhhhh..', '..hhhhhhhh..', '..h......h..'],
];

function pixels(look: SdLook): string[][] {
  const grid = BODY.map((r) => r.split(''));
  const hair = HAIR[look.hairStyle % HAIR.length];
  hair.forEach((row, y) =>
    row.split('').forEach((c, x) => {
      if (c === 'h') grid[y][x] = 'h';
    }),
  );
  return grid;
}

function color(c: string, look: SdLook): string | null {
  switch (c) {
    case 's':
      return SKINS[look.skin % SKINS.length];
    case 'S':
      return '#e8a0a0'; // 볼
    case 'e':
      return '#1a1418';
    case 'h':
      return HAIR_COLORS[look.hairColor % HAIR_COLORS.length];
    case 'o':
      return OUTFITS[look.outfit % OUTFITS.length];
    case 'p':
      return '#26262c';
    case 'k':
      return '#141416';
    default:
      return null;
  }
}

export function renderSd(look: SdLook): string {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = BODY.length;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  pixels(look).forEach((row, y) =>
    row.forEach((c, x) => {
      const col = color(c, look);
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }),
  );
  return canvas.toDataURL();
}

export function Sprite({ character, scale = 3, title }: { character: Character; scale?: number; title?: string }) {
  const { sd, sdUpload } = character;
  const src = useMemo(() => sdUpload ?? renderSd(sd), [sdUpload, sd.hairStyle, sd.hairColor, sd.skin, sd.outfit]);
  return (
    <img
      className="sprite"
      src={src}
      alt={title ?? character.name}
      title={title ?? character.name}
      style={sdUpload ? { height: BODY.length * scale } : { width: W * scale, height: BODY.length * scale }}
    />
  );
}
