import { useCallback, useEffect, useRef, useState } from 'react';
import { AREAS, findActivity, findPlace, STATS, type Area } from '../game/content';
import { activityOpen, other, samePlace } from '../game/rules';
import { PART_NAMES, type Action, type Character, type Slot, type TeamState } from '../game/types';
import { CharacterEditor } from './CharacterEditor';
import { ChatPanel } from './ChatPanel';
import { NodeMap, SectionMap, type Marker } from './NodeMap';
import { Sprite } from './Sprite';
import { isReceiving, radioNoise, CHANNEL, SceneStatic } from './radio';
import { Win } from './Win';
import { play } from './sound';
import { ArchiveMini, ArchiveView } from './Archive';
import { BattleView } from './Battle';
import { setTrack } from './music';
import { dayLabel, EndingView, GrowthPanel, HomeView, NIGHT_CLOCK, PART_CLOCK, RoomView, Transition, type TransitionInfo } from './Screens';

/** 초상: 올린 스탠딩(표정)이 있으면 그것, 없으면 SD 도트 */
function Portrait({ character, expression }: { character: Character; expression?: string }) {
  const standing = character.expressions.find((x) => x.name === expression) ?? character.expressions[0];
  return (
    <div className="portrait">
      {standing ? <img src={standing.src} alt={`${character.name} ${standing.name}`} /> : <Sprite character={character} scale={2} />}
    </div>
  );
}

/** 이번 파트에 그 사람이 마지막으로 쓴 표정 */
function lastExpression(state: TeamState, slot: Slot) {
  return [...state.messages]
    .reverse()
    .find((m) => m.from === slot && m.kind === 'talk' && m.day === state.day && m.part === state.part && !m.night)?.expression;
}

/** 대화 중 미연시처럼 크게 서는 인물 (스탠딩이 없으면 SD를 크게) */
function Stand({ character, expression, side, speaking }: { character: Character; expression?: string; side: 'left' | 'right'; speaking: boolean }) {
  const standing = character.expressions.find((x) => x.name === expression) ?? character.expressions[0];
  return (
    <div className={`vn-stand ${side} ${speaking ? 'speaking' : ''} ${standing ? 'ld' : 'sd'}`}>
      {standing ? <img src={standing.src} alt={`${character.name} ${standing.name}`} /> : <Sprite character={character} scale={4} />}
    </div>
  );
}

/** 장소에 들어가면 보이는 장면: 장소 그림 + 거기 있는 사람. 대화 중이면 스탠딩이 크게 선다 */
function Scene({ state, me, receiving, talking }: { state: TeamState; me: Slot; receiving: boolean; talking: boolean }) {
  const place = findPlace(state.players[me]?.place);
  if (!place) return null;
  const here = (['A', 'B'] as Slot[]).filter((s) => state.players[s]?.place === place.id);
  const partnerSlot = other(me);
  const lastTalk = [...state.messages]
    .reverse()
    .find((m) => m.kind === 'talk' && m.day === state.day && m.part === state.part && !m.night);
  return (
    <div className={`scene ${talking ? 'vn' : ''}`}>
      {place.image ? (
        <img className="scene-image" src={place.image} alt={place.name} />
      ) : (
        <div className="scene-image empty">
          <span>{place.name} 그림 자리</span>
        </div>
      )}
      {receiving && <SceneStatic />}
      {talking ? (
        <div className="vn-stage">
          {state.players[partnerSlot] && (
            <Stand
              character={state.players[partnerSlot]!.character}
              expression={lastExpression(state, partnerSlot)}
              side="left"
              speaking={lastTalk?.from === partnerSlot}
            />
          )}
          <Stand character={state.players[me]!.character} expression={lastExpression(state, me)} side="right" speaking={!lastTalk || lastTalk.from === me} />
        </div>
      ) : (
        <div className="scene-people">
          {here.map((s) => (
            <Sprite key={s} character={state.players[s]!.character} />
          ))}
        </div>
      )}
      <span className="scene-label">
        {place.area} · {place.name}
      </span>
    </div>
  );
}

export function GameScreen({
  state,
  me,
  partnerOnline,
  dispatch,
  onLogout,
}: {
  state: TeamState;
  me: Slot;
  partnerOnline: boolean;
  dispatch: (a: Action) => string | null;
  onLogout: () => void;
}) {
  const mine = state.players[me]!;
  const partner = state.players[other(me)];
  const [area, setArea] = useState<Area>(findPlace(mine.place)?.area ?? '본청');
  const [editing, setEditing] = useState(false);
  /** 기록 열람 전체 화면 (열 항목 id) */
  const [archive, setArchive] = useState<{ at?: string } | null>(null);
  /** 열어 둔 소통 창: 대화 또는 무전 */
  const [comm, setComm] = useState<'talk' | 'radio' | null>(null);
  /** 창마다 마지막으로 본 메시지 시각 (안 읽은 표시용) */
  const [seen, setSeen] = useState({ talk: 0, radio: 0 });
  const [error, setError] = useState('');
  /** 고르는 단계에서 홈을 보는지 지도를 보는지 (이미 골랐으면 지도) */
  const [view, setView] = useState<'home' | 'map'>(mine.place ? 'map' : 'home');
  const [transition, setTransition] = useState<TransitionInfo | null>(() => ({
    key: Date.now(),
    tag: 'IAS TERMINAL v2.130',
    sfx: 'boot',
    big: '이상사회',
    lines: [
      `신원 확인 ........ ${mine.character.name}`,
      `파트너 링크 ...... ${partner ? partner.character.name : '대기'}`,
      `${dayLabel(state.day)} ${state.phase === 'night' ? NIGHT_CLOCK : PART_CLOCK[state.part]} · 본청 네트워크 접속 승인`,
    ],
  }));
  const endTransition = useCallback(() => setTransition(null), []);

  // 파트·하루가 바뀌면 전환 화면을 띄우고 홈(밤이면 개인실)으로 돌아간다
  const prev = useRef({ day: state.day, part: state.part, phase: state.phase });
  useEffect(() => {
    const p = prev.current;
    prev.current = { day: state.day, part: state.part, phase: state.phase };
    if (p.day === state.day && p.part === state.part && p.phase === state.phase) return;
    const key = Date.now();
    if (state.day !== p.day) {
      setTransition({
        key,
        tag: 'SYSTEM // DAY CHANGE',
        sfx: 'day',
        big: dayLabel(state.day),
        lines: [`${dayLabel(p.day)} 기록 저장 완료`, '소등 해제', `${PART_CLOCK[0]} 기상`],
      });
    } else if (state.phase === 'night' && p.phase !== 'night') {
      setTransition({
        key,
        tag: 'SYSTEM // CURFEW',
        sfx: 'part',
        big: `${NIGHT_CLOCK} 개인실`,
        lines: ['저녁 일정 종료', '개인실로 복귀합니다', '소등 전까지 무전 가능'],
      });
    } else if (state.part !== p.part) {
      setTransition({
        key,
        tag: 'SYSTEM // SCHEDULE',
        sfx: 'part',
        big: `${PART_CLOCK[state.part]} ${PART_NAMES[state.part]}`,
        lines: [`${PART_NAMES[p.part]} 일정 종료`, '홈 단말로 복귀합니다'],
      });
    }
    if (state.phase === 'choose' && (state.part !== p.part || state.day !== p.day)) setView('home');
  }, [state.day, state.part, state.phase]);

  const together = samePlace(state);
  const receiving = isReceiving(state, me);
  const canProgress = !!partner && partnerOnline;
  const place = findPlace(mine.place);
  const run = (a: Action) => {
    const err = dispatch(a);
    setError(err ?? '');
    if (err) return play('denied');
    if (a.type === 'sleep') play(a.asleep ? 'sleep' : 'wake');
    else if (a.type === 'choosePlace' || a.type === 'endPart' || a.type === 'doActivity') play('confirm');
  };

  const growth = useRef({ grade: mine.grade ?? 1, records: mine.records.length });
  useEffect(() => {
    const g = growth.current;
    growth.current = { grade: mine.grade ?? 1, records: mine.records.length };
    if ((mine.grade ?? 1) > g.grade) window.setTimeout(() => play('levelUp'), 250);
    else if (mine.records.length > g.records) window.setTimeout(() => play('record'), 250);
  }, [mine.grade, mine.records.length]);
  const isHome = state.phase === 'choose' && view === 'home';
  // 같은 공간이면 대화만, 떨어져 있으면 무전만. 홈에서는 둘 다 닫는다
  const canTalk = together && !isHome;
  const canRadio = !together && !isHome && !!partner;
  // 받은 말·무전, 등급 상승, 정보 발견 소리
  const msgCount = useRef(state.messages.length);
  useEffect(() => {
    const fresh = state.messages.slice(msgCount.current);
    msgCount.current = state.messages.length;
    const theirs = fresh.filter((m) => m.from !== me);
    if (theirs.some((m) => m.kind === 'radio')) {
      play('radioRx');
      // 무전이 오면 대사 창이 무전으로 바뀐다
      if (canRadio) setComm('radio');
    }
    else if (theirs.length) play('talk');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.messages, me]);
  useEffect(() => {
    if ((comm === 'talk' && !canTalk) || (comm === 'radio' && !canRadio)) setComm(null);
  }, [comm, canTalk, canRadio]);
  const fromPartner = state.messages.filter((m) => m.from !== me);
  const latest = (k: 'talk' | 'radio') =>
    Math.max(
      0,
      ...fromPartner
        .filter((m) => m.kind === k && (k === 'radio' || (m.day === state.day && m.part === state.part && !m.night)))
        .map((m) => m.at),
    );
  const unread = { talk: latest('talk') > seen.talk, radio: latest('radio') > seen.radio };
  useEffect(() => {
    if (comm && latest(comm) > seen[comm]) setSeen((x) => ({ ...x, [comm]: latest(comm) }));
  });

  // Q·E로 지도 탭(본청/외부) 넘기기
  useEffect(() => {
    if (state.phase !== 'choose' || view !== 'map' || editing) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (e.code !== 'KeyQ' && e.code !== 'KeyE') return;
      const step = e.code === 'KeyQ' ? -1 : 1;
      setArea((a) => AREAS[(AREAS.indexOf(a) + step + AREAS.length) % AREAS.length]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.phase, view, editing]);

  // 배경음: 화면에 따라 곡을 바꾼다
  const track =
    state.phase === 'battle'
      ? 'battle'
      : state.phase === 'night'
        ? 'night'
        : editing || archive || state.phase === 'ending' || (state.phase === 'choose' && view === 'home')
          ? 'home'
          : 'explore';
  useEffect(() => setTrack(track), [track]);
  useEffect(() => () => setTrack(null), []);

  if (editing) {
    return (
      <div className="center">
        <CharacterEditor
          initial={mine.character}
          submitLabel="저장"
          onCancel={() => setEditing(false)}
          onSubmit={(character: Character) => {
            run({ type: 'updateCharacter', slot: me, character });
            setEditing(false);
          }}
        />
      </div>
    );
  }

  if (archive) {
    return <ArchiveView state={state} me={me} initial={archive.at} onClose={() => setArchive(null)} />;
  }
  if (state.phase === 'ending') {
    return <EndingView state={state} me={me} onArchive={() => setArchive({})} onLogout={onLogout} />;
  }

  // 지도 표시: 내 선택은 늘 보이고, 상대 위치는 둘 다 고른 뒤에만 보인다
  const markers: Marker[] = (['A', 'B'] as Slot[]).flatMap((s) => {
    const pl = state.players[s];
    if (!pl?.place || (s !== me && state.phase !== 'act')) return [];
    return [{ place: pl.place, label: s === me ? '나' : pl.character.name, mine: s === me }];
  });
  const night = state.phase === 'night';
  const todayLog = night ? [] : mine.log.filter((l) => l.day === state.day && l.part === state.part);
  // 대사 창은 한 번에 한 종류만: 조사 / 대화 / 무전
  const mode: 'investigate' | 'talk' | 'radio' = comm ?? 'investigate';
  const lastTalk = [...state.messages]
    .reverse()
    .find((m) => m.kind === 'talk' && m.day === state.day && m.part === state.part && !m.night);
  const talkSpeaker = lastTalk ? state.players[lastTalk.from]?.character : undefined;
  const lastRadio = [...state.messages].reverse().find((m) => m.kind === 'radio');
  const radioSpeaker = lastRadio ? state.players[lastRadio.from]?.character : undefined;
  const pendingAct = mine.pending ? findActivity(mine.place ?? '', mine.pending) : undefined;
  const sharedNow = !!pendingAct?.choice?.shared && together && partner?.pending === mine.pending;
  const picks = mine.pending ? state.shared?.[mine.pending] : undefined;
  const myPick = sharedNow ? picks?.[me] : undefined;
  const theirPicked = sharedNow && !!picks?.[other(me)];

  const hint = night
    ? mine.asleep
      ? '잠들었다. 파트너도 잠들면 다음 날이 된다.'
      : '저녁 일정이 끝나 개인실로 돌아왔다. 잠들기 전까지 무전을 할 수 있다. 침대를 누르면 잠든다.'
    : state.phase === 'choose' && view === 'home'
      ? `${PART_NAMES[state.part]} 일정은 조사다. 단말에서 조사하기를 고른다.`
      : state.phase === 'choose'
      ? mine.place
        ? `${findPlace(mine.place)?.name}(으)로 가기로 했다. 파트너의 선택을 기다린다.`
        : '이번 파트에 갈 곳을 지도에서 고른다.'
      : together
        ? `${partner?.character.name}도 여기 있다.`
        : '혼자 있다.';

  return (
    <div className="game">
      {transition && <Transition info={transition} onDone={endTransition} />}
      <div className="col-main">
        {!canProgress && (
          <div className="banner">
            {partner
              ? '일상은 둘이 함께 접속해 있어야 진행돼요. 파트너가 들어오면 이어서 할 수 있어요.'
              : `파트너가 아직 들어오지 않았어요. 같은 파트너 코드(${state.code})로 들어오면 시작돼요.`}
          </div>
        )}

        {state.phase === 'battle' && state.battle ? (
          <BattleView state={state} me={me} run={run} />
        ) : (
        <>
        {night ? (
          <Win title="room.view" className="view">
            <RoomView
              state={state}
              me={me}
              character={mine.character}
              asleep={!!mine.asleep}
              onSleep={(asleep) => run({ type: 'sleep', slot: me, asleep })}
            />
          </Win>
        ) : state.phase === 'choose' && view === 'home' ? (
          <Win title="home.sys" className="view">
            <HomeView
              state={state}
              me={me}
              partnerOnline={partnerOnline}
              canProgress={canProgress}
              onInvestigate={() => setView('map')}
              onRecords={() => setArchive({})}
              onCharacter={() => setEditing(true)}
              onLogout={onLogout}
            />
          </Win>
        ) : state.phase === 'choose' ? (
          <Win
            title="map.view"
            className="view"
            extra={
              <span className="tabs">
                <button className="tab" onClick={() => setView('home')}>
                  ◂ 홈
                </button>
                {AREAS.map((a) => (
                  <button key={a} className={a === area ? 'tab on' : 'tab'} onClick={() => setArea(a)}>
                    {a}
                  </button>
                ))}
              </span>
            }
          >
            {area === '본청' ? (
              <SectionMap
                grade={mine.grade ?? 1}
                current={mine.place}
                visited={mine.visited ?? []}
                markers={markers}
                disabled={!canProgress}
                onPick={(id) => run({ type: 'choosePlace', slot: me, place: id })}
              />
            ) : (
              <NodeMap
                area={area}
                current={mine.place}
                visited={mine.visited ?? []}
                markers={markers}
                disabled={!canProgress}
                onPick={(id) => run({ type: 'choosePlace', slot: me, place: id })}
              />
            )}
            <p className="map-keys">WASD·방향키로 고르고 Enter로 이동 · Q/E 지도 바꾸기</p>
          </Win>
        ) : (
          <Win title="scene.view" className="view">
            <Scene state={state} me={me} receiving={receiving} talking={comm === 'talk'} />
          </Win>
        )}

        {isHome ? (
          <Win title="status.log" className="dialogue">
            <GrowthPanel player={mine} teamFlags={state.flags} />
          </Win>
        ) : (
        <Win
          title={mode === 'talk' ? '대화.log' : mode === 'radio' ? '무전.log' : '조사.log'}
          className={`dialogue mode-${mode}`}
          extra={
            mode !== 'investigate' ? (
              <button className="tab" onClick={() => setComm(null)}>
                ◂ 조사로
              </button>
            ) : undefined
          }
        >
          {mode === 'talk' ? (
            <div className="dialogue-row">
              {!(talkSpeaker ?? mine.character).expressions.length && <Portrait character={talkSpeaker ?? mine.character} />}
              <div className="dialogue-text">
                {lastTalk ? (
                  <>
                    <span className="speaker nameplate">{talkSpeaker?.name}</span>
                    <p className="talk-line">{lastTalk.text}</p>
                  </>
                ) : (
                  <p className="muted">{partner?.character.name}와(과) 마주 섰다. 오른쪽 대화 창에서 말을 건다.</p>
                )}
              </div>
            </div>
          ) : mode === 'radio' ? (
            <div className="dialogue-row">
              <Portrait character={radioSpeaker ?? mine.character} />
              <div className="dialogue-text">
                {lastRadio ? (
                  <>
                    <span className={`speaker ${receiving ? 'receiving' : ''}`}>
                      {receiving ? '— 무전 수신 —' : `${radioSpeaker?.name} (무전)`}
                    </span>
                    <p className="radio">
                      "{lastRadio.from !== me ? radioNoise(lastRadio.text, lastRadio.id) : lastRadio.text}"
                    </p>
                    <p className="muted small">
                      {dayLabel(lastRadio.day)} {lastRadio.night ? '밤' : PART_NAMES[lastRadio.part]} · 지난 무전은 오른쪽 무전 창을 위로 올려 본다.
                    </p>
                  </>
                ) : (
                  <p className="muted">채널을 열었다. 아직 들어온 무전이 없다.</p>
                )}
              </div>
            </div>
          ) : (
            <div className="dialogue-row">
              <Portrait character={mine.character} />
              <div className="dialogue-text">
                <p className="muted">{hint}</p>
                {todayLog.length > 0 && (
                  <ul className="log">
                    {todayLog.map((l, i) => (
                      <li key={i} className={l.kind}>
                        {l.kind === 'choice' ? `▸ ${l.text}` : l.text}
                      </li>
                    ))}
                  </ul>
                )}
                {pendingAct?.choice && (
                  <div className="choice-box">
                    <p className="choice-prompt">
                      {sharedNow && <span className="shared-tag">함께 고르기</span>} {pendingAct.choice.prompt}
                    </p>
                    <div className="choice-options">
                      {pendingAct.choice.options.map((o, i) => (
                        <button
                          key={o.id}
                          className={myPick === o.id ? 'option on' : 'option'}
                          disabled={!!myPick || !canProgress}
                          onClick={() => run({ type: 'choose', slot: me, option: o.id })}
                        >
                          <span className="option-no">{i + 1}</span> {o.label}
                          <StatTags set={o.set} />
                        </button>
                      ))}
                    </div>
                    {sharedNow && (
                      <p className="muted small">
                        {myPick ? '골랐다. ' : ''}
                        {partner?.character.name}: {theirPicked ? '골랐다' : '고르는 중'}
                      </p>
                    )}
                    {sharedNow && pendingAct?.choice?.split?.set && (
                      <p className="muted small">
                        둘의 답이 엇갈리면 <StatTags set={pendingAct.choice.split.set} />
                      </p>
                    )}
                  </div>
                )}
                {state.phase === 'act' && (
                  <div className="choices">
                    {place?.activities
                      .filter((a) => activityOpen(state, a.requires))
                      .map((a) => {
                        const done = !!mine.done?.includes(a.id);
                        return (
                          <button
                            key={a.id}
                            className={done ? 'choice done' : 'choice'}
                            disabled={done || !!mine.pending || mine.partDone || !canProgress}
                            onClick={() => run({ type: 'doActivity', slot: me, activity: a.id })}
                          >
                            {a.label}
                            {a.choice && !done && <span className="has-choice"> ◆</span>}
                          </button>
                        );
                      })}
                    <span className="spacer" />
                    <button
                      className="primary"
                      disabled={mine.partDone || !!mine.pending || !canProgress}
                      onClick={() => run({ type: 'endPart', slot: me })}
                    >
                      {mine.partDone ? '파트너 기다리는 중' : state.part === 2 ? '하루 마치기' : '이번 파트 마치기'}
                    </button>
                  </div>
                )}
                {night && (
                  <div className="choices">
                    <span className="spacer" />
                    {mine.asleep ? (
                      <button onClick={() => run({ type: 'sleep', slot: me, asleep: false })}>일어나기</button>
                    ) : (
                      <button className="primary" onClick={() => run({ type: 'sleep', slot: me, asleep: true })}>
                        침대에 눕기
                      </button>
                    )}
                  </div>
                )}
                {error && <p className="error">{error}</p>}
              </div>
            </div>
          )}
        </Win>
        )}
        </>
        )}
      </div>

      <div className="col-side">
        <Win title="IDENTITY.card" className="identity">
          <div className="id-row">
            <div className="id-sd">
              <Sprite character={mine.character} scale={2} />
            </div>
            <dl>
              <dt>이름</dt>
              <dd>{mine.character.name}</dd>
              <dt>파트너</dt>
              <dd>
                {partner ? (
                  <span className={partnerOnline ? 'presence on' : 'presence'}>
                    {partner.character.name} {partnerOnline ? '접속 중' : '접속 안 함'}
                  </span>
                ) : (
                  '기다리는 중'
                )}
              </dd>
              <dt>일자</dt>
              <dd>
                {dayLabel(state.day)} · {night ? '밤' : PART_NAMES[state.part]}
              </dd>
              <dt>권한</dt>
              <dd>등급 {mine.grade ?? 1}</dd>
            </dl>
          </div>
          <div className="id-links">
            <button className="link" onClick={() => setArchive({})}>
              기록 열람
            </button>
            <button className="link" onClick={() => setEditing(true)}>
              캐릭터
            </button>
            <button className="link" onClick={onLogout}>
              나가기
            </button>
          </div>
        </Win>

        {isHome ? (
          <Win title="archive.idx" className="archive-win">
            <ArchiveMini state={state} me={me} onOpen={(at) => setArchive({ at })} />
          </Win>
        ) : (
          <>
            <div className="comm-dock">
              <button
                className={`dock-btn radio ${comm === 'radio' ? 'on' : ''} ${unread.radio && comm !== 'radio' ? 'unread' : ''}`}
                disabled={!canRadio}
                onClick={() => {
                  play(comm === 'radio' ? 'radioOff' : 'radioOn');
                  setComm(comm === 'radio' ? null : 'radio');
                }}
                title={together ? '같은 공간에서는 직접 말한다' : undefined}
              >
                ≋ 무전 {unread.radio && comm !== 'radio' && <span className="badge">수신</span>}
              </button>
              <button
                className={`dock-btn talk ${comm === 'talk' ? 'on' : ''} ${unread.talk && comm !== 'talk' ? 'unread' : ''}`}
                disabled={!canTalk}
                onClick={() => setComm(comm === 'talk' ? null : 'talk')}
                title={!together ? '같은 장소에 있을 때만 대화할 수 있다' : undefined}
              >
                ▤ 대화 {unread.talk && comm !== 'talk' && <span className="badge">새 말</span>}
              </button>
            </div>
            {comm && partner && (
              <Win
                title={comm === 'talk' ? `대화 — ${place?.name} · ${dayLabel(state.day)} ${PART_NAMES[state.part]}` : `무전 — ${CHANNEL}`}
                className={`chat-win ${comm}`}
                extra={comm === 'radio' && receiving ? <span className="rx">● 수신 중</span> : undefined}
              >
                <ChatPanel
                  state={state}
                  me={me}
                  kind={comm}
                  onShare={(record, parts) => {
                    const err = dispatch({ type: 'shareRecord', slot: me, record, parts, id: crypto.randomUUID(), at: Date.now() });
                    play(err ? 'denied' : 'record');
                    return err;
                  }}
                  onSend={(kind, text, expression) => {
                    const err = dispatch({ type: 'say', slot: me, kind, text, expression, id: crypto.randomUUID(), at: Date.now() });
                    play(err ? 'denied' : kind === 'radio' ? 'radioSend' : 'talk');
                    return err;
                  }}
                />
              </Win>
            )}
            {!comm && (
              <p className="muted small comm-hint">
                {!partner
                  ? '파트너가 들어오면 소통할 수 있다.'
                  : together
                    ? '같은 장소에 있다. 대화를 켜면 새 대화 창이 열린다.'
                    : '떨어져 있다. 무전을 켜면 지난 무전도 위로 올려 볼 수 있다.'}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** 선택지 옆에 오르내리는 개인 수치 표시 (의심 +1 등). STATS에 없는 루트 값은 숨긴다 */
function StatTags({ set }: { set?: Record<string, number> }) {
  if (!set) return null;
  const tags = STATS.filter((st) => set[st.flag]);
  if (!tags.length) return null;
  return (
    <span className="stat-tags">
      {tags.map((st) => (
        <span key={st.flag} className={`stat-tag st-${st.flag}`}>
          {st.label} {set[st.flag] > 0 ? '+' : ''}
          {set[st.flag]}
        </span>
      ))}
    </span>
  );
}
