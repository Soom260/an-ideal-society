import { useState } from 'react';
import { findPlace, findRecord, PLACES } from '../game/content';
import { other, samePlace } from '../game/rules';
import { PART_NAMES, type Action, type Character, type Slot, type TeamState } from '../game/types';
import { CharacterEditor } from './CharacterEditor';
import { ChatPanel } from './ChatPanel';
import { Sprite } from './Sprite';

/** 대화창이 열려 있을 때 맵 아래에 RPG처럼 뜨는 최근 대사와 스탠딩 */
function Stage({ state }: { state: TeamState }) {
  const last = [...state.messages].reverse().find((m) => m.kind === 'talk' && m.day === state.day && m.part === state.part);
  if (!last) return null;
  const speaker = state.players[last.from]?.character;
  const standing = speaker?.expressions.find((x) => x.name === last.expression) ?? speaker?.expressions[0];
  return (
    <div className="stage">
      {standing && <img className="standing" src={standing.src} alt={`${speaker?.name} ${standing.name}`} />}
      <div className="dialogue">
        <span className="speaker">{speaker?.name}</span>
        <p>{last.text}</p>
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
  const [chatOpen, setChatOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showRecords, setShowRecords] = useState(false);
  const [error, setError] = useState('');

  const mine = state.players[me]!;
  const partner = state.players[other(me)];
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

  const todayLog = mine.log.filter((l) => l.day === state.day && l.part === state.part);

  return (
    <div className={chatOpen ? 'game with-chat' : 'game'}>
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

      <main className="field">
        {!canProgress && (
          <div className="banner">
            {partner
              ? '일상은 둘이 함께 접속해 있어야 진행돼요. 파트너가 들어오면 이어서 할 수 있어요.'
              : `파트너가 아직 들어오지 않았어요. 같은 파트너 코드(${state.code})로 들어오면 시작돼요.`}
          </div>
        )}

        <div className="map">
          {PLACES.map((p) => {
            const here = (['A', 'B'] as Slot[]).filter((s) => {
              const pl = state.players[s];
              if (!pl || pl.place !== p.id) return false;
              // 장소 고르는 중에는 상대의 선택을 보여주지 않는다
              return state.phase === 'act' || s === me;
            });
            const picked = mine.place === p.id;
            return (
              <button
                key={p.id}
                className={`tile ${p.area === '외부' ? 'outside' : ''} ${picked ? 'picked' : ''}`}
                disabled={state.phase !== 'choose' || !canProgress}
                onClick={() => run({ type: 'choosePlace', slot: me, place: p.id })}
              >
                <span className="tile-name">{p.name}</span>
                <span className="tile-area">{p.area}</span>
                <span className="sprites">
                  {here.map((s) => (
                    <Sprite key={s} character={state.players[s]!.character} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>

        {chatOpen && together && <Stage state={state} />}

        <section className="panel actions">
          {state.phase === 'choose' ? (
            <p>
              {mine.place
                ? `${findPlace(mine.place)?.name}(으)로 가기로 했어요. 파트너의 선택을 기다리는 중이에요.`
                : '이번 파트에 갈 곳을 맵에서 골라 주세요.'}
            </p>
          ) : (
            <>
              <p>
                <strong>{place?.name}</strong>
                {together ? ` · ${partner?.character.name}도 여기 있어요.` : ' · 혼자 있어요.'}
              </p>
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
              <div className="buttons">
                <button onClick={() => setChatOpen(true)} disabled={!partner}>
                  {together ? '말 걸기' : '무전기'}
                </button>
                <button
                  className="primary"
                  disabled={mine.partDone || !canProgress}
                  onClick={() => run({ type: 'endPart', slot: me })}
                >
                  {mine.partDone ? '파트너 기다리는 중' : state.part === 2 ? '하루 마치기' : '이번 파트 마치기'}
                </button>
              </div>
            </>
          )}
          {todayLog.length > 0 && (
            <ul className="log">
              {todayLog.map((l, i) => (
                <li key={i} className={l.kind}>
                  {l.text}
                </li>
              ))}
            </ul>
          )}
          {error && <p className="error">{error}</p>}
        </section>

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

      {chatOpen && partner && (
        <ChatPanel
          state={state}
          me={me}
          onClose={() => setChatOpen(false)}
          onSend={(kind, text, expression) =>
            dispatch({ type: 'say', slot: me, kind, text, expression, id: crypto.randomUUID(), at: Date.now() })
          }
        />
      )}
    </div>
  );
}
