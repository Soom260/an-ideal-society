import { useEffect, useRef, useState } from 'react';
import { findPlace } from '../game/content';
import { other, talkKind } from '../game/rules';
import { PART_NAMES, type Message, type Slot, type TeamState } from '../game/types';

/** 무전 잡음 연출: 글자 수 제한 없이, 보여줄 때만 잡음을 섞는다 */
function Static({ text }: { text: string }) {
  return (
    <span className="radio-text">
      <span className="noise">치직…</span> {text} <span className="noise">…치직</span>
    </span>
  );
}

export function ChatPanel({
  state,
  me,
  onSend,
  onClose,
}: {
  state: TeamState;
  me: Slot;
  onSend: (kind: 'talk' | 'radio', text: string, expression?: string) => string | null;
  onClose: () => void;
}) {
  const kind = talkKind(state);
  const mine = state.players[me]!;
  const partner = state.players[other(me)];
  const [text, setText] = useState('');
  const [expression, setExpression] = useState(mine.character.expressions[0]?.name ?? '');
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [state.messages.length]);

  const title = kind === 'talk' ? `대화 · ${findPlace(mine.place)?.name ?? ''}` : '무전기';
  let lastStamp = '';

  return (
    <aside className={`chat ${kind}`}>
      <header>
        <strong>{title}</strong>
        <span className="muted">{partner?.character.name ?? '파트너 없음'}</span>
        <button className="link" onClick={onClose} aria-label="닫기">
          닫기
        </button>
      </header>
      <div className="messages" ref={listRef}>
        {state.messages.map((m: Message) => {
          const stamp = `${m.day}일차 ${PART_NAMES[m.part]}`;
          const showStamp = stamp !== lastStamp;
          lastStamp = stamp;
          const who = state.players[m.from]?.character.name ?? m.from;
          return (
            <div key={m.id}>
              {showStamp && <div className="stamp">{stamp}</div>}
              <div className={`bubble-row ${m.from === me ? 'me' : 'them'}`}>
                {m.from !== me && <span className="who">{who}</span>}
                <div className={`bubble ${m.kind}`}>
                  {m.kind === 'radio' ? <Static text={m.text} /> : m.text}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          const err = onSend(kind, text, kind === 'talk' && expression ? expression : undefined);
          setError(err ?? '');
          if (!err) setText('');
        }}
      >
        {kind === 'talk' && mine.character.expressions.length > 0 && (
          <select value={expression} onChange={(e) => setExpression(e.target.value)} aria-label="표정">
            {mine.character.expressions.map((x) => (
              <option key={x.name}>{x.name}</option>
            ))}
          </select>
        )}
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={kind === 'talk' ? '대사 입력' : '무전 보내기'}
        />
        <button className="primary" type="submit">
          보내기
        </button>
      </form>
      {error && <p className="error">{error}</p>}
    </aside>
  );
}
