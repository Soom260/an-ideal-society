import { canEnter, EVENTS, EXP, findActivity, findPlace, gradeFor } from './content';
import type { Action, LogLine, Part, PlayerState, Slot, TeamState } from './types';

export class GameError extends Error {}

export function newTeam(code: string): TeamState {
  return { code, day: 1, part: 0, phase: 'choose', players: {}, messages: [], firedEvents: [], version: 0 };
}

export function other(slot: Slot): Slot {
  return slot === 'A' ? 'B' : 'A';
}

export function samePlace(state: TeamState): boolean {
  const a = state.players.A;
  const b = state.players.B;
  return state.phase === 'act' && !!a?.place && a.place === b?.place;
}

/** 이 슬롯이 지금 말 걸기(같은 공간)인지 무전기인지 */
export function talkKind(state: TeamState): 'talk' | 'radio' {
  return samePlace(state) ? 'talk' : 'radio';
}

function need(state: TeamState, slot: Slot): PlayerState {
  const p = state.players[slot];
  if (!p) throw new GameError('플레이어가 없습니다.');
  return p;
}

function log(p: PlayerState, state: TeamState, kind: LogLine['kind'], text: string, place?: string): PlayerState {
  const line: LogLine = { day: state.day, part: state.part, kind, text, ...(place ? { place } : {}) };
  return { ...p, log: [...p.log, line] };
}

/** 경험치를 얻고, 등급이 오르면 기록을 남긴다 */
function gain(p: PlayerState, state: TeamState, amount: number): PlayerState {
  const exp = (p.exp ?? 0) + amount;
  const grade = Math.max(p.grade ?? 1, gradeFor(exp));
  let next: PlayerState = { ...p, exp, grade };
  if (grade > (p.grade ?? 1)) next = log(next, state, 'system', `열람 권한이 ${grade}등급으로 올랐다.`);
  return next;
}

function withPlayer(state: TeamState, p: PlayerState): TeamState {
  return { ...state, players: { ...state.players, [p.slot]: p } };
}

function resetForPart(p: PlayerState): PlayerState {
  return { ...p, place: null, activity: null, partDone: false, asleep: false };
}

/**
 * 게임 규칙. 서버(지금은 로컬 목업)가 이 함수로만 상태를 바꾼다.
 * 일상은 동기식이라 파트 진행은 둘이 모두 선택해야 넘어간다.
 */
export function apply(state: TeamState, action: Action): TeamState {
  switch (action.type) {
    case 'join': {
      const existing = (['A', 'B'] as Slot[]).find((s) => state.players[s]?.userId === action.userId);
      if (existing) return state;
      const slot = (['A', 'B'] as Slot[]).find((s) => !state.players[s]);
      if (!slot) throw new GameError('이 파트너 코드는 이미 두 명이 쓰고 있습니다.');
      const player: PlayerState = {
        userId: action.userId,
        slot,
        character: action.character,
        place: null,
        activity: null,
        partDone: false,
        log: [],
        records: [],
        visited: [],
        grade: 1,
        exp: 0,
      };
      return withPlayer(state, player);
    }

    case 'updateCharacter': {
      return withPlayer(state, { ...need(state, action.slot), character: action.character });
    }

    case 'choosePlace': {
      if (state.phase !== 'choose') throw new GameError('지금은 장소를 고를 수 없습니다.');
      const target = findPlace(action.place);
      if (!target) throw new GameError('없는 장소입니다.');
      if (!canEnter(target, need(state, action.slot).grade ?? 1)) throw new GameError('열람 권한이 없는 층입니다.');
      let next = withPlayer(state, { ...need(state, action.slot), place: action.place });
      // 둘 다 고르면 활동 단계로. 도착한 곳은 가 본 곳이 된다
      const a = next.players.A;
      const b = next.players.B;
      if (a?.place && b?.place) {
        const arrive = (p: PlayerState): PlayerState =>
          p.visited?.includes(p.place!) ? p : gain({ ...p, visited: [...(p.visited ?? []), p.place!] }, state, EXP.newPlace);
        next = { ...next, phase: 'act', players: { A: arrive(a), B: arrive(b) } };
      }
      return next;
    }

    case 'doActivity': {
      if (state.phase !== 'act') throw new GameError('아직 장소에 도착하지 않았습니다.');
      const p = need(state, action.slot);
      if (p.activity) throw new GameError('이번 파트의 활동은 이미 했습니다.');
      const act = findActivity(p.place!, action.activity);
      if (!act) throw new GameError('이 장소에서 할 수 없는 활동입니다.');
      let me: PlayerState = gain({ ...p, activity: act.id }, state, EXP.activity);
      for (const line of act.script) me = log(me, state, 'script', line, p.place!);
      let firedEvents = state.firedEvents;
      const ev = act.event ? EVENTS[act.event] : undefined;
      if (ev && !(ev.once && firedEvents.includes(ev.id))) {
        for (const line of ev.text) me = log(me, state, 'event', line, p.place!);
        if (ev.record) me = gain({ ...me, records: [...me.records, ev.record.id] }, state, EXP.record);
        firedEvents = [...firedEvents, ev.id];
      }
      return { ...withPlayer(state, me), firedEvents };
    }

    case 'say': {
      const text = action.text.trim();
      if (!text) throw new GameError('빈 대사입니다.');
      const p = need(state, action.slot);
      if (action.kind === 'talk' && !samePlace(state)) throw new GameError('같은 공간에 있을 때만 말을 걸 수 있습니다.');
      if (action.kind === 'radio' && samePlace(state)) throw new GameError('같은 공간에서는 직접 말을 겁니다.');
      let next: TeamState = {
        ...state,
        messages: [
          ...state.messages,
          {
            id: action.id,
            from: action.slot,
            kind: action.kind,
            text,
            expression: action.expression,
            day: state.day,
            part: state.part,
            ...(state.phase === 'night' ? { night: true } : {}),
            at: action.at,
          },
        ],
      };
      // 이번 파트에서 처음 말을 걸면, 활동 중인 상대에게 "그때, __가 말을 건다."
      const firstThisPart = !state.messages.some(
        (m) => m.kind === 'talk' && m.day === state.day && m.part === state.part,
      );
      const partner = state.players[other(action.slot)];
      if (action.kind === 'talk' && firstThisPart && partner) {
        next = withPlayer(next, log(partner, state, 'system', `그때, ${p.character.name}이(가) 말을 건다.`));
      }
      return next;
    }

    case 'endPart': {
      if (state.phase !== 'act') throw new GameError('아직 장소를 고르지 않았습니다.');
      let next = withPlayer(state, { ...need(state, action.slot), partDone: true });
      const a = next.players.A;
      const b = next.players.B;
      if (a?.partDone && b?.partDone) {
        // 저녁이 끝나면 밤: 각자 개인실로 돌아간다
        const lastPart = state.part === 2;
        next = {
          ...next,
          part: (lastPart ? state.part : state.part + 1) as Part,
          phase: lastPart ? 'night' : 'choose',
          players: { A: resetForPart(a), B: resetForPart(b) },
        };
      }
      return next;
    }

    case 'sleep': {
      if (state.phase !== 'night') throw new GameError('아직 잘 시간이 아닙니다.');
      let next = withPlayer(state, { ...need(state, action.slot), asleep: action.asleep });
      const a = next.players.A;
      const b = next.players.B;
      // 둘 다 잠들면 다음 날 오전
      if (a?.asleep && b?.asleep) {
        next = {
          ...next,
          day: state.day + 1,
          part: 0,
          phase: 'choose',
          players: { A: { ...a, asleep: false }, B: { ...b, asleep: false } },
        };
      }
      return next;
    }
  }
}
