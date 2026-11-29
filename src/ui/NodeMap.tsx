import { useEffect, useState } from 'react';
import { play } from './sound';
import { AREA_MAPS, canEnter, findPlace, MAP_H, MAP_W, PLACES, type Area, type Place } from '../game/content';

export interface Marker {
  place: string;
  label: string;
  mine: boolean;
}

type Dir = 'up' | 'down' | 'left' | 'right';
const KEY_DIR: Record<string, Dir> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};
const VEC: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function typing(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable);
}

/** 방향으로 가장 가까운 장소. 앞쪽에 있는 곳 중 옆으로 덜 벗어난 곳을 고른다 */
export function nearestInDirection(from: Place, candidates: Place[], dir: Dir): Place | null {
  const [vx, vy] = VEC[dir];
  let best: Place | null = null;
  let bestScore = Infinity;
  for (const p of candidates) {
    if (p.id === from.id) continue;
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    const ahead = dx * vx + dy * vy;
    if (ahead <= 0) continue;
    const side = Math.abs(dx * vy - dy * vx);
    const score = ahead + side * 2;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

/**
 * 키보드로 장소 고르기. WASD·방향키로 커서(조준경)를 옮기고 Enter로 그 장소에 간다.
 * 커서는 처음엔 내가 고른 곳에 있다.
 */
function useMapCursor(
  places: Place[],
  current: string | null,
  disabled: boolean,
  move: (from: Place | null, dir: Dir) => Place | null,
  onPick: (id: string) => void,
) {
  const [cursor, setCursor] = useState<string | null>(current);
  useEffect(() => setCursor(current), [current]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e) || e.altKey || e.ctrlKey || e.metaKey) return;
      const dir = KEY_DIR[e.code];
      const from = places.find((p) => p.id === cursor) ?? null;
      if (dir) {
        e.preventDefault();
        const next = move(from, dir);
        if (next && next.id !== cursor) {
          setCursor(next.id);
          play('move');
        } else if (!next) play('denied');
      } else if (e.key === 'Enter' && from && !disabled && from.id !== current) {
        e.preventDefault();
        onPick(from.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return [cursor, setCursor] as const;
}

/** 조준경. 새 자리에 놓이면 살짝 커졌다가 원래 크기로 돌아온다 */
function Reticle({ place, r, arm, inner }: { place: Place; r: number; arm: number; inner: number }) {
  const a = r * 0.354;
  const b = r * 0.937;
  return (
    <g className="reticle" style={{ transform: `translate(${place.x}px, ${place.y}px)` }} shapeRendering="auto">
      <g key={place.id} className="reticle-body">
        {[0, 90, 180, 270].map((deg) => (
          <path key={deg} d={`M ${a} ${-b} A ${r} ${r} 0 0 1 ${b} ${-a}`} transform={`rotate(${deg})`} />
        ))}
        <line x1={-arm} y1={0} x2={-inner} y2={0} />
        <line x1={inner} y1={0} x2={arm} y2={0} />
        <line x1={0} y1={-arm} x2={0} y2={-inner} />
        <line x1={0} y1={inner} x2={0} y2={arm} />
      </g>
    </g>
  );
}

/**
 * 간이 지도 (작전 해도풍).
 * 바탕 그림 위에 384×216 좌표로 길(점선), 장소(동그라미), 현재 위치(붉은 조준경)를 얹는다.
 * 모양 규칙은 도트 그래픽 스레드 제안을 따른다.
 */
export function NodeMap({
  area,
  current,
  visited,
  markers,
  disabled,
  onPick,
}: {
  area: Area;
  /** 붉은 조준경을 그릴 장소 (내가 고른 곳) */
  current: string | null;
  visited: string[];
  markers: Marker[];
  disabled: boolean;
  onPick: (placeId: string) => void;
}) {
  const places = PLACES.filter((p) => p.area === area);
  const bg = AREA_MAPS[area];
  const [cursor, setCursor] = useMapCursor(
    places,
    current,
    disabled,
    (from, dir) => (from ? nearestInDirection(from, places, dir) : places[0] ?? null),
    onPick,
  );
  const cur = places.find((p) => p.id === cursor);
  const pct = (v: number, max: number) => `${(v / max) * 100}%`;

  return (
    <div className={`node-map ${bg.image ? 'chart' : 'plain'}`}>
      {bg.image && <img className="map-bg" src={bg.image} alt="" />}
      <span className="map-title">{bg.title}</span>
      <svg className="map-svg" viewBox={`0 0 ${MAP_W} ${MAP_H}`} aria-hidden>
        {places.flatMap((p) =>
          (p.links ?? []).map((id) => {
            const q = findPlace(id);
            if (!q || q.area !== area) return null;
            return <line key={`${p.id}-${id}`} className="path" x1={p.x} y1={p.y} x2={q.x} y2={q.y} />;
          }),
        )}
        {places.map((p) => (
          <circle key={p.id} className={visited.includes(p.id) ? 'spot visited' : 'spot'} cx={p.x} cy={p.y} r={3.5} />
        ))}
        {cur && <Reticle place={cur} r={13} arm={18} inner={7} />}
      </svg>
      {places.map((p) => {
        const here = markers.filter((m) => m.place === p.id && !m.mine);
        return (
          <button
            key={p.id}
            className={`node ${current === p.id ? 'on' : ''} ${cursor === p.id ? 'cursor' : ''}`}
            style={{ left: pct(p.x, MAP_W), top: pct(p.y, MAP_H) }}
            disabled={disabled}
            onClick={() => {
              setCursor(p.id);
              onPick(p.id);
            }}
            aria-label={p.name}
          >
            <span className="node-name">
              {p.name}
              {here.map((m) => (
                <span key={m.label} className="who-here">
                  {' '}
                  · {m.label}
                </span>
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * 본청 단면도 (층 선택). 바탕 그림 위에 층 칸, 동그라미, 조준경, 이름표를 얹는다.
 * 잠긴 층(특별 열람 또는 등급 부족)은 빗금 + [권한 N] 표시.
 */
export function SectionMap({
  grade,
  current,
  visited,
  markers,
  disabled,
  onPick,
}: {
  grade: number;
  current: string | null;
  visited: string[];
  markers: Marker[];
  disabled: boolean;
  onPick: (placeId: string) => void;
}) {
  const floors = PLACES.filter((p) => p.area === '본청' && p.floor);
  const bg = AREA_MAPS['본청'];
  const open = floors.filter((p) => canEnter(p, grade));
  const [cursor, setCursor] = useMapCursor(
    open,
    current,
    disabled,
    (from, dir) => {
      // 위아래로 열린 층만 오간다 (위층이 배열 앞쪽)
      if (!from) return open.find((p) => p.id === 'lobby') ?? open[open.length - 1] ?? null;
      const i = open.findIndex((p) => p.id === from.id);
      if (dir === 'up') return open[i - 1] ?? null;
      if (dir === 'down') return open[i + 1] ?? null;
      return null;
    },
    onPick,
  );
  const cur = floors.find((p) => p.id === cursor);
  const short = (p: Place) => p.name.split(' ')[0];
  const range = open.length ? `${short(open[open.length - 1])} ~ ${short(open[0])}` : '없음';
  const pct = (v: number, max: number) => `${(v / max) * 100}%`;

  return (
    <div className="node-map section">
      {bg.image && <img className="map-bg" src={bg.image} alt="" />}
      <svg className="map-svg" viewBox={`0 0 ${MAP_W} ${MAP_H}`} shapeRendering="crispEdges" aria-hidden>
        <defs>
          <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse">
            {[
              [0, 0],
              [1, 3],
              [2, 2],
              [3, 1],
            ].map(([x, y]) => (
              <rect key={`${x}${y}`} x={x} y={y} width="1" height="1" className="hatch-px" />
            ))}
          </pattern>
        </defs>
        {floors.map((p) => {
          const [x, y, w, h] = p.floor!.rect;
          const locked = !canEnter(p, grade);
          return (
            <g key={p.id}>
              {p.id === current && <rect x={x} y={y} width={w} height={h} className="floor-current" />}
              {locked && <rect x={x} y={y} width={w} height={h} fill="url(#hatch)" />}
              <circle cx={p.x} cy={p.y} r={3.6} className={locked ? 'ring locked' : 'ring'} shapeRendering="auto" />
              {visited.includes(p.id) && <circle cx={p.x} cy={p.y} r={1.3} className="ring-dot" shapeRendering="auto" />}
            </g>
          );
        })}
        {cur && <Reticle place={cur} r={11} arm={15} inner={6} />}
      </svg>
      <div className="section-title">
        <span>본청 본부 · 단면도 &nbsp;SEC A-A'</span>
        <span className="dim">
          열람 권한 {grade}등급 · {range}
        </span>
      </div>
      {(
        [
          [10, 185, '본청 시설관리과', ''],
          [10, 199.5, 'DWG 01', 'dim'],
          [68, 199.5, '1:500', 'dim'],
        ] as const
      ).map(([x, y, t, c]) => (
        <span key={t} className={`title-block ${c}`} style={{ left: pct(x, MAP_W), top: pct(y, MAP_H) }}>
          {t}
        </span>
      ))}
      {floors.map((p) => {
        const [, y, , h] = p.floor!.rect;
        const [lx, ly] = p.floor!.label;
        const locked = !canEnter(p, grade);
        const here = markers.filter((m) => m.place === p.id && !m.mine);
        return (
          <button
            key={p.id}
            className={`floor ${locked ? 'locked' : ''} ${current === p.id ? 'on' : ''} ${cursor === p.id ? 'cursor' : ''}`}
            style={{ left: pct(p.x - 8, MAP_W), top: pct(y, MAP_H), width: pct(MAP_W - 4 - (p.x - 8), MAP_W), height: pct(h, MAP_H) }}
            disabled={disabled || locked}
            onClick={() => {
              setCursor(p.id);
              onPick(p.id);
            }}
            aria-label={p.name}
          >
            <span className="floor-label" style={{ left: pct(lx - (p.x - 8), MAP_W - 4 - (p.x - 8)), top: pct(ly - y, h) }}>
              {p.name}
              {locked && <span className="lock-tag"> [{p.grade === 'R' ? '특별 열람' : `권한 ${p.grade}`}]</span>}
              {here.map((m) => (
                <span key={m.label} className="who-here">
                  {' '}
                  · {m.label}
                </span>
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
