import { describe, expect, it } from 'vitest';
import { apply, GameError, newTeam } from './rules';
import { gradeFor } from './content';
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

  it('활동은 파트당 한 번', () => {
    const s = run(
      team(),
      { type: 'choosePlace', slot: 'A', place: 'training' },
      { type: 'choosePlace', slot: 'B', place: 'store' },
      { type: 'doActivity', slot: 'A', activity: 'training-shoot' },
    );
    expect(() => apply(s, { type: 'doActivity', slot: 'A', activity: 'training-body' })).toThrow(GameError);
  });
});
