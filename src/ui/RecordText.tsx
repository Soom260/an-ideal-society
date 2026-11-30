import { findRecord, recordParts } from '../game/content';
import type { PlayerState } from '../game/types';

/** 내가 이미 전한 문단 id */
export function sentPartsOf(p: PlayerState, record: string): string[] {
  const all = recordParts(findRecord(record)).map((x) => x.id);
  return p.sentParts?.[record] ?? (p.sent?.includes(record) ? all : []);
}
/** 전해 들은 문단 id */
export function heardPartsOf(p: PlayerState, record: string): string[] {
  const all = recordParts(findRecord(record)).map((x) => x.id);
  return p.receivedParts?.[record] ?? (p.received?.includes(record) ? all : []);
}

/** 가린 문단은 글자 수만큼 검은 줄로 */
export function Redacted({ text }: { text: string }) {
  return (
    <span className="redacted" aria-label="가려진 내용">
      {'▇'.repeat(Math.max(6, Math.round(text.length * 0.7)))}
    </span>
  );
}

/**
 * 기록 본문. visible에 없는 문단은 가린다.
 * marked에 있는 문단에는 '전함' 표시를 붙인다.
 */
export function RecordText({ record, visible, marked }: { record: string; visible?: string[]; marked?: string[] }) {
  const parts = recordParts(findRecord(record));
  return (
    <div className="record-text">
      {parts.map((x) => (
        <p key={x.id} className={marked?.includes(x.id) ? 'marked' : ''}>
          {!visible || visible.includes(x.id) ? x.text : <Redacted text={x.text} />}
          {marked?.includes(x.id) && <span className="sent-tag">전함</span>}
        </p>
      ))}
    </div>
  );
}
