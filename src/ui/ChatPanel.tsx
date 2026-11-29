import { useEffect, useRef, useState } from 'react';
import { talkKind } from '../game/rules';
import { PART_NAMES, type Message, type Slot, type TeamState } from '../game/types';
import { isReceiving, radioNoise, Waveform } from './radio';

export function ChatPanel({
  state,
  me,
  onSend,
}: {
  state: TeamState;
  me: Slot;
  onSend: (kind: 'talk' | 'radio', text: string, expression?: string) => string | null;
}) {
  const kind = talkKind(state);
  const mine = state.players[me]!;
  const [text, setText] = useState('');
  const [expression, setExpression] = useState(mine.character.expressions[0]?.name ?? '');
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const live = kind === 'radio' && isReceiving(state, me);

  // 무전기: 입력칸 밖에서 스페이스를 누르면 바로 말할 수 있게 입력칸으로
  useEffect(() => {
    if (kind !== 'radio') return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(t.tagName)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kind]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [state.messages.length]);

  let lastStamp = '';

  return (
    <div className={`chat ${kind}`}>
      {kind === 'radio' && (
        <div className="wave-box">
          <Waveform live={live} />
        </div>
      )}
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
                  {m.kind === 'radio' && m.from !== me ? radioNoise(m.text, m.id) : m.text}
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
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={kind === 'talk' ? '대사 입력' : '무전 보내기'}
        />
        {kind === 'radio' ? (
          <button className="ptt" type="submit">
            ● 누르고 말하기 <span className="key">(스페이스)</span>
          </button>
        ) : (
          <button className="primary" type="submit">
            보내기
          </button>
        )}
      </form>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
