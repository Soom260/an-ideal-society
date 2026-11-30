import { useEffect, useRef, useState } from 'react';
import { PART_NAMES, type Message, type Slot, type TeamState } from '../game/types';
import { isReceiving, radioNoise, Waveform } from './radio';
import { EXPRESSION_MARK, parseExpression } from '../game/expression';
import { findRecord, nightTopic, recordParts } from '../game/content';
import { RecordText, sentPartsOf } from './RecordText';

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
  onShare?: (record: string, parts: string[]) => string | null;
}) {
  const [sharing, setSharing] = useState(false);
  /** 가리는 중인 기록과 가린 문단 */
  const [masking, setMasking] = useState<{ record: string; hidden: string[] } | null>(null);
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
  const unsent = mine.records.filter((r) => sentPartsOf(mine, r).length < recordParts(findRecord(r)).length);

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
      {kind === 'radio' && state.phase === 'night' && (
        <div className={`topic-card ${state.topicDays?.includes(state.day) ? 'done' : ''}`}>
          <span className="hud-label">TONIGHT // 오늘 밤의 화제</span>
          <p>{nightTopic(state.day)}</p>
          <small>
            {state.topicDays?.includes(state.day)
              ? '둘 다 답했다 · 경험치를 받았다'
              : `둘 다 무전으로 한 마디씩 하면 경험치 · ${(['A', 'B'] as const)
                  .map((s) => `${state.players[s]?.character.name ?? s} ${shown.some((m) => m.night && m.day === state.day && m.from === s) ? '✓' : '…'}`)
                  .join(' · ')}`}
          </small>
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
                      <b>▤ 기록 전달{m.parts && m.parts.length < recordParts(findRecord(m.record)).length ? ' (일부 가림)' : ''}</b>{' '}
                      {findRecord(m.record)?.title}
                      <RecordText record={m.record} visible={m.parts} />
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
      {onShare && sharing && !masking && (
        <div className="share-list">
          <span className="muted small">파트너에게 넘길 기록</span>
          {unsent.length === 0 && <p className="muted small">넘길 수 있는 기록이 없다.</p>}
          {unsent.map((r) => (
            <button key={r} type="button" className="share-item" onClick={() => setMasking({ record: r, hidden: [] })}>
              ▤ {findRecord(r)?.title}
              {sentPartsOf(mine, r).length > 0 && <small className="muted"> · 일부 전함</small>}
            </button>
          ))}
        </div>
      )}
      {onShare && masking && (
        <div className="share-list masker">
          <span className="muted small">숨길 문단을 눌러 가린다. 가린 곳은 파트너에게 검게 보인다.</span>
          <b className="small">{findRecord(masking.record)?.title}</b>
          {recordParts(findRecord(masking.record)).map((x) => {
            const done = sentPartsOf(mine, masking.record).includes(x.id);
            const hidden = masking.hidden.includes(x.id);
            return (
              <button
                key={x.id}
                type="button"
                className={`mask-line ${hidden ? 'hidden' : ''} ${done ? 'done' : ''}`}
                disabled={done}
                onClick={() =>
                  setMasking({ ...masking, hidden: hidden ? masking.hidden.filter((h) => h !== x.id) : [...masking.hidden, x.id] })
                }
              >
                <span className="mask-text">{x.text}</span>
                <small>{done ? '이미 전함' : hidden ? '가림' : '보냄'}</small>
              </button>
            );
          })}
          <div className="mask-actions">
            <button type="button" onClick={() => setMasking(null)}>
              ◂ 뒤로
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                const send = recordParts(findRecord(masking.record))
                  .map((x) => x.id)
                  .filter((id) => !masking.hidden.includes(id));
                const err = onShare(masking.record, send);
                setError(err ?? '');
                if (!err) {
                  setMasking(null);
                  setSharing(false);
                }
              }}
            >
              {masking.hidden.length ? '가린 채로 전하기' : '전부 전하기'}
            </button>
          </div>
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
            onClick={() => {
              setSharing(!sharing);
              setMasking(null);
            }}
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
