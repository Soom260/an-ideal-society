import { useState } from 'react';
import { AREAS, findPlace, findRecord, type Area } from '../game/content';
import { other, samePlace } from '../game/rules';
import { PART_NAMES, type Action, type Character, type Slot, type TeamState } from '../game/types';
import { CharacterEditor } from './CharacterEditor';
import { ChatPanel } from './ChatPanel';
import { NodeMap, type Marker } from './NodeMap';
import { Sprite } from './Sprite';

/** 화면 위쪽 대사 줄: 이번 파트의 마지막 대사와 그 표정 */
function DialogueStrip({ state }: { state: TeamState }) {
  const last = [...state.messages].reverse().find((m) => m.day === state.day && m.part === state.part);
  if (!last) return null;
  const speaker = state.players[last.from]?.character;
  const standing =
    last.kind === 'talk'
      ? (speaker?.expressions.find((x) => x.name === last.expression) ?? speaker?.expressions[0])
      : undefined;
  return (
    <div className={`strip ${last.kind}`}>
      {standing ? (
        <img className="portrait" src={standing.src} alt={`${speaker?.name} ${standing.name}`} />
      ) : (
        speaker && (
          <span className="portrait sd">
            <Sprite character={speaker} scale={3} />
          </span>
        )
      )}
      <div>
        <span className="speaker">
          {speaker?.name}
          {last.kind === 'radio' && ' (무전)'}
        </span>
        <p>{last.text}</p>
      </div>
    </div>
  );
}

/** 장소에 들어가면 보이는 장면: 장소 그림 + 거기 있는 사람의 SD */
function Scene({ state, me }: { state: TeamState; me: Slot }) {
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
      <div className="scene-people">
        {here.map((s) => (
          <figure key={s}>
            <Sprite character={state.players[s]!.character} scale={4} />
            <figcaption>{state.players[s]!.character.name}</figcaption>
          </figure>
        ))}
      </div>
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
  const canProgress = !!partner && partnerOnline;
  const place = findPlace(mine.place);
  const run = (a: Action) => setError(dispatch(a) ?? '');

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

  return (
    <div className="game">
      <header className="topbar">
        <strong className="title">이상사회</strong>
        <span className="clock">
          {state.day}일차 · {PART_NAMES[state.part]}
        </span>
        <span className={partnerOnline ? 'presence on' : 'presence'}>
          {partner ? `${partner.character.name} ${partnerOnline ? '접속 중' : '접속 안 함'}` : '파트너 기다리는 중'}
        </span>
        <span className="spacer" />
        <button className="link" onClick={() => setShowRecords(!showRecords)}>
          내 기록 ({mine.records.length})
        </button>
        <button className="link" onClick={() => setEditing(true)}>
          캐릭터
        </button>
        <button className="link" onClick={onLogout}>
          나가기
        </button>
      </header>

      <DialogueStrip state={state} />

      <main className="field">
        {!canProgress && (
          <div className="banner">
            {partner
              ? '일상은 둘이 함께 접속해 있어야 진행돼요. 파트너가 들어오면 이어서 할 수 있어요.'
              : `파트너가 아직 들어오지 않았어요. 같은 파트너 코드(${state.code})로 들어오면 시작돼요.`}
          </div>
        )}

        {state.phase === 'choose' ? (
          <section className="card">
            <div className="card-head">
              {AREAS.map((a) => (
                <button key={a} className={a === area ? 'tab on' : 'tab'} onClick={() => setArea(a)}>
                  {a} 지도
                </button>
              ))}
            </div>
            <NodeMap
              area={area}
              selected={mine.place}
              markers={markers}
              disabled={!canProgress}
              onPick={(id) => run({ type: 'choosePlace', slot: me, place: id })}
            />
            <p className="card-foot">
              {mine.place
                ? `${findPlace(mine.place)?.name}(으)로 가기로 했어요. 파트너의 선택을 기다리는 중이에요. 다른 곳을 눌러 바꿀 수 있어요.`
                : '이번 파트에 갈 곳을 지도에서 골라 주세요.'}
            </p>
          </section>
        ) : (
          <section className="card">
            <div className="card-head">
              <strong>{place?.name}</strong>
              <span className="muted">{together ? `${partner?.character.name}도 여기 있어요` : '혼자 있어요'}</span>
            </div>
            <Scene state={state} me={me} />
            <div className="card-body">
              <div className="buttons wrap">
                {place?.activities.map((a) => (
                  <button
                    key={a.id}
                    disabled={!!mine.activity || !canProgress}
                    className={mine.activity === a.id ? 'done' : ''}
                    onClick={() => run({ type: 'doActivity', slot: me, activity: a.id })}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              {todayLog.length > 0 && (
                <ul className="log">
                  {todayLog.map((l, i) => (
                    <li key={i} className={l.kind}>
                      {l.text}
                    </li>
                  ))}
                </ul>
              )}
              <div className="buttons">
                <button
                  className="primary"
                  disabled={mine.partDone || !canProgress}
                  onClick={() => run({ type: 'endPart', slot: me })}
                >
                  {mine.partDone ? '파트너 기다리는 중' : state.part === 2 ? '하루 마치기' : '이번 파트 마치기'}
                </button>
              </div>
            </div>
          </section>
        )}
        {error && <p className="error">{error}</p>}

        {showRecords && (
          <section className="panel records">
            <h3>내 기록</h3>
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
          </section>
        )}
      </main>

      {partner ? (
        <ChatPanel
          state={state}
          me={me}
          onSend={(kind, text, expression) =>
            dispatch({ type: 'say', slot: me, kind, text, expression, id: crypto.randomUUID(), at: Date.now() })
          }
        />
      ) : (
        <aside className="chat empty">
          <p className="muted">파트너가 들어오면 대화할 수 있어요.</p>
        </aside>
      )}
    </div>
  );
}
