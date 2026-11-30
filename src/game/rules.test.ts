import { describe, expect, it } from 'vitest';
import { apply, GameError, newTeam } from './rules';
import { gradeFor, LAST_DAY, pickEnding } from './content';
import type { Action, Character, TeamState } from './types';

const char = (name: string): Character => ({ name, sd: { hairStyle: 0, hairColor: 0, skin: 0, outfit: 0 }, expressions: [] });

function run(state: TeamState, ...actions: Action[]) {
  return actions.reduce(apply, state);
}

function team() {
  return run(
    newTeam('T1'),
    { type: 'join', userId: 'u1', character: char('가') },
    { type: 'join', userId: 'u2', character: char('나') },
  );
}

const say = (slot: 'A' | 'B', kind: 'talk' | 'radio', text = '안녕'): Action => ({
  type: 'say',
  slot,
  kind,
  text,
  id: Math.random().toString(),
  at: 0,
});

describe('파트너 연결', () => {
  it('두 명까지만 들어올 수 있다', () => {
    expect(() => apply(team(), { type: 'join', userId: 'u3', character: char('다') })).toThrow(GameError);
  });
  it('같은 아이디로 다시 들어오면 그대로', () => {
    const s = team();
    expect(apply(s, { type: 'join', userId: 'u1', character: char('가') })).toBe(s);
  });
});

describe('하루 3분할 동기 진행', () => {
  it('둘 다 장소를 골라야 활동 단계로 간다', () => {
    let s = apply(team(), { type: 'choosePlace', slot: 'A', place: 'store' });
    expect(s.phase).toBe('choose');
    s = apply(s, { type: 'choosePlace', slot: 'B', place: 'training' });
    expect(s.phase).toBe('act');
    expect(s.players.A?.visited).toEqual(['store']);
    expect(s.players.B?.visited).toEqual(['training']);
  });

  it('둘 다 마쳐야 다음 파트, 저녁 다음은 밤, 둘 다 자야 다음 날 오전', () => {
    let s = team();
    for (let i = 0; i < 3; i++) {
      s = run(
        s,
        { type: 'choosePlace', slot: 'A', place: 'store' },
        { type: 'choosePlace', slot: 'B', place: 'store' },
        { type: 'endPart', slot: 'A' },
      );
      expect(s.part).toBe(i);
      s = apply(s, { type: 'endPart', slot: 'B' });
    }
    expect(s.phase).toBe('night');
    expect(s.day).toBe(1);
    expect(() => apply(s, { type: 'choosePlace', slot: 'A', place: 'store' })).toThrow(GameError);
    s = apply(s, { type: 'say', slot: 'A', kind: 'radio', text: '잘 자', id: 'n1', at: 1 });
    expect(s.messages[s.messages.length - 1]?.night).toBe(true);
    s = apply(s, { type: 'sleep', slot: 'A', asleep: true });
    expect(s.phase).toBe('night');
    s = apply(s, { type: 'sleep', slot: 'A', asleep: false });
    s = apply(s, { type: 'sleep', slot: 'B', asleep: true });
    expect(s.phase).toBe('night');
    s = apply(s, { type: 'sleep', slot: 'A', asleep: true });
    expect(s.phase).toBe('choose');
    expect(s.day).toBe(2);
    expect(s.players.A?.asleep).toBe(false);
    expect(s.part).toBe(0);
    expect(s.players.A?.place).toBeNull();
  });
});

describe('권한 등급', () => {
  it('새 장소·활동·정보 발견으로 경험치가 쌓이고 등급이 오른다', () => {
    let s = run(team(), { type: 'choosePlace', slot: 'A', place: 'store' }, { type: 'choosePlace', slot: 'B', place: 'store' });
    expect(s.players.A?.exp).toBe(10);
    s = apply(s, { type: 'doActivity', slot: 'A', activity: 'store-search' });
    expect(s.players.A?.exp).toBe(50);
    expect(s.players.A?.log.find((l) => l.kind === 'event')?.place).toBe('store');
    expect(s.players.A?.grade).toBe(1);
    s = { ...s, players: { ...s.players, A: { ...s.players.A!, exp: 55 } } };
    s = apply(s, { type: 'endPart', slot: 'A' });
    expect(gradeFor(70)).toBe(2);
  });

  it('등급이 모자라거나 특별 열람인 층은 못 고른다', () => {
    expect(() => apply(team(), { type: 'choosePlace', slot: 'A', place: 'comm' })).toThrow(GameError);
    expect(() => apply(team(), { type: 'choosePlace', slot: 'A', place: 'archive' })).toThrow(GameError);
    expect(apply(team(), { type: 'choosePlace', slot: 'A', place: 'mess' }).players.A?.place).toBe('mess');
  });
});

describe('대화와 무전기', () => {
  it('같은 공간이면 말 걸기, 떨어져 있으면 무전기만', () => {
    const together = run(team(), { type: 'choosePlace', slot: 'A', place: 'store' }, { type: 'choosePlace', slot: 'B', place: 'store' });
    expect(apply(together, say('A', 'talk')).messages).toHaveLength(1);
    expect(() => apply(together, say('A', 'radio'))).toThrow(GameError);

    const apart = run(team(), { type: 'choosePlace', slot: 'A', place: 'store' }, { type: 'choosePlace', slot: 'B', place: 'training' });
    expect(() => apply(apart, say('A', 'talk'))).toThrow(GameError);
    expect(apply(apart, say('A', 'radio', '아주 긴 무전도 글자 수 제한 없이'.repeat(50))).messages).toHaveLength(1);
  });

  it('처음 말을 걸면 상대 기록에 "그때, __가 말을 건다."', () => {
    const s = run(
      team(),
      { type: 'choosePlace', slot: 'A', place: 'store' },
      { type: 'choosePlace', slot: 'B', place: 'store' },
      { type: 'doActivity', slot: 'B', activity: 'store-count' },
      say('A', 'talk'),
      say('A', 'talk'),
    );
    const sys = s.players.B!.log.filter((l) => l.kind === 'system');
    expect(sys).toHaveLength(1);
    expect(sys[0].text).toContain('가');
  });
});

describe('이벤트와 정보 비대칭', () => {
  it('기록은 찾은 사람에게만 생기고 팀당 한 번', () => {
    let s = run(
      team(),
      { type: 'choosePlace', slot: 'A', place: 'store' },
      { type: 'choosePlace', slot: 'B', place: 'store' },
      { type: 'doActivity', slot: 'A', activity: 'store-search' },
    );
    expect(s.players.A!.records).toEqual(['record-001']);
    expect(s.players.B!.records).toEqual([]);
    s = apply(s, { type: 'doActivity', slot: 'B', activity: 'store-search' });
    expect(s.players.B!.records).toEqual([]);
  });

  it('한 장소에서 활동 여러 개, 같은 활동은 파트당 한 번', () => {
    let s = run(
      team(),
      { type: 'choosePlace', slot: 'A', place: 'training' },
      { type: 'choosePlace', slot: 'B', place: 'store' },
      { type: 'doActivity', slot: 'A', activity: 'training-shoot' },
      { type: 'doActivity', slot: 'A', activity: 'training-body' },
    );
    expect(s.players.A?.done).toEqual(['training-shoot', 'training-body']);
    expect(() => apply(s, { type: 'doActivity', slot: 'A', activity: 'training-shoot' })).toThrow(GameError);
    s = apply(s, { type: 'endPart', slot: 'A' });
    expect(s.players.A?.partDone).toBe(true);
  });
});

describe('선택지·루트·엔딩', () => {
  const both = (place: string) => run(team(), { type: 'choosePlace', slot: 'A', place }, { type: 'choosePlace', slot: 'B', place });

  it('혼자 고르는 선택지는 루트 값을 더하고, 고르기 전엔 다른 걸 못 한다', () => {
    let s = apply(both('mess'), { type: 'doActivity', slot: 'A', activity: 'mess-listen' });
    expect(s.players.A?.pending).toBe('mess-listen');
    expect(s.players.B?.pending ?? null).toBeNull();
    expect(() => apply(s, { type: 'doActivity', slot: 'A', activity: 'mess-eat' })).toThrow(GameError);
    expect(() => apply(s, { type: 'endPart', slot: 'A' })).toThrow(GameError);
    s = apply(s, { type: 'choose', slot: 'A', option: 'ignore' });
    expect(s.flags).toEqual({ doubt: 1 });
    expect(s.players.A?.pending).toBeNull();
  });

  it('내가 고른 것은 내 수치에도 쌓인다', () => {
    let s = apply(both('mess'), { type: 'doActivity', slot: 'A', activity: 'mess-listen' });
    s = apply(s, { type: 'choose', slot: 'A', option: 'ignore' });
    expect(s.players.A?.flags).toEqual({ doubt: 1 });
    expect(s.players.B?.flags ?? {}).toEqual({});
  });

  it('찾은 기록을 파트너에게 전하면 전달 여부가 남는다', () => {
    let s = run(team(), { type: 'choosePlace', slot: 'A', place: 'store' }, { type: 'choosePlace', slot: 'B', place: 'mess' });
    expect(() => apply(s, { type: 'shareRecord', slot: 'A', record: 'record-001', id: 'x', at: 1 })).toThrow(GameError);
    s = apply(s, { type: 'doActivity', slot: 'A', activity: 'store-search' });
    s = apply(s, { type: 'shareRecord', slot: 'A', record: 'record-001', id: 'x', at: 1 });
    expect(s.messages[s.messages.length - 1]).toMatchObject({ kind: 'radio', record: 'record-001' });
    expect(s.players.A?.sent).toEqual(['record-001']);
    expect(s.players.B?.received).toEqual(['record-001']);
    expect(s.flags?.['shared:record-001']).toBe(1);
    expect(() => apply(s, { type: 'shareRecord', slot: 'A', record: 'record-001', id: 'y', at: 2 })).toThrow(GameError);
  });

  it('기록 일부만 가려서 전하면 전한 문단만 루트 값이 된다', () => {
    let s = run(team(), { type: 'choosePlace', slot: 'A', place: 'store' }, { type: 'choosePlace', slot: 'B', place: 'mess' });
    s = apply(s, { type: 'doActivity', slot: 'A', activity: 'store-search' });
    expect(() => apply(s, { type: 'shareRecord', slot: 'A', record: 'record-001', parts: [], id: 'x', at: 1 })).toThrow(GameError);
    s = apply(s, { type: 'shareRecord', slot: 'A', record: 'record-001', parts: ['a'], id: 'x', at: 1 });
    expect(s.flags?.['shared:record-001:a']).toBe(1);
    expect(s.flags?.['shared:record-001:b']).toBeUndefined();
    expect(s.flags?.['shared:record-001:all']).toBeUndefined();
    expect(s.players.B?.receivedParts?.['record-001']).toEqual(['a']);
    expect(() => apply(s, { type: 'shareRecord', slot: 'A', record: 'record-001', parts: ['a'], id: 'y', at: 2 })).toThrow(GameError);
    // 나중에 나머지를 더 전할 수 있다
    s = apply(s, { type: 'shareRecord', slot: 'A', record: 'record-001', parts: ['b', 'c'], id: 'z', at: 3 });
    expect(s.flags?.['shared:record-001:all']).toBe(1);
    expect(s.players.A?.sentParts?.['record-001']).toEqual(['a', 'b', 'c']);
    expect(s.players.B?.receivedParts?.['record-001']).toEqual(['a', 'b', 'c']);
  });

  it('루트 조건이 맞아야 열리는 활동', () => {
    const s = both('lobby');
    expect(() => apply(s, { type: 'doActivity', slot: 'A', activity: 'lobby-board' })).toThrow(GameError);
    expect(apply({ ...s, flags: { doubt: 1 } }, { type: 'doActivity', slot: 'A', activity: 'lobby-board' }).players.A?.pending).toBe('lobby-board');
  });

  it('함께 고르는 선택지: 같으면 그대로, 다르면 갈린 결과', () => {
    let s = apply(both('training'), { type: 'doActivity', slot: 'A', activity: 'training-order' });
    expect(s.players.B?.pending).toBe('training-order');
    const same = run(s, { type: 'choose', slot: 'A', option: 'refuse' }, { type: 'choose', slot: 'B', option: 'refuse' });
    expect(same.flags).toEqual({ defy: 1 });
    s = apply(s, { type: 'choose', slot: 'A', option: 'obey' });
    expect(s.flags ?? {}).toEqual({});
    s = apply(s, { type: 'choose', slot: 'B', option: 'refuse' });
    expect(s.flags).toEqual({ doubt: 1 });
    expect(s.players.A?.pending).toBeNull();
    expect(s.players.B?.pending).toBeNull();
  });

  it('마지막 날 밤 둘 다 잠들면 루트에 따라 엔딩', () => {
    const night = { ...team(), day: LAST_DAY, phase: 'night' as const, flags: { doubt: 2 } };
    const s = run(night, { type: 'sleep', slot: 'A', asleep: true }, { type: 'sleep', slot: 'B', asleep: true });
    expect(s.phase).toBe('ending');
    expect(s.ending).toBe('doubt');
    expect(pickEnding({})).toMatchObject({ id: 'normal' });
    expect(pickEnding({ defy: 1, doubt: 2 }).id).toBe('defy');
  });
});

describe('대화 촉진', () => {
  it('한 파트에 둘이 주고받으면 신뢰가 한 번 오른다', () => {
    let s = run(team(), { type: 'choosePlace', slot: 'A', place: 'mess' }, { type: 'choosePlace', slot: 'B', place: 'mess' });
    s = run(s, say('A', 'talk'), say('A', 'talk'));
    expect(s.flags?.trust ?? 0).toBe(0);
    s = run(s, say('B', 'talk'), say('A', 'talk'), say('B', 'talk'));
    expect(s.flags?.trust).toBe(1);
  });

  it('밤에 둘 다 무전하면 화제 보상', () => {
    const night = { ...team(), phase: 'night' as const };
    let s = run(night, say('A', 'radio'));
    expect(s.players.A?.exp ?? 0).toBe(0);
    s = run(s, say('B', 'radio'), say('A', 'radio'));
    expect(s.players.A?.exp).toBe(15);
    expect(s.players.B?.exp).toBe(15);
    expect(s.flags?.trust).toBe(1);
  });
});
