import { AREA_MAPS, canEnter, findPlace, MAP_H, MAP_W, PLACES, type Area, type Place } from '../game/content';

export interface Marker {
  place: string;
  label: string;
  mine: boolean;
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
  const cur = places.find((p) => p.id === current);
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
        {cur && (
          <g className="reticle" transform={`translate(${cur.x} ${cur.y})`}>
            {[0, 90, 180, 270].map((deg) => (
              <path key={deg} d="M 4.6 -12.2 A 13 13 0 0 1 12.2 -4.6" transform={`rotate(${deg})`} />
            ))}
            <line x1={-18} y1={0} x2={-7} y2={0} />
            <line x1={7} y1={0} x2={18} y2={0} />
            <line x1={0} y1={-18} x2={0} y2={-7} />
            <line x1={0} y1={7} x2={0} y2={18} />
          </g>
        )}
      </svg>
      {places.map((p) => {
        const here = markers.filter((m) => m.place === p.id && !m.mine);
        return (
          <button
            key={p.id}
            className={`node ${current === p.id ? 'on' : ''}`}
            style={{ left: pct(p.x, MAP_W), top: pct(p.y, MAP_H) }}
            disabled={disabled}
            onClick={() => onPick(p.id)}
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
  const cur = floors.find((p) => p.id === current);
  const open = floors.filter((p) => canEnter(p, grade));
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
        {cur && (
          <g className="reticle" transform={`translate(${cur.x} ${cur.y})`} shapeRendering="auto">
            {[0, 90, 180, 270].map((deg) => (
              <path key={deg} d="M 3.9 -10.3 A 11 11 0 0 1 10.3 -3.9" transform={`rotate(${deg})`} />
            ))}
            <line x1={-15} y1={0} x2={-6} y2={0} />
            <line x1={6} y1={0} x2={15} y2={0} />
            <line x1={0} y1={-15} x2={0} y2={-6} />
            <line x1={0} y1={6} x2={0} y2={15} />
          </g>
        )}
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
            className={`floor ${locked ? 'locked' : ''} ${current === p.id ? 'on' : ''}`}
            style={{ left: pct(p.x - 8, MAP_W), top: pct(y, MAP_H), width: pct(MAP_W - 4 - (p.x - 8), MAP_W), height: pct(h, MAP_H) }}
            disabled={disabled || locked}
            onClick={() => onPick(p.id)}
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
