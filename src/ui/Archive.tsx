import { useEffect, useMemo, useState } from 'react';
import { EVENTS, findPlace, findRecord, PLACES, recordParts, recordsAt, REGIONS, type Region } from '../game/content';
import { heardPartsOf, RecordText, sentPartsOf } from './RecordText';
import { PART_NAMES, type Message, type PlayerState, type Slot, type TeamState } from '../game/types';
import { radioNoise } from './radio';
import { dayLabel } from './Screens';
import { play } from './sound';

/**
 * 기록 열람: 지금까지 모은 정보를 파일처럼 정리해 보여준다.
 * 지역(지역 → 장소)과 대화 기록(날짜 → 파트) 두 묶음. 가 보지 못한 곳, 알지 못한 정보, 오지 않은 날은 잠겨 있다.
 */

export interface Entry {
  id: string;
  label: string;
  /** 인덱스 들여쓰기 */
  depth: number;
  locked: boolean;
  /** 오른쪽 작은 글씨 (개수 등) */
  meta?: string;
}

/** 게임 안의 모든 기록 id */
const allRecords = () => Object.values(EVENTS).flatMap((e) => (e.record ? [e.record.id] : []));
type RecStatus = 'sent' | 'partial' | 'kept' | 'received' | null;
/** 내 기록의 상태: 찾고 전함 / 찾았지만 아직 안 전함 / 파트너에게 전해 들음 / 모름 */
function recordStatus(mine: PlayerState, id: string): RecStatus {
  if (mine.records.includes(id)) {
    const n = sentPartsOf(mine, id).length;
    return n === 0 ? 'kept' : n < recordParts(findRecord(id)).length ? 'partial' : 'sent';
  }
  if (mine.received?.includes(id)) return 'received';
  return null;
}
const STATUS_LABEL = { sent: '파트너에게 전함', partial: '일부만 전함', kept: '아직 안 전함', received: '전해 들음' } as const;

function RecordNote({ id, mine }: { id: string; mine: PlayerState }) {
  const r = findRecord(id);
  const st = recordStatus(mine, id);
  if (!st)
    return (
      <article className="note-record locked">
        <h4>▒▒▒ 미확인 정보</h4>
      </article>
    );
  return (
    <article className={`note-record st-${st}`}>
      <h4>{r?.title}</h4>
      {st === 'received' ? (
        <RecordText record={id} visible={heardPartsOf(mine, id)} />
      ) : (
        <RecordText record={id} marked={recordParts(r).length > 1 ? sentPartsOf(mine, id) : undefined} />
      )}
      <small>
        {st === 'received' ? '파트너에게 전해 들은 정보' : '내가 찾은 정보'} · <b>{STATUS_LABEL[st]}</b>
      </small>
    </article>
  );
}

const placesOf = (r: Region) => PLACES.filter((p) => r.area && p.area === r.area);
const partKey = (m: Message) => (m.night ? 3 : m.part);
const PART_LABEL = [...PART_NAMES, '밤'];

function regionOpen(r: Region, mine: PlayerState) {
  return !!r.area && placesOf(r).some((p) => mine.visited?.includes(p.id));
}

export function buildIndex(state: TeamState, me: Slot): { regions: Entry[]; infos: Entry[]; talks: Entry[] } {
  const mine = state.players[me]!;
  const regions: Entry[] = [];
  for (const r of REGIONS) {
    const open = regionOpen(r, mine);
    const places = placesOf(r);
    const seen = places.filter((p) => mine.visited?.includes(p.id));
    regions.push({ id: `region:${r.id}`, label: r.name, depth: 0, locked: !open, meta: open ? `${seen.length}/${places.length}` : '미접촉' });
    if (!open) continue;
    for (const p of places) {
      const visited = !!mine.visited?.includes(p.id);
      const found = mine.records.filter((id) => recordsAt(p.id).includes(id)).length;
      regions.push({
        id: `place:${p.id}`,
        label: visited ? p.name : '▒▒▒▒',
        depth: 1,
        locked: !visited,
        meta: visited ? (found ? `정보 ${found}` : '') : '미조사',
      });
    }
  }

  const talks: Entry[] = [];
  for (let d = 1; d <= state.day + 1; d++) {
    const msgs = state.messages.filter((m) => m.day === d);
    const future = d > state.day;
    talks.push({ id: `day:${d}`, label: dayLabel(d), depth: 0, locked: future, meta: future ? '미기록' : `${msgs.length}건` });
    if (future) continue;
    for (let k = 0; k < 4; k++) {
      const n = msgs.filter((m) => partKey(m) === k).length;
      talks.push({ id: `talk:${d}:${k}`, label: PART_LABEL[k], depth: 1, locked: n === 0, meta: n ? `${n}건` : '없음' });
    }
  }
  const infos: Entry[] = allRecords().map((id) => {
    const st = recordStatus(mine, id);
    return {
      id: `rec:${id}`,
      label: st ? findRecord(id)?.title ?? id : '▒▒▒ 미확인 정보',
      depth: 0,
      locked: !st,
      meta: st ? STATUS_LABEL[st] : '',
    };
  });
  return { regions, infos, talks };
}

function Lines({ messages, state, me }: { messages: Message[]; state: TeamState; me: Slot }) {
  if (messages.length === 0) return <p className="note-empty">기록된 대화가 없다.</p>;
  return (
    <ul className="note-talk">
      {messages.map((m) => (
        <li key={m.id} className={m.kind}>
          <span className="who">{state.players[m.from]?.character.name ?? m.from}</span>
          <span className="tag">{m.kind === 'radio' ? '무전' : '대화'}</span>
          <span className="said">{m.kind === 'radio' && m.from !== me ? radioNoise(m.text, m.id) : m.text}</span>
        </li>
      ))}
    </ul>
  );
}

function Page({ id, state, me, onGo }: { id: string; state: TeamState; me: Slot; onGo: (id: string) => void }) {
  const mine = state.players[me]!;
  const [kind, key, sub] = id.split(':');

  if (kind === 'region') {
    const r = REGIONS.find((x) => x.id === key)!;
    const places = placesOf(r);
    return (
      <>
        <h2>{r.name}</h2>
        <p className="note-lead">{r.desc}</p>
        <h3>조사한 장소</h3>
        <ul className="note-list">
          {places.map((p) => {
            const v = mine.visited?.includes(p.id);
            return (
              <li key={p.id} className={v ? '' : 'locked'}>
                {v ? (
                  <button className="note-link" onClick={() => onGo(`place:${p.id}`)}>
                    {p.name}
                  </button>
                ) : (
                  <span>▒▒▒▒ (미조사)</span>
                )}
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  if (kind === 'place') {
    const p = findPlace(key)!;
    const lines = mine.log.filter((l) => l.place === p.id);
    const days = [...new Set(lines.map((l) => l.day))];
    const recs = recordsAt(p.id);
    return (
      <>
        <h2>{p.name}</h2>
        <p className="note-lead">
          {REGIONS.find((r) => r.area === p.area)?.name} · {p.area === '본청' ? '본청 내부' : '외부 지역'}
        </p>
        {p.image && <img className="note-photo" src={p.image} alt={p.name} />}
        <h3>조사 기록</h3>
        {days.length === 0 && <p className="note-empty">아직 이곳에서 한 조사가 없다.</p>}
        {days.map((d) => (
          <div key={d} className="note-day">
            <b>{dayLabel(d)}</b>
            <ul>
              {lines
                .filter((l) => l.day === d)
                .map((l, i) => (
                  <li key={i} className={l.kind}>
                    <span className="tag">{PART_NAMES[l.part]}</span> {l.text}
                  </li>
                ))}
            </ul>
          </div>
        ))}
        <h3>수집 정보</h3>
        {recs.length === 0 && <p className="note-empty">이곳에서 찾을 수 있는 정보가 없다.</p>}
        {recs.map((rid) => (
          <RecordNote key={rid} id={rid} mine={mine} />
        ))}
      </>
    );
  }

  if (kind === 'rec') {
    const place = PLACES.find((pl) => recordsAt(pl.id).includes(key));
    return (
      <>
        <h2>수집 정보</h2>
        <p className="note-lead">
          {place ? `${place.name}에서 나온 정보` : '출처 불명'} · 정보마다 파트너에게 전했는지가 남는다
        </p>
        <RecordNote id={key} mine={mine} />
        <p className="note-empty">대화·무전 창의 ▤ 버튼으로 내가 찾은 정보를 파트너에게 넘길 수 있다.</p>
      </>
    );
  }

  const d = Number(key);
  const msgs = state.messages.filter((m) => m.day === d);
  if (kind === 'day') {
    return (
      <>
        <h2>{dayLabel(d)} 대화 기록</h2>
        <p className="note-lead">이날 나눈 대화와 무전 {msgs.length}건</p>
        {[0, 1, 2, 3].map((k) => {
          const part = msgs.filter((m) => partKey(m) === k);
          if (!part.length) return null;
          return (
            <div key={k} className="note-day">
              <b>
                <button className="note-link" onClick={() => onGo(`talk:${d}:${k}`)}>
                  {PART_LABEL[k]}
                </button>
              </b>
              <Lines messages={part} state={state} me={me} />
            </div>
          );
        })}
        {msgs.length === 0 && <p className="note-empty">기록된 대화가 없다.</p>}
      </>
    );
  }
  const k = Number(sub);
  return (
    <>
      <h2>
        {dayLabel(d)} · {PART_LABEL[k]}
      </h2>
      <p className="note-lead">대화 기록</p>
      <Lines messages={msgs.filter((m) => partKey(m) === k)} state={state} me={me} />
    </>
  );
}

/** 기록 열람 전체 화면 */
export function ArchiveView({
  state,
  me,
  initial,
  onClose,
}: {
  state: TeamState;
  me: Slot;
  initial?: string;
  onClose: () => void;
}) {
  const { regions, infos, talks } = useMemo(() => buildIndex(state, me), [state, me]);
  const all = [...regions, ...infos, ...talks];
  const open = all.filter((e) => !e.locked);
  const [cur, setCur] = useState(initial && open.some((e) => e.id === initial) ? initial : open[0]?.id ?? '');

  // 위아래(W/S)로 열린 항목 사이를 옮긴다. Esc로 닫는다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (e.key === 'Escape') return onClose();
      const step = e.code === 'ArrowUp' || e.code === 'KeyW' ? -1 : e.code === 'ArrowDown' || e.code === 'KeyS' ? 1 : 0;
      if (!step) return;
      e.preventDefault();
      const i = open.findIndex((x) => x.id === cur);
      const next = open[Math.min(open.length - 1, Math.max(0, i + step))];
      if (next && next.id !== cur) {
        setCur(next.id);
        play('page');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const fileNo = String(all.findIndex((e) => e.id === cur) + 1).padStart(3, '0');
  const section = (title: string, code: string, list: Entry[]) => (
    <div className="idx-section">
      <span className="idx-title">
        <i>{code}</i> {title}
      </span>
      {list.map((e) => (
        <button
          key={e.id}
          className={`idx-item d${e.depth} ${e.id === cur ? 'on' : ''} ${e.locked ? 'locked' : ''}`}
          disabled={e.locked}
          onClick={() => {
            setCur(e.id);
            play('page');
          }}
        >
          <span className="idx-label">
            {e.locked && '× '}
            {e.label}
          </span>
          {e.meta && <span className="idx-meta">{e.meta}</span>}
        </button>
      ))}
    </div>
  );

  return (
    <div className="archive">
      <header className="archive-head">
        <button onClick={onClose}>◂ 홈으로</button>
        <span className="archive-title">ARCHIVE // 기록 열람</span>
        <span className="muted small">W/S·방향키로 이동 · Esc 닫기</span>
      </header>
      <div className="archive-body">
        <nav className="archive-index" aria-label="인덱스">
          {section('지역', 'A', regions)}
          {section('수집 정보', 'B', infos)}
          {section('대화 기록', 'C', talks)}
        </nav>
        <div className="note">
          <div className="note-tab">FILE {fileNo}</div>
          <div className="note-paper">{cur ? <Page id={cur} state={state} me={me} onGo={setCur} /> : <p>열 수 있는 기록이 없다.</p>}</div>
        </div>
      </div>
    </div>
  );
}

/** 홈 오른쪽의 기록 열람 미니 보기. 누르면 그 항목으로 큰 화면이 열린다 */
export function ArchiveMini({ state, me, onOpen }: { state: TeamState; me: Slot; onOpen: (id?: string) => void }) {
  const [tab, setTab] = useState<'regions' | 'infos' | 'talks'>('regions');
  const idx = useMemo(() => buildIndex(state, me), [state, me]);
  const list = idx[tab].filter((e) => e.depth === 0 || !e.locked);
  return (
    <div className="archive-mini">
      <div className="mini-tabs">
        <button className={tab === 'regions' ? 'tab on' : 'tab'} onClick={() => setTab('regions')}>
          지역
        </button>
        <button className={tab === 'infos' ? 'tab on' : 'tab'} onClick={() => setTab('infos')}>
          정보
        </button>
        <button className={tab === 'talks' ? 'tab on' : 'tab'} onClick={() => setTab('talks')}>
          대화 기록
        </button>
      </div>
      <div className="mini-list">
        {list.map((e) => (
          <button
            key={e.id}
            className={`idx-item d${e.depth} ${e.locked ? 'locked' : ''}`}
            disabled={e.locked}
            onClick={() => onOpen(e.id)}
          >
            <span className="idx-label">
              {e.locked && '× '}
              {e.label}
            </span>
            {e.meta && <span className="idx-meta">{e.meta}</span>}
          </button>
        ))}
      </div>
      <button className="primary mini-open" onClick={() => onOpen()}>
        기록 열람 열기 ▸
      </button>
    </div>
  );
}
