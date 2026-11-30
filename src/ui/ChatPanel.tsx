import { useEffect, useRef, useState } from 'react';
import { PART_NAMES, type Message, type Slot, type TeamState } from '../game/types';
import { isReceiving, radioNoise, Waveform } from './radio';
import { EXPRESSION_MARK, parseExpression } from '../game/expression';
import { findRecord } from '../game/content';

/**
 * 대화 창 또는 무전 창.
 * 대화는 조사할 때마다 새 창으로 시작한다(이번 파트의 대화만). 지난 대화는 홈의 기록 열람에서 본다.
 * 무전은 위로 올리면 지난 무전을 이어서 볼 수 있다.
 */
export function ChatPanel({
  state,
  me,
  kind,
  onSend,
  onShare,
}: {
  state: TeamState;
  me: Slot;
  kind: 'talk' | 'radio';
  onSend: (kind: 'talk' | 'radio', text: string, expression?: string) => string | null;
  /** 내가 찾은 기록을 파트너에게 넘기기 */
  onShare?: (record: string) => string | null;
}) {
  const [sharing, setSharing] = useState(false);
  const shown = state.messages.filter((m) =>
    kind === 'radio'
      ? m.kind === 'radio'
      : m.kind === 'talk' && m.day === state.day && m.part === state.part && !m.night,
  );
  const mine = state.players[me]!;
  const [text, setText] = useState('');
  const names = mine.character.expressions.map((x) => x.name);
  const [expression, setExpression] = useState(names[0] ?? '');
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
  }, [shown.length]);

  let lastStamp = '';

  return (
    <div className={`chat ${kind}`}>
      {kind === 'radio' && (
        <div className="wave-box">
          <Waveform live={live} />
        </div>
      )}
      <div className="messages" ref={listRef}>
        {kind === 'talk' && shown.length === 0 && <p className="muted pad small">새 대화. 지난 대화는 홈의 기록 열람에서 볼 수 있다.</p>}
        {shown.map((m: Message) => {
          const stamp = `${m.day}일차 ${m.night ? '밤' : PART_NAMES[m.part]}`;
          const showStamp = stamp !== lastStamp;
          lastStamp = stamp;
          const who = state.players[m.from]?.character.name ?? m.from;
          return (
            <div key={m.id}>
              {showStamp && <div className="stamp">{stamp}</div>}
              <div className={`bubble-row ${m.from === me ? 'me' : 'them'}`}>
                {m.from !== me && <span className="who">{who}</span>}
                <div className={`bubble ${m.kind}`}>
                  {m.record ? (
                    <span className="record-card">
                      <b>▤ 기록 전달</b> {findRecord(m.record)?.title}
                    </span>
                  ) : m.kind === 'radio' && m.from !== me ? (
                    radioNoise(m.text, m.id)
                  ) : (
                    m.text
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {kind === 'talk' && names.length > 0 && (
        <div className="expr-tags">
          <span className="muted">표정</span>
          {names.map((n) => (
            <button
              key={n}
              type="button"
              className={n === expression ? 'expr-tag on' : 'expr-tag'}
              onClick={() => {
                setText((t) => `${parseExpression(t, names).text}${t.trim() ? ' ' : ''}${EXPRESSION_MARK}${n}`);
                inputRef.current?.focus();
              }}
            >
              {EXPRESSION_MARK}
              {n}
            </button>
          ))}
        </div>
      )}
      {onShare && sharing && (
        <div className="share-list">
          <span className="muted small">파트너에게 넘길 기록</span>
          {mine.records.filter((r) => !mine.sent?.includes(r)).length === 0 && <p className="muted small">넘길 수 있는 기록이 없다.</p>}
          {mine.records
            .filter((r) => !mine.sent?.includes(r))
            .map((r) => (
              <button
                key={r}
                type="button"
                className="share-item"
                onClick={() => {
                  const err = onShare(r);
                  setError(err ?? '');
                  if (!err) setSharing(false);
                }}
              >
                ▤ {findRecord(r)?.title}
              </button>
            ))}
        </div>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          let body = text;
          let expr = expression;
          if (kind === 'talk') {
            // 대사 끝 "#표정명"으로 표정 바꾸기. 고른 표정은 다음 대사에도 이어진다
            const parsed = parseExpression(text, names);
            body = parsed.text;
            if (parsed.expression) {
              expr = parsed.expression;
              setExpression(expr);
              if (!body.trim()) {
                setText('');
                setError('');
                return;
              }
            }
          }
          const err = onSend(kind, body, kind === 'talk' && expr ? expr : undefined);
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
        {onShare && (
          <button
            type="button"
            className={sharing ? 'share-btn on' : 'share-btn'}
            title="찾은 기록을 파트너에게 넘긴다"
            onClick={() => setSharing(!sharing)}
          >
            ▤
          </button>
        )}
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={kind === 'talk' ? (names.length ? `대사 입력 (끝에 ${EXPRESSION_MARK}표정명)` : '대사 입력') : '무전 보내기'}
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
