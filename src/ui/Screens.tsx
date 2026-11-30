import { useEffect, type ReactNode } from 'react';
import { PART_NAMES, type Character, type PlayerState, type Slot, type TeamState } from '../game/types';
import { ENDINGS, STATS, EXP, findEnding, GRADE_EXP, img, MAX_GRADE, PLACES, TRUST } from '../game/content';
import { Sprite } from './Sprite';
import { play, type Sfx } from './sound';

/** 파트별 시각 (화면 연출용) */
export const PART_CLOCK = ['08:00', '12:00', '18:00'] as const;
export const NIGHT_CLOCK = '22:00';
export const dayLabel = (d: number) => `DAY ${String(d).padStart(2, '0')}`;

export function clockOf(state: TeamState) {
  return state.phase === 'night' ? NIGHT_CLOCK : PART_CLOCK[state.part];
}
export function partLabel(state: TeamState) {
  return state.phase === 'night' ? '밤' : PART_NAMES[state.part];
}

/** 모서리를 깎은 SF 틀 (테두리 한 겹) */
export function Cut({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div className={`cut ${className}`}>
      <div className="cut-in">{children}</div>
    </div>
  );
}

/** 칸으로 나뉜 막대 */
export function SegBar({ value, total, className = '' }: { value: number; total: number; className?: string }) {
  return (
    <span className={`seg-bar ${className}`} aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < value ? 'on' : ''} />
      ))}
    </span>
  );
}

export interface TransitionInfo {
  key: number;
  big: string;
  lines: string[];
  /** 큰 글씨 위의 작은 머리말 */
  tag: string;
  /** 큰 글씨가 뜰 때 나는 소리 */
  sfx: Sfx;
}

/** 접속·파트 넘김·하루 넘김 전환 화면. 누르거나 아무 키나 누르면 넘어간다 */
export function Transition({ info, onDone }: { info: TransitionInfo; onDone: () => void }) {
  useEffect(() => {
    // 줄마다 타자 소리, 마지막에 큰 글씨 소리
    const ticks = info.lines.map((_, i) => window.setTimeout(() => play('type'), i * 260));
    ticks.push(window.setTimeout(() => play(info.sfx), info.lines.length * 260));
    const t = window.setTimeout(onDone, 2600);
    const key = () => onDone();
    window.addEventListener('keydown', key);
    return () => {
      window.clearTimeout(t);
      ticks.forEach((x) => window.clearTimeout(x));
      window.removeEventListener('keydown', key);
    };
  }, [info.key, onDone]);
  return (
    <div className="transition" onClick={onDone} role="dialog" aria-label={info.big}>
      <div className="tr-box">
        <span className="tr-tag">{info.tag}</span>
        <div className="tr-lines">
          {info.lines.map((l, i) => (
            <p key={i} style={{ animationDelay: `${i * 260}ms` }}>
              <span className="tr-caret">&gt;</span> {l}
            </p>
          ))}
        </div>
        <h1 className="tr-big" style={{ animationDelay: `${info.lines.length * 260}ms` }}>
          {info.big}
        </h1>
        <div className="tr-load">
          <span className="tr-fill" />
        </div>
        <span className="tr-skip">누르면 넘어가기</span>
      </div>
    </div>
  );
}

const NOTICES = ['(임시) 본청 3층 이상은 권한 등급이 필요합니다.', '(임시) 소등은 22:00. 무전은 소등 전까지 가능합니다.', '(임시) 서고 출입 기록이 갱신되었습니다.'];

/** 홈: 게임에 들어오면 처음 보는 본청 개인 단말 화면 */
export function HomeView({
  state,
  me,
  partnerOnline,
  canProgress,
  onInvestigate,
  onRecords,
  onCharacter,
  onLogout,
}: {
  state: TeamState;
  me: Slot;
  partnerOnline: boolean;
  canProgress: boolean;
  onInvestigate: () => void;
  onRecords: () => void;
  onCharacter: () => void;
  onLogout: () => void;
}) {
  const mine = state.players[me]!;
  const partner = state.players[me === 'A' ? 'B' : 'A'];
  const standing = mine.character.expressions[0];
  const schedule = [...PART_NAMES, '밤'];
  const nowIdx = state.phase === 'night' ? 3 : state.part;
  const partnerState = !partner
    ? '파트너 코드로 들어오기를 기다리는 중'
    : !partnerOnline
      ? '접속 끊김'
      : partner.place
        ? '조사 장소 선택 완료'
        : '단말 대기 중';

  const menu: [string, string, string, () => void][] = [
    ['01', '조사하기', `${PART_NAMES[state.part]} 조사 일정 · 지도에서 갈 곳을 고른다`, onInvestigate],
    ['02', '기록 열람', `찾은 기록 ${mine.records.length}건 · 나만 볼 수 있다`, onRecords],
    ['03', '캐릭터 정비', 'SD·스탠딩·이름 바꾸기', onCharacter],
    ['04', '접속 종료', '로그인 화면으로', onLogout],
  ];

  return (
    <div className="home">
      <div className="home-head">
        <span className="home-sys">IAS-TERMINAL // 본청 개인 단말</span>
        <span className="home-clock">
          {dayLabel(state.day)} <b>{clockOf(state)}</b> {partLabel(state)}
        </span>
      </div>
      <div className="stripes" aria-hidden />

      <div className="home-grid">
        <Cut className="operator">
          <span className="hud-label">OPERATOR</span>
          <div className="op-figure">
            {standing ? <img src={standing.src} alt={mine.character.name} /> : <Sprite character={mine.character} scale={3} />}
          </div>
          <div className="op-meta">
            <b>{mine.character.name}</b>
            <span>
              열람 권한 {mine.grade ?? 1}등급 · 기록 {mine.records.length}
            </span>
          </div>
        </Cut>

        <div className="home-menu">
          <span className="hud-label">MENU</span>
          {menu.map(([no, label, sub, fn], i) => (
            <button
              key={no}
              className={`menu-item ${i === 0 ? 'main' : ''}`}
              onClick={fn}
              disabled={i === 0 && !canProgress}
            >
              <span className="menu-no">{no}</span>
              <span className="menu-text">
                <b>{label}</b>
                <small>{i === 0 && !canProgress ? '파트너가 접속해 있어야 조사할 수 있다' : sub}</small>
              </span>
              <span className="menu-arrow" aria-hidden>
                ▸
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="home-row">
        <Cut className="schedule">
          <span className="hud-label">SCHEDULE · {dayLabel(state.day)}</span>
          <ol>
            {schedule.map((n, i) => (
              <li key={n} className={i < nowIdx ? 'done' : i === nowIdx ? 'now' : ''}>
                <span>{i < 3 ? PART_CLOCK[i] : NIGHT_CLOCK}</span>
                <b>{n}</b>
                <small>{i < 3 ? '조사' : '개인실'}</small>
              </li>
            ))}
          </ol>
        </Cut>
        <Cut className="link-card">
          <span className="hud-label">PARTNER_LINK</span>
          {partner ? (
            <div className="link-row">
              <Sprite character={partner.character} scale={1} />
              <div>
                <b>{partner.character.name}</b>
                <span className={partnerOnline ? 'presence on' : 'presence'}>{partnerState}</span>
                <SegBar value={partnerOnline ? 5 : 1} total={5} className="signal" />
              </div>
            </div>
          ) : (
            <p className="muted">{partnerState}</p>
          )}
        </Cut>
        <Cut className="notice">
          <span className="hud-label">NOTICE</span>
          <ul>
            {NOTICES.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Cut>
      </div>
    </div>
  );
}

/** 침대 자리 (dorm.png 384×216 기준) */
const BEDS: [number, number, number, number][] = [
  [18, 118, 124, 66],
  [238, 120, 128, 68],
];
const pct = (v: number, max: number) => `${(v / max) * 100}%`;

/** 밤의 개인실. 침대를 누르면 잠든다 */
export function RoomView({
  state,
  me,
  character,
  asleep,
  onSleep,
}: {
  state: TeamState;
  me: Slot;
  character: Character;
  asleep: boolean;
  onSleep: (v: boolean) => void;
}) {
  const partner = state.players[me === 'A' ? 'B' : 'A'];
  return (
    <div className={`scene room ${asleep ? 'asleep' : ''}`}>
      <img className="scene-image" src={img('dorm')} alt="개인실" />
      <div className="night-tint" aria-hidden />
      {BEDS.map(([x, y, w, h], i) => (
        <button
          key={i}
          className="bed"
          style={{ left: pct(x, 384), top: pct(y, 216), width: pct(w, 384), height: pct(h, 216) }}
          onClick={() => onSleep(true)}
          disabled={asleep}
          aria-label="침대에 눕기"
        >
          <span>침대 · 잠들기</span>
        </button>
      ))}
      {!asleep && (
        <div className="scene-people">
          <Sprite character={character} />
        </div>
      )}
      <span className="scene-label">
        개인실 · {NIGHT_CLOCK} 소등 전
      </span>
      {asleep && (
        <div className="sleep-cover">
          <span className="zzz">Z z z</span>
          <p>{partner?.asleep ? '' : `${partner?.character.name ?? '파트너'}이(가) 잠들기를 기다린다.`}</p>
          <button onClick={() => onSleep(false)}>일어나기</button>
        </div>
      )}
    </div>
  );
}

/** 홈 아래: 열람 권한 등급과 경험치 현황 */
export function GrowthPanel({ player, teamFlags }: { player: PlayerState; teamFlags?: Record<string, number> }) {
  const exp = player.exp ?? 0;
  const grade = player.grade ?? 1;
  const max = grade >= MAX_GRADE;
  const from = GRADE_EXP[grade] ?? 0;
  const to = max ? from : GRADE_EXP[grade + 1];
  const segs = 20;
  const filled = max ? segs : Math.floor(((exp - from) / (to - from)) * segs);
  const unlocks = Array.from({ length: MAX_GRADE }, (_, i) => i + 1).map((g) => ({
    g,
    floors: PLACES.filter((p) => p.grade === g).map((p) => p.name),
  }));
  return (
    <div className="growth">
      <div className="growth-grade">
        <span className="hud-label">CLEARANCE</span>
        <b>{grade}</b>
        <small>등급</small>
      </div>
      <div className="growth-main">
        <span className="hud-label">EXP</span>
        <div className="growth-bar">
          <SegBar value={filled} total={segs} className="big" />
          <span>
            {exp}
            {!max && ` / ${to}`}
          </span>
        </div>
        <p className="muted small">
          {max ? '최고 등급이다.' : `다음 등급까지 ${to - exp}`} · (임시) 새 장소 +{EXP.newPlace} · 활동 +{EXP.activity} · 정보 발견 +
          {EXP.record} · 밤 화제 +{EXP.topic} · 신뢰는 한 파트에 서로 말을 주고받으면 +1
        </p>
        <div className="stats">
          <div className="stat stat-trust">
            <span className="stat-label">{TRUST.label}</span>
            <SegBar value={Math.min(teamFlags?.[TRUST.flag] ?? 0, TRUST.max)} total={TRUST.max} className="stat-bar" />
            <span className="stat-num">{teamFlags?.[TRUST.flag] ?? 0}</span>
          </div>
          {STATS.map((st) => {
            const v = player.flags?.[st.flag] ?? 0;
            return (
              <div key={st.flag} className={`stat stat-${st.flag}`}>
                <span className="stat-label">{st.label}</span>
                <SegBar value={Math.min(v, st.max)} total={st.max} className="stat-bar" />
                <span className="stat-num">{v}</span>
              </div>
            );
          })}
        </div>
        <ol className="growth-steps">
          {unlocks.map(({ g, floors }) => (
            <li key={g} className={g <= grade ? 'got' : ''}>
              <b>{g}등급</b>
              <span>{floors.length ? floors.join(', ') : g === 1 ? '기본 층' : '—'}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** 엔딩 화면: 루트에 따라 정해진 엔딩과, 지금까지 고른 선택지 */
export function EndingView({
  state,
  me,
  onArchive,
  onLogout,
}: {
  state: TeamState;
  me: Slot;
  onArchive: () => void;
  onLogout: () => void;
}) {
  const ending = findEnding(state.ending);
  const mine = state.players[me]!;
  const partner = state.players[me === 'A' ? 'B' : 'A'];
  const picks = mine.log.filter((l) => l.kind === 'choice');
  const no = ENDINGS.findIndex((e) => e.id === ending?.id) + 1;
  useEffect(() => {
    play('day');
  }, []);
  return (
    <div className="ending">
      <div className="ending-box">
        <span className="tr-tag">
          ENDING {String(no).padStart(2, '0')} / {String(ENDINGS.length).padStart(2, '0')} · {mine.character.name} & {partner?.character.name}
        </span>
        <h1 className="ending-title">{ending?.title}</h1>
        <div className="ending-text">
          {ending?.text.map((t, i) => (
            <p key={i} style={{ animationDelay: `${400 + i * 900}ms` }}>
              {t}
            </p>
          ))}
        </div>
        {picks.length > 0 && (
          <div className="ending-route">
            <span className="hud-label">ROUTE · 내가 고른 것</span>
            <ol>
              {picks.map((l, i) => (
                <li key={i}>
                  <span>
                    {dayLabel(l.day)} {PART_NAMES[l.part]}
                  </span>{' '}
                  {l.text}
                </li>
              ))}
            </ol>
          </div>
        )}
        <div className="ending-buttons">
          <button onClick={onArchive}>기록 열람</button>
          <button className="primary" onClick={onLogout}>
            접속 종료
          </button>
        </div>
      </div>
    </div>
  );
}
