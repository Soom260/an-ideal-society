import { canEnter, check, EVENTS, EXP, findActivity, findPlace, findRecord, gradeFor, LAST_DAY, pickEnding, recordParts, TRUST } from './content';
import { MISSIONS, resolveTurn, startBattle } from './battle';
import type { Action, Flags, LogLine, Part, PlayerState, Slot, TeamState } from './types';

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
  return (state.phase === 'act' || state.phase === 'battle') && !!a?.place && a.place === b?.place;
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

function addFlags(flags: Flags | undefined, set?: Record<string, number>): Flags {
  const next = { ...(flags ?? {}) };
  for (const [k, v] of Object.entries(set ?? {})) next[k] = (next[k] ?? 0) + v;
  return next;
}

/** 이 활동을 지금 할 수 있는지 (루트 조건) */
export function activityOpen(state: TeamState, requires?: Parameters<typeof check>[0]) {
  return check(requires, state.flags);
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
  return { ...p, place: null, activity: null, done: [], pending: null, partDone: false, asleep: false };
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
        done: [],
        pending: null,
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
      if (p.pending) throw new GameError('먼저 선택지를 골라야 합니다.');
      if (p.done?.includes(action.activity)) throw new GameError('이번 파트에 이미 한 활동입니다.');
      const act = findActivity(p.place!, action.activity);
      if (!act) throw new GameError('이 장소에서 할 수 없는 활동입니다.');
      if (!activityOpen(state, act.requires)) throw new GameError('아직 할 수 없는 활동입니다.');
      if (act.battle && !samePlace(state)) throw new GameError('작전은 파트너와 같은 장소에 있을 때만 시작할 수 있습니다.');
      let me: PlayerState = gain({ ...p, activity: act.id, done: [...(p.done ?? []), act.id] }, state, EXP.activity);
      for (const line of act.script) me = log(me, state, 'script', line, p.place!);
      let firedEvents = state.firedEvents;
      const ev = act.event ? EVENTS[act.event] : undefined;
      if (ev && !(ev.once && firedEvents.includes(ev.id))) {
        for (const line of ev.text) me = log(me, state, 'event', line, p.place!);
        if (ev.record) me = gain({ ...me, records: [...me.records, ev.record.id] }, state, EXP.record);
        firedEvents = [...firedEvents, ev.id];
      }
      let next: TeamState = { ...withPlayer(state, me), firedEvents };
      if (act.battle) {
        const partner = next.players[other(action.slot)]!;
        next = withPlayer(next, { ...partner, done: [...(partner.done ?? []), act.id] });
        return { ...next, phase: 'battle', battle: startBattle(act.battle) };
      }
      if (act.choice) {
        next = withPlayer(next, { ...me, pending: act.id });
        // 같이 있으면 함께 고르는 선택지는 파트너에게도 뜬다
        const partner = next.players[other(action.slot)];
        if (act.choice.shared && samePlace(state) && partner && !partner.pending) {
          let pt: PlayerState = { ...partner, pending: act.id, done: [...(partner.done ?? []), act.id] };
          pt = log(pt, state, 'system', `${p.character.name}와(과) 함께 정해야 하는 일이 생겼다.`, p.place!);
          for (const line of act.script) pt = log(pt, state, 'script', line, p.place!);
          next = withPlayer(next, pt);
        }
      }
      return next;
    }

    case 'choose': {
      if (state.phase !== 'act') throw new GameError('지금은 고를 수 없습니다.');
      const p = need(state, action.slot);
      if (!p.pending) throw new GameError('고를 선택지가 없습니다.');
      const act = findActivity(p.place!, p.pending);
      const option = act?.choice?.options.find((o) => o.id === action.option);
      if (!act?.choice || !option) throw new GameError('없는 선택지입니다.');
      const partner = state.players[other(action.slot)];
      const sharedNow = act.choice.shared && samePlace(state) && partner?.pending === act.id;

      const applyTo = (pl: PlayerState, label: string, script: string[], set?: Record<string, number>) => {
        let x = log({ ...pl, pending: null, flags: addFlags(pl.flags, set) }, state, 'choice', label, pl.place!);
        for (const line of script) x = log(x, state, 'script', line, pl.place!);
        return x;
      };

      if (!sharedNow) {
        const next = withPlayer(state, applyTo(p, option.label, option.script, option.set));
        return { ...next, flags: addFlags(state.flags, option.set) };
      }

      // 함께 고르기: 둘 다 골라야 정해진다
      const picks = { ...(state.shared?.[act.id] ?? {}), [action.slot]: option.id };
      const other_ = picks[other(action.slot)];
      if (!other_) return { ...state, shared: { ...state.shared, [act.id]: picks } };
      const rest = { ...state.shared };
      delete rest[act.id];
      let next: TeamState = { ...state, shared: rest };
      const mineOpt = option;
      const theirOpt = act.choice.options.find((o) => o.id === other_)!;
      if (mineOpt.id === theirOpt.id) {
        next = withPlayer(next, applyTo(p, `${mineOpt.label} (함께)`, mineOpt.script, mineOpt.set));
        next = withPlayer(next, applyTo(partner!, `${mineOpt.label} (함께)`, mineOpt.script, mineOpt.set));
        next.flags = addFlags(state.flags, mineOpt.set);
      } else {
        const split = act.choice.split ?? { script: ['의견이 갈렸다.'] };
        next = withPlayer(next, applyTo(p, `${mineOpt.label} (파트너는 ${theirOpt.label})`, split.script, split.set));
        next = withPlayer(next, applyTo(partner!, `${theirOpt.label} (파트너는 ${mineOpt.label})`, split.script, split.set));
        next.flags = addFlags(state.flags, split.set);
      }
      return next;
    }

    case 'battlePick': {
      const b = state.battle;
      if (state.phase !== 'battle' || !b) throw new GameError('전투 중이 아닙니다.');
      if (b.result) throw new GameError('전투가 끝났습니다.');
      if (b.hp[action.slot] <= 0) throw new GameError('쓰러져서 행동할 수 없습니다.');
      if (b.picks[action.slot]) throw new GameError('이번 턴 행동은 이미 정했습니다.');
      if (action.action === 'attack' && !b.enemies.some((e) => e.key === action.target && e.hp > 0))
        throw new GameError('공격할 적을 고르세요.');
      const picks = { ...b.picks, [action.slot]: { action: action.action, target: action.target } };
      const waiting = (['A', 'B'] as Slot[]).some((s) => b.hp[s] > 0 && !picks[s]);
      const names = { A: state.players.A?.character.name ?? 'A', B: state.players.B?.character.name ?? 'B' };
      return { ...state, battle: waiting ? { ...b, picks } : resolveTurn({ ...b, picks }, names) };
    }

    case 'endBattle': {
      const b = state.battle;
      if (state.phase !== 'battle' || !b?.result) throw new GameError('전투가 아직 끝나지 않았습니다.');
      const m = MISSIONS[b.mission];
      const out = b.result === 'win' ? m.win : m.lose;
      const set = Object.fromEntries(Object.entries(out.set ?? {}).map(([k, v]) => [`${k}:${m.id}`, v]));
      let next: TeamState = { ...state, phase: 'act', battle: undefined, flags: addFlags(state.flags, set) };
      for (const s of ['A', 'B'] as Slot[]) {
        let pl = next.players[s];
        if (!pl) continue;
        pl = log(pl, state, 'event', `[작전] ${m.name} — ${b.result === 'win' ? '성공' : '실패'}. ${out.text}`, pl.place ?? undefined);
        if (b.result === 'win') pl = gain(pl, state, EXP.record);
        next = withPlayer(next, pl);
      }
      return next;
    }

    case 'shareRecord': {
      // 대화(같은 장소)나 무전(떨어져 있을 때)으로 내가 찾은 기록을 파트너에게 넘긴다
      const p = need(state, action.slot);
      const partner = state.players[other(action.slot)];
      if (!partner) throw new GameError('파트너가 없습니다.');
      if (!p.records.includes(action.record)) throw new GameError('내가 찾은 기록만 전할 수 있습니다.');
      const kind = samePlace(state) ? 'talk' : 'radio';
      if (kind === 'radio' && state.phase === 'choose') throw new GameError('조사 중이거나 밤에만 무전으로 전할 수 있습니다.');
      const rec = findRecord(action.record);
      const title = rec?.title ?? '기록';
      const all = recordParts(rec).map((x) => x.id);
      const before = p.sentParts?.[action.record] ?? (p.sent?.includes(action.record) ? all : []);
      const chosen = (action.parts ?? all).filter((id) => all.includes(id));
      if (!chosen.length) throw new GameError('전할 문단을 하나 이상 남겨야 합니다.');
      const fresh = chosen.filter((id) => !before.includes(id));
      if (!fresh.length) throw new GameError('이미 전한 내용입니다.');
      const sentNow = [...before, ...fresh];
      const heard = partner.receivedParts?.[action.record] ?? [];
      const partFlags: Record<string, number> = { [`shared:${action.record}`]: 1 };
      for (const id of fresh) partFlags[`shared:${action.record}:${id}`] = 1;
      if (all.every((id) => sentNow.includes(id))) partFlags[`shared:${action.record}:all`] = 1;
      const masked = chosen.length < all.length;
      let next: TeamState = {
        ...state,
        messages: [
          ...state.messages,
          {
            id: action.id,
            from: action.slot,
            kind,
            text: `[기록 전달] ${title}`,
            record: action.record,
            parts: chosen,
            day: state.day,
            part: state.part,
            ...(state.phase === 'night' ? { night: true } : {}),
            at: action.at,
          },
        ],
        // 엔딩·활동 조건에 쓸 수 있게 (값을 더하지 않고 1로 둔다)
        flags: { ...(state.flags ?? {}), ...partFlags },
      };
      const how = masked ? ' 일부를 가려서' : '';
      const addOnce = (xs: string[] | undefined, x: string) => (xs?.includes(x) ? xs : [...(xs ?? []), x]);
      next = withPlayer(
        next,
        log(
          { ...p, sent: addOnce(p.sent, action.record), sentParts: { ...p.sentParts, [action.record]: sentNow } },
          state,
          'system',
          `${partner.character.name}에게 「${title}」을(를)${how} 전했다.`,
        ),
      );
      next = withPlayer(
        next,
        log(
          {
            ...partner,
            received: addOnce(partner.received, action.record),
            receivedParts: { ...partner.receivedParts, [action.record]: [...heard, ...chosen.filter((id) => !heard.includes(id))] },
          },
          state,
          'system',
          `${p.character.name}에게서 「${title}」을(를)${masked ? ' 일부 가려진 채로' : ''} 전해 들었다.`,
        ),
      );
      return next;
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
      if (!partner) return next;
      // 이 파트(밤 포함)에 둘이 서로 한 마디 이상 주고받았는지
      const night = state.phase === 'night';
      const here = next.messages.filter((m) => m.day === state.day && (night ? m.night : !m.night && m.part === state.part));
      const both = here.some((m) => m.from === 'A') && here.some((m) => m.from === 'B');
      if (!both) return next;
      // 신뢰: 파트마다 한 번
      const key = `${state.day}:${night ? 'n' : state.part}`;
      if (!next.trustParts?.includes(key) && (next.flags?.[TRUST.flag] ?? 0) < TRUST.max) {
        next = { ...next, trustParts: [...(next.trustParts ?? []), key], flags: addFlags(next.flags, { [TRUST.flag]: 1 }) };
        for (const s of ['A', 'B'] as Slot[]) {
          const pl = next.players[s];
          if (pl) next = withPlayer(next, log(pl, state, 'system', `서로 말을 주고받았다. 신뢰 +1`));
        }
      }
      // 밤 화제: 둘 다 그 밤에 무전을 하면 경험치
      if (night && !next.topicDays?.includes(state.day)) {
        next = { ...next, topicDays: [...(next.topicDays ?? []), state.day] };
        for (const s of ['A', 'B'] as Slot[]) {
          const pl = next.players[s];
          if (pl) next = withPlayer(next, gain(log(pl, state, 'system', `오늘 밤의 화제에 둘 다 답했다. 경험치 +${EXP.topic}`), state, EXP.topic));
        }
      }
      return next;
    }

    case 'endPart': {
      if (state.phase !== 'act') throw new GameError('아직 장소를 고르지 않았습니다.');
      if (need(state, action.slot).pending) throw new GameError('고르지 않은 선택지가 있습니다.');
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
      // 마지막 날 밤에 둘 다 잠들면 엔딩
      if (a?.asleep && b?.asleep && state.day >= LAST_DAY) {
        return { ...next, phase: 'ending', ending: pickEnding(state.flags).id };
      }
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
