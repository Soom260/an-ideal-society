import { AREA_MAPS, findPlace, MAP_H, MAP_W, PLACES, type Area } from '../game/content';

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
