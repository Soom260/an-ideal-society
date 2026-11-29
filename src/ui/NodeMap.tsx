import { findPlace, PLACES, type Area } from '../game/content';

export interface Marker {
  place: string;
  label: string;
  mine: boolean;
}

/** 간이 지도: 장소는 점, 이어진 장소는 점선. 고를 수 있을 때만 누를 수 있다 */
export function NodeMap({
  area,
  selected,
  markers,
  disabled,
  onPick,
}: {
  area: Area;
  selected: string | null;
  markers: Marker[];
  disabled: boolean;
  onPick: (placeId: string) => void;
}) {
  const places = PLACES.filter((p) => p.area === area);
  return (
    <div className={`node-map ${area === '외부' ? 'outside' : ''}`}>
      <svg className="links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {places.flatMap((p) =>
          (p.links ?? []).map((id) => {
            const q = findPlace(id);
            if (!q || q.area !== area) return null;
            return <line key={`${p.id}-${id}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} vectorEffect="non-scaling-stroke" />;
          }),
        )}
      </svg>
      {places.map((p) => {
        const here = markers.filter((m) => m.place === p.id);
        return (
          <button
            key={p.id}
            className={`node ${selected === p.id ? 'on' : ''}`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            disabled={disabled}
            onClick={() => onPick(p.id)}
          >
            {here.length > 0 && (
              <span className="markers">
                {here.map((m) => (
                  <span key={m.label} className={m.mine ? 'marker mine' : 'marker'}>
                    ▼ {m.label}
                  </span>
                ))}
              </span>
            )}
            <span className="dot" />
            <span className="node-name">{p.name}</span>
          </button>
        );
      })}
    </div>
  );
}
