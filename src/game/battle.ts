/**
 * 전투: 동시 선택 턴제 + 적 행동 예고 + 연계기.
 * 한 턴 = 적이 할 행동을 먼저 보여준다 → 둘이 각자 몰래 행동을 고른다 → 둘 다 정하면 한꺼번에 처리한다.
 * 수치와 적·작전 목록은 전부 임시다. 이 파일의 표만 바꾸면 된다.
 */
import type { Slot } from './types';

export type ActionKind = 'attack' | 'defend' | 'cover' | 'aid';
export const ACTIONS: { id: ActionKind; label: string; desc: string; needsTarget?: boolean }[] = [
  { id: 'attack', label: '공격', desc: '적 하나에게 피해 3', needsTarget: true },
  { id: 'defend', label: '방어', desc: '이번 턴 받는 피해 -3', },
  { id: 'cover', label: '감싸기', desc: '파트너를 노린 공격을 대신 맞는다 (피해 -1)' },
  { id: 'aid', label: '응급처치', desc: '파트너 체력 +4 (쓰러졌으면 일으킨다)' },
];

/** 적이 이번 턴에 할 행동 (예고). target은 노리는 사람 */
export interface Intent {
  kind: 'attack' | 'heavy' | 'guard';
  power: number;
  target?: Slot;
}

export interface EnemyDef {
  id: string;
  name: string;
  hp: number;
  /** 'sd' 사람 모양 / 'drone' 드론 */
  look: 'guard' | 'drone';
  /** 턴마다 돌아가며 하는 행동. target은 'weak'(체력 낮은 쪽) 또는 번갈아 */
  pattern: { kind: Intent['kind']; power: number; aim: 'weak' | 'alt' }[];
}

export const ENEMIES: Record<string, EnemyDef> = {
  guard: {
    id: 'guard',
    name: '(임시) 경비병',
    hp: 14,
    look: 'guard',
    pattern: [
      { kind: 'attack', power: 3, aim: 'alt' },
      { kind: 'guard', power: 3, aim: 'alt' },
      { kind: 'heavy', power: 6, aim: 'weak' },
    ],
  },
  drone: {
    id: 'drone',
    name: '(임시) 감시 드론',
    hp: 8,
    look: 'drone',
    pattern: [
      { kind: 'attack', power: 2, aim: 'weak' },
      { kind: 'attack', power: 2, aim: 'alt' },
    ],
  },
};

export interface Mission {
  id: string;
  name: string;
  enemies: string[];
  intro: string;
  win: { text: string; set?: Record<string, number> };
  lose: { text: string; set?: Record<string, number> };
}

export const MISSIONS: Record<string, Mission> = {
  'test-op': {
    id: 'test-op',
    name: '(임시) 기관실 침입자',
    enemies: ['guard', 'drone'],
    intro: '(임시) 어둠 속에서 경비병과 드론이 길을 막았다.',
    win: { text: '(임시) 침입자를 제압했다.', set: { won: 1 } },
    lose: { text: '(임시) 둘은 겨우 몸을 빼 후퇴했다.', set: { lost: 1 } },
  },
};

/** 연계기: 둘의 선택 조합에 따라 나가는 기술 */
export const COMBOS = {
  pincer: { name: '협공', desc: '둘이 같은 적을 공격: 피해 +2씩, 그 적의 이번 행동 취소' },
  coverFire: { name: '엄호 사격', desc: '한 명이 방어하는 동안 다른 한 명이 공격: 피해 +3' },
} as const;
export type ComboId = keyof typeof COMBOS;

export const PLAYER_HP = 12;

export interface EnemyState {
  key: string;
  def: string;
  hp: number;
  intent: Intent | null;
}
export interface Pick {
  action: ActionKind;
  target?: string;
}
export interface BattleState {
  mission: string;
  turn: number;
  enemies: EnemyState[];
  hp: Record<Slot, number>;
  picks: Partial<Record<Slot, Pick>>;
  /** 지난 턴 결과 문장들 */
  log: string[];
  /** 지난 턴에 나간 연계기 */
  combos: ComboId[];
  result?: 'win' | 'lose';
  /** 지난 턴 피해 (연출용) */
  hits?: { target: string; amount: number }[];
}

const SLOTS: Slot[] = ['A', 'B'];
const otherSlot = (s: Slot): Slot => (s === 'A' ? 'B' : 'A');

function intentFor(def: EnemyDef, turn: number, hp: Record<Slot, number>): Intent {
  const p = def.pattern[(turn - 1) % def.pattern.length];
  const alive = SLOTS.filter((s) => hp[s] > 0);
  let target: Slot = alive[0] ?? 'A';
  if (p.aim === 'weak') target = alive.reduce((a, b) => (hp[b] < hp[a] ? b : a), target);
  else target = alive[(turn + def.id.length) % alive.length] ?? target;
  return { kind: p.kind, power: p.power, ...(p.kind === 'guard' ? {} : { target }) };
}

export function startBattle(missionId: string): BattleState {
  const m = MISSIONS[missionId];
  const hp = { A: PLAYER_HP, B: PLAYER_HP };
  const enemies = m.enemies.map((id, i) => ({ key: `${id}-${i}`, def: id, hp: ENEMIES[id].hp, intent: intentFor(ENEMIES[id], 1, hp) }));
  return { mission: missionId, turn: 1, enemies, hp, picks: {}, log: [m.intro], combos: [] };
}

export function enemyName(b: BattleState, key: string) {
  const e = b.enemies.find((x) => x.key === key);
  return e ? ENEMIES[e.def].name : '적';
}

/** 둘의 선택을 한꺼번에 처리한다. names는 문장용 캐릭터 이름 */
export function resolveTurn(b: BattleState, names: Record<Slot, string>): BattleState {
  const picks = b.picks;
  const hp = { ...b.hp };
  const enemies = b.enemies.map((e) => ({ ...e }));
  const log: string[] = [];
  const hits: { target: string; amount: number }[] = [];
  const combos: ComboId[] = [];
  const a = picks.A;
  const c = picks.B;
  const staggered = new Set<string>();

  // 연계기 판정
  if (a?.action === 'attack' && c?.action === 'attack' && a.target === c.target) {
    combos.push('pincer');
    staggered.add(a.target!);
  }
  const coverFire = (a?.action === 'defend' && c?.action === 'attack') || (c?.action === 'defend' && a?.action === 'attack');
  if (coverFire) combos.push('coverFire');
  for (const id of combos) log.push(`◆ 연계기 「${COMBOS[id].name}」!`);

  // 1. 플레이어 행동
  for (const s of SLOTS) {
    const p = picks[s];
    if (!p || hp[s] <= 0) continue;
    if (p.action === 'attack') {
      const e = enemies.find((x) => x.key === p.target && x.hp > 0) ?? enemies.find((x) => x.hp > 0);
      if (!e) continue;
      let dmg = 3;
      if (combos.includes('pincer')) dmg += 2;
      if (combos.includes('coverFire')) dmg += 3;
      if (e.intent?.kind === 'guard') dmg = Math.max(0, dmg - e.intent.power);
      e.hp = Math.max(0, e.hp - dmg);
      hits.push({ target: e.key, amount: dmg });
      log.push(`${names[s]}의 공격 → ${ENEMIES[e.def].name} -${dmg}${e.intent?.kind === 'guard' ? ' (막음)' : ''}`);
      if (e.hp === 0) log.push(`${ENEMIES[e.def].name}이(가) 쓰러졌다.`);
    } else if (p.action === 'aid') {
      const t = otherSlot(s);
      hp[t] = Math.min(PLAYER_HP, hp[t] + 4);
      log.push(`${names[s]}의 응급처치 → ${names[t]} +4`);
    }
  }

  // 2. 적 행동
  for (const e of enemies) {
    if (e.hp <= 0 || !e.intent) continue;
    if (staggered.has(e.key)) {
      log.push(`${ENEMIES[e.def].name}은(는) 협공에 무너져 행동하지 못했다.`);
      continue;
    }
    if (e.intent.kind === 'guard') continue;
    let target = e.intent.target!;
    if (hp[target] <= 0) target = otherSlot(target);
    if (hp[target] <= 0) continue;
    let dmg = e.intent.power;
    const coverer = otherSlot(target);
    let note = '';
    if (picks[coverer]?.action === 'cover' && hp[coverer] > 0) {
      target = coverer;
      dmg = Math.max(0, dmg - 1);
      note = ` (${names[coverer]}이(가) 감쌌다)`;
    }
    if (picks[target]?.action === 'defend') dmg = Math.max(0, dmg - 3);
    hp[target] = Math.max(0, hp[target] - dmg);
    hits.push({ target, amount: dmg });
    log.push(`${ENEMIES[e.def].name}의 ${e.intent.kind === 'heavy' ? '강공격' : '공격'} → ${names[target]} -${dmg}${note}`);
    if (hp[target] === 0) log.push(`${names[target]}이(가) 쓰러졌다.`);
  }

  let result: BattleState['result'];
  if (enemies.every((e) => e.hp <= 0)) result = 'win';
  else if (SLOTS.every((s) => hp[s] <= 0)) result = 'lose';

  const turn = b.turn + 1;
  const next: BattleState = {
    ...b,
    turn,
    hp,
    picks: {},
    log,
    combos,
    hits,
    result,
    enemies: enemies.map((e) => ({ ...e, intent: e.hp > 0 && !result ? intentFor(ENEMIES[e.def], turn, hp) : null })),
  };
  return next;
}
