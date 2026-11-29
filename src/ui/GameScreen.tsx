import { useEffect, useState } from 'react';
import { AREAS, findPlace, findRecord, type Area } from '../game/content';
import { other, samePlace } from '../game/rules';
import { PART_NAMES, type Action, type Character, type Slot, type TeamState } from '../game/types';
import { CharacterEditor } from './CharacterEditor';
import { ChatPanel } from './ChatPanel';
import { NodeMap, SectionMap, type Marker } from './NodeMap';
import { Sprite } from './Sprite';
import { isReceiving, radioNoise, CHANNEL, SceneStatic } from './radio';
import { Win } from './Win';

/** 초상: 올린 스탠딩(표정)이 있으면 그것, 없으면 SD 도트 */
function Portrait({ character, expression }: { character: Character; expression?: string }) {
  const standing = character.expressions.find((x) => x.name === expression) ?? character.expressions[0];
  return (
    <div className="portrait">
      {standing ? <img src={standing.src} alt={`${character.name} ${standing.name}`} /> : <Sprite character={character} scale={2} />}
    </div>
  );
}

/** 장소에 들어가면 보이는 장면: 장소 그림 + 거기 있는 사람의 SD */
function Scene({ state, me, receiving }: { state: TeamState; me: Slot; receiving: boolean }) {
  const place = findPlace(state.players[me]?.place);
  if (!place) return null;
  const here = (['A', 'B'] as Slot[]).filter((s) => state.players[s]?.place === place.id);
  return (
    <div className="scene">
      {place.image ? (
        <img className="scene-image" src={place.image} alt={place.name} />
      ) : (
        <div className="scene-image empty">
          <span>{place.name} 그림 자리</span>
        </div>
      )}
      {receiving && <SceneStatic />}
      <div className="scene-people">
        {here.map((s) => (
          <Sprite key={s} character={state.players[s]!.character} />
        ))}
      </div>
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
  const [showRecords, setShowRecords] = useState(false);
  const [error, setError] = useState('');

  const together = samePlace(state);
  const receiving = isReceiving(state, me);
  const canProgress = !!partner && partnerOnline;
  const place = findPlace(mine.place);
  const run = (a: Action) => setError(dispatch(a) ?? '');

  // Q·E로 지도 탭(본청/외부) 넘기기
  useEffect(() => {
    if (state.phase !== 'choose' || editing) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (e.code !== 'KeyQ' && e.code !== 'KeyE') return;
      const step = e.code === 'KeyQ' ? -1 : 1;
      setArea((a) => AREAS[(AREAS.indexOf(a) + step + AREAS.length) % AREAS.length]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.phase, editing]);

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

  // 지도 표시: 내 선택은 늘 보이고, 상대 위치는 둘 다 고른 뒤에만 보인다
  const markers: Marker[] = (['A', 'B'] as Slot[]).flatMap((s) => {
    const pl = state.players[s];
    if (!pl?.place || (s !== me && state.phase !== 'act')) return [];
    return [{ place: pl.place, label: s === me ? '나' : pl.character.name, mine: s === me }];
  });
  const todayLog = mine.log.filter((l) => l.day === state.day && l.part === state.part);
  const lastLine = [...state.messages].reverse().find((m) => m.day === state.day && m.part === state.part);
  const speaker = lastLine ? state.players[lastLine.from]?.character : undefined;

  const hint =
    state.phase === 'choose'
      ? mine.place
        ? `${findPlace(mine.place)?.name}(으)로 가기로 했다. 파트너의 선택을 기다린다.`
        : '이번 파트에 갈 곳을 지도에서 고른다.'
      : together
        ? `${partner?.character.name}도 여기 있다.`
        : '혼자 있다.';

  return (
    <div className="game">
      <div className="col-main">
        {!canProgress && (
          <div className="banner">
            {partner
              ? '일상은 둘이 함께 접속해 있어야 진행돼요. 파트너가 들어오면 이어서 할 수 있어요.'
              : `파트너가 아직 들어오지 않았어요. 같은 파트너 코드(${state.code})로 들어오면 시작돼요.`}
          </div>
        )}

        {state.phase === 'choose' ? (
          <Win
            title="map.view"
            className="view"
            extra={
              <span className="tabs">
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
            <Scene state={state} me={me} receiving={receiving} />
          </Win>
        )}

        <Win title="대사.log" className="dialogue">
          <div className="dialogue-row">
            <Portrait character={speaker ?? mine.character} expression={lastLine?.expression} />
            <div className="dialogue-text">
              {receiving && lastLine ? (
                <>
                  <span className="speaker receiving">— 무전 수신 —</span>
                  <p>{speaker?.name}의 무전이 들어왔다. 잡음이 섞여 있다.</p>
                  <p className="radio">"{radioNoise(lastLine.text, lastLine.id)}"</p>
                </>
              ) : (
                <>
                  <span className="speaker">
                    {speaker ? speaker.name : mine.character.name}
                    {lastLine?.kind === 'radio' && ' (무전)'}
                  </span>
                  {lastLine ? (
                    <p className={lastLine.kind}>
                      "{lastLine.kind === 'radio' && lastLine.from !== me ? radioNoise(lastLine.text, lastLine.id) : lastLine.text}"
                    </p>
                  ) : (
                    <p className="muted">{hint}</p>
                  )}
                </>
              )}
              {lastLine && <p className="muted small">{hint}</p>}
              {todayLog.length > 0 && (
                <ul className="log">
                  {todayLog.map((l, i) => (
                    <li key={i} className={l.kind}>
                      {l.text}
                    </li>
                  ))}
                </ul>
              )}
              {state.phase === 'act' && (
                <div className="choices">
                  {place?.activities.map((a) => (
                    <button
                      key={a.id}
                      className={mine.activity === a.id ? 'choice done' : 'choice'}
                      disabled={!!mine.activity || !canProgress}
                      onClick={() => run({ type: 'doActivity', slot: me, activity: a.id })}
                    >
                      {a.label}
                    </button>
                  ))}
                  <span className="spacer" />
                  <button
                    className="primary"
                    disabled={mine.partDone || !canProgress}
                    onClick={() => run({ type: 'endPart', slot: me })}
                  >
                    {mine.partDone ? '파트너 기다리는 중' : state.part === 2 ? '하루 마치기' : '이번 파트 마치기'}
                  </button>
                </div>
              )}
              {error && <p className="error">{error}</p>}
            </div>
          </div>
        </Win>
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
                DAY {String(state.day).padStart(2, '0')} · {PART_NAMES[state.part]}
              </dd>
              <dt>권한</dt>
              <dd>등급 {mine.grade ?? 1}</dd>
            </dl>
          </div>
          <div className="id-links">
            <button className="link" onClick={() => setShowRecords(!showRecords)}>
              내 기록 ({mine.records.length})
            </button>
            <button className="link" onClick={() => setEditing(true)}>
              캐릭터
            </button>
            <button className="link" onClick={onLogout}>
              나가기
            </button>
          </div>
        </Win>

        {showRecords && (
          <Win title="records.txt" className="records">
            <p className="hint">여기 있는 기록은 나만 볼 수 있어요.</p>
            {mine.records.length === 0 && <p className="muted">아직 찾은 기록이 없어요.</p>}
            {mine.records.map((id) => {
              const r = findRecord(id);
              return (
                <article key={id}>
                  <h4>{r?.title}</h4>
                  <p>{r?.body}</p>
                </article>
              );
            })}
          </Win>
        )}

        <Win
          title={together ? `대화 - ${place?.name}` : `무전 — ${CHANNEL}`}
          className={`chat-win ${together ? 'talk' : 'radio'}`}
          extra={!together && receiving ? <span className="rx">● 수신 중</span> : undefined}
        >
          {partner ? (
            <ChatPanel
              state={state}
              me={me}
              onSend={(kind, text, expression) =>
                dispatch({ type: 'say', slot: me, kind, text, expression, id: crypto.randomUUID(), at: Date.now() })
              }
            />
          ) : (
            <p className="muted pad">파트너가 들어오면 대화할 수 있어요.</p>
          )}
        </Win>
      </div>
    </div>
  );
}
