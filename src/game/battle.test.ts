import { describe, expect, it } from 'vitest';
import { apply, GameError, newTeam } from './rules';
import { ENEMIES, PLAYER_HP } from './battle';
import type { Action, Character, TeamState } from './types';

const char = (name: string): Character => ({ name, sd: { hairStyle: 0, hairColor: 0, skin: 0, outfit: 0 }, expressions: [] });
const run = (s: TeamState, ...a: Action[]) => a.reduce(apply, s);

function inBattle() {
  return run(
    newTeam('T'),
    { type: 'join', userId: 'u1', character: char('가') },
    { type: 'join', userId: 'u2', character: char('나') },
    { type: 'choosePlace', slot: 'A', place: 'engine' },
    { type: 'choosePlace', slot: 'B', place: 'engine' },
    { type: 'doActivity', slot: 'A', activity: 'engine-noise' },
  );
}

describe('전투', () => {
  it('작전 활동으로 전투가 시작되고, 적 행동이 미리 보인다', () => {
    const s = inBattle();
    expect(s.phase).toBe('battle');
    expect(s.battle?.enemies.map((e) => e.intent?.kind)).toEqual(['attack', 'attack']);
    expect(s.battle?.hp).toEqual({ A: PLAYER_HP, B: PLAYER_HP });
  });

  it('떨어져 있으면 작전을 시작할 수 없다', () => {
    const s = run(
      newTeam('T'),
      { type: 'join', userId: 'u1', character: char('가') },
      { type: 'join', userId: 'u2', character: char('나') },
      { type: 'choosePlace', slot: 'A', place: 'engine' },
      { type: 'choosePlace', slot: 'B', place: 'mess' },
    );
    expect(() => apply(s, { type: 'doActivity', slot: 'A', activity: 'engine-noise' })).toThrow(GameError);
  });

  it('한 명만 고르면 기다리고, 둘 다 고르면 한꺼번에 처리된다', () => {
    let s = inBattle();
    s = apply(s, { type: 'battlePick', slot: 'A', action: 'defend' });
    expect(s.battle?.turn).toBe(1);
    s = apply(s, { type: 'battlePick', slot: 'B', action: 'attack', target: 'drone-1' });
    expect(s.battle?.turn).toBe(2);
    expect(s.battle?.combos).toEqual(['coverFire']);
    expect(s.battle?.enemies[1].hp).toBe(ENEMIES.drone.hp - 6);
  });

  it('협공: 같은 적을 둘이 공격하면 피해가 늘고 그 적은 행동하지 못한다', () => {
    let s = inBattle();
    const before = s.battle!.hp;
    s = run(s, { type: 'battlePick', slot: 'A', action: 'attack', target: 'guard-0' }, { type: 'battlePick', slot: 'B', action: 'attack', target: 'guard-0' });
    expect(s.battle?.combos).toEqual(['pincer']);
    expect(s.battle?.enemies[0].hp).toBe(ENEMIES.guard.hp - 10);
    // 드론 공격(2)만 들어왔다
    expect(before.A + before.B - s.battle!.hp.A - s.battle!.hp.B).toBe(2);
  });

  it('감싸기: 파트너를 노린 공격을 대신 맞는다', () => {
    let s = inBattle();
    const t = s.battle!.enemies.map((e) => e.intent?.target);
    s = run(s, { type: 'battlePick', slot: 'A', action: 'cover' }, { type: 'battlePick', slot: 'B', action: 'cover' });
    // 둘 다 감싸면 서로 바꿔 맞는다: 총 피해는 (3-1)+(2-1)
    expect(2 * PLAYER_HP - s.battle!.hp.A - s.battle!.hp.B).toBe(3);
    expect(t.length).toBe(2);
  });

  it('이기면 작전 결과가 루트 값과 기록에 남는다', () => {
    let s = inBattle();
    for (let i = 0; i < 10 && !s.battle?.result; i++) {
      const target = s.battle!.enemies.find((e) => e.hp > 0)!.key;
      s = run(s, { type: 'battlePick', slot: 'A', action: 'attack', target }, { type: 'battlePick', slot: 'B', action: 'attack', target });
    }
    expect(s.battle?.result).toBe('win');
    s = apply(s, { type: 'endBattle', slot: 'A' });
    expect(s.phase).toBe('act');
    expect(s.flags?.['won:test-op']).toBe(1);
    expect(s.players.B?.log.some((l) => l.text.includes('성공'))).toBe(true);
  });
});
