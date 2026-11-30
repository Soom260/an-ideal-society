/**
 * 기본 SD 도트 (24×40, 정면 한 장).
 * 도트 그래픽 스레드의 생성 로직(dot/gen2/sd.py의 make, d='down', f=0)을 그대로 옮겼다.
 * 팔레트는 숨이 확정한 색(dot/gen2/common.py의 PAL)이다.
 */

export const PAL: Record<string, string> = {
  v0: '#1a1517', v1: '#281f20', v2: '#30272b', v3: '#38373e',
  u0: '#3a3a44', u1: '#45445c', u2: '#646f7f', u3: '#87919c',
  n0: '#5c7182', n1: '#798e9c', n2: '#a69ea1', n3: '#c8babd', n4: '#e0cfd1',
  x0: '#293c4d', x1: '#344a5c', x2: '#515e6f', x3: '#5c7182', x4: '#798e9c', x5: '#d0c6c3',
  r0: '#5a3a3a', r1: '#9c5a55',
  s0: '#f3e3d6', s1: '#e0c4b1', s2: '#c49c86', s3: '#977261', s4: '#6b4d42',
  sz: '#b98c86', sb: '#e3a7a4',
  h0: '#5a4036', h1: '#c9ab78',
};
const INK = 'v0';

export const SD_W = 24;
export const SD_H = 40;

export const HAIR_STYLES = ['짧은 머리', '긴 머리', '단발', '삐침 머리', '묶은 머리'];
/** (기본, 그림자, 하이라이트) */
const HAIR_COLOR_KEYS: [string, string, string][] = [
  ['v3', 'v1', 'u1'], ['h0', 'v3', 's3'], ['h1', 'h0', 'n4'], ['n3', 'n1', 'n4'], ['x2', 'x1', 'x4'], ['u2', 'u1', 'u3'],
];
const SKIN_KEYS: [string, string][] = [['s0', 's1'], ['s1', 's2'], ['s2', 's3'], ['s3', 's4'], ['s4', 'u0']];
/** (기본, 그림자) 본청 제복 코트 */
const OUTFIT_KEYS: [string, string][] = [['u0', 'v2'], ['n3', 'n1'], ['x1', 'x0'], ['n0', 'u0'], ['u1', 'u0'], ['r0', 'v3']];

/** 고르기 화면에 보여줄 대표 색 */
export const HAIR_COLORS = HAIR_COLOR_KEYS.map(([k]) => PAL[k]);
export const SKINS = SKIN_KEYS.map(([k]) => PAL[k]);
export const OUTFITS = OUTFIT_KEYS.map(([k]) => PAL[k]);

type Px = string | null;

class Canvas {
  px: Px[][];
  constructor(
    public w: number,
    public h: number,
  ) {
    this.px = Array.from({ length: h }, () => Array<Px>(w).fill(null));
  }
  p(x: number, y: number, k: Px) {
    if (x >= 0 && x < this.w && y >= 0 && y < this.h) this.px[y][x] = k;
  }
  get(x: number, y: number): Px {
    return x >= 0 && x < this.w && y >= 0 && y < this.h ? this.px[y][x] : null;
  }
  rect(x: number, y: number, w: number, h: number, k: Px) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.p(xx, yy, k);
  }
  vline(x: number, y: number, h: number, k: Px) {
    this.rect(x, y, 1, h, k);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, k: Px) {
    for (let y = Math.trunc(cy - ry); y <= Math.trunc(cy + ry); y++)
      for (let x = Math.trunc(cx - rx); x <= Math.trunc(cx + rx); x++)
        if (((x - cx) / (rx + 0.5)) ** 2 + ((y - cy) / (ry + 0.5)) ** 2 <= 1) this.p(x, y, k);
  }
  outline(k: string = INK) {
    const add: [number, number][] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.px[y][x] !== null) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (this.get(x + dx, y + dy) !== null) {
            add.push([x, y]);
            break;
          }
        }
      }
    for (const [x, y] of add) this.px[y][x] = k;
  }
  paste(o: Canvas) {
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) if (o.px[y][x] !== null) this.p(x, y, o.px[y][x]);
  }
}

/** x=2..21 열마다 앞머리 끝 y */
function bangs(style: number): Map<number, number> {
  const prof = [
    [14, 13, 11, 10, 9, 10, 11, 9, 10, 11, 10, 9, 10, 11, 9, 10, 11, 12, 13, 14],
    [29, 29, 28, 12, 11, 10, 9, 8, 7, 6, 6, 7, 8, 9, 10, 11, 12, 28, 29, 29],
    [21, 21, 21, 20, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 20, 21, 21, 21],
    [15, 12, 13, 9, 12, 8, 12, 10, 13, 9, 12, 8, 11, 13, 9, 12, 10, 13, 12, 15],
    [16, 14, 13, 13, 12, 12, 11, 11, 10, 9, 9, 8, 8, 7, 7, 7, 8, 9, 12, 14],
  ][Math.min(style, 4)];
  return new Map(prof.map((v, i) => [i + 2, v]));
}

/** 팔레트 키 격자를 돌려준다. 빈칸은 null */
export function makeSd(style: number, hair: number, skin: number, outfit: number): Px[][] {
  const [hc, hs, hl] = HAIR_COLOR_KEYS[hair % HAIR_COLOR_KEYS.length];
  const [sk, ss] = SKIN_KEYS[skin % SKIN_KEYS.length];
  const [oc, od] = OUTFIT_KEYS[outfit % OUTFIT_KEYS.length];
  style = style % HAIR_STYLES.length;
  const c = new Canvas(SD_W, SD_H);

  // 1. 뒷머리
  if (style === 1) {
    c.ellipse(11.5, 12, 10, 9, hs);
    c.rect(2, 12, 20, 22, hs);
    c.rect(4, 34, 16, 1, hs);
  } else if (style === 2) {
    c.ellipse(11.5, 12, 10, 9, hs);
    c.rect(2, 12, 20, 10, hs);
  } else if (style === 4) {
    c.ellipse(11.5, 12, 10, 9, hs);
    for (let y = 6, i = 0; y < 27; y++, i++) c.rect(19 + (y > 9 && y < 20 ? 1 : 0), y, y < 22 ? 3 : 2, 1, i % 5 ? hc : hs);
    c.rect(19, 5, 3, 2, 'x3');
  }

  // 2. 다리와 부츠
  c.rect(8, 33, 3, 4, 'v2');
  c.rect(13, 33, 3, 4, 'v2');
  c.rect(7, 37, 4, 3, 'v1');
  c.rect(13, 37, 4, 3, 'v1');

  // 3. 코트
  for (let y = 21, i = 0; y < 35; y++, i++) {
    const x0 = 7 - Math.floor(i / 5);
    const x1 = 16 + Math.floor(i / 5);
    c.rect(x0, y, x1 - x0 + 1, 1, oc);
    c.rect(x1 - 1, y, 2, 1, od);
  }
  c.vline(12, 25, 10, od);
  c.rect(11, 34, 2, 1, null);

  // 4. 팔
  c.rect(4, 23, 3, 8, oc);
  c.rect(17, 23, 3, 8, od);
  c.rect(4, 31, 3, 2, sk);
  c.rect(17, 31, 3, 2, ss);
  c.rect(9, 21, 6, 1, 'n4');
  c.rect(10, 22, 1, 2, 'n4');
  c.rect(13, 22, 1, 2, 'n4');
  c.p(11, 22, 'n4');
  c.p(12, 22, 'n4');
  c.rect(4, 25, 3, 2, 'x3');
  c.p(5, 25, 'x5');

  // 5. 머리
  c.rect(10, 19, 4, 3, ss);
  c.ellipse(11.5, 12, 9, 8.5, sk);
  for (let y = 4; y < 21; y++)
    for (let x = 12; x < 22; x++)
      if (c.get(x, y) === sk && ((x - 11.5) / 9) ** 2 + ((y - 12) / 8.5) ** 2 > 0.72 && y > 9) c.p(x, y, ss);
  for (const ex of [6, 15]) {
    c.rect(ex, 13, 3, 1, INK);
    c.rect(ex, 14, 3, 3, 'v2');
    c.rect(ex, 16, 3, 1, 'x2');
    c.p(ex, 14, INK);
    c.p(ex + 2, 14, INK);
    c.p(ex + 1, 15, 'n4');
  }
  c.p(5, 18, 'sb');
  c.p(6, 18, 'sb');
  c.p(17, 18, 'sb');
  c.p(18, 18, 'sb');
  c.rect(11, 19, 2, 1, 'sz');

  // 6. 앞머리
  const cap = new Canvas(SD_W, SD_H);
  const prof = bangs(style);
  cap.ellipse(11.5, 10.5, 10, 9, hc);
  for (let x = 0; x < SD_W; x++) {
    const bottom = prof.get(x);
    for (let y = 0; y < SD_H; y++) {
      const k = cap.get(x, y);
      if (bottom === undefined) {
        if (k && y > 9) cap.p(x, y, null);
        continue;
      }
      if (y > bottom) cap.p(x, y, null);
      else if (k === null && y > 9 && (x <= 4 || x >= 19)) cap.p(x, y, hc);
    }
  }
  if (style === 3) {
    for (const [x, y] of [[9, 0], [10, 1], [14, 0], [13, 1], [12, 1], [6, 2], [17, 1]]) cap.p(x, y, hc);
  }
  for (let x = 0; x < SD_W; x++) {
    const col: number[] = [];
    for (let y = 0; y < SD_H; y++) if (cap.get(x, y) === hc) col.push(y);
    if (!col.length) continue;
    cap.p(x, Math.max(...col), hs);
    if (x >= 15) for (const y of col.slice(Math.floor(col.length / 2))) cap.p(x, y, hs);
  }
  for (let x = 6; x < 17; x++) if (cap.get(x, 4) === hc && x % 3) cap.p(x, 4, hl);
  c.paste(cap);
  c.outline();
  return c.px;
}
