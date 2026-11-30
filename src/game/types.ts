import type { ActionKind, BattleState } from './battle';

export type Slot = 'A' | 'B';

/** 하루 3분할: 0 오전, 1 점심, 2 저녁 */
export type Part = 0 | 1 | 2;
export const PART_NAMES = ['오전', '점심', '저녁'] as const;

/**
 * 파트 안의 단계. choose: 장소 고르는 중, act: 장소에서 활동·대화,
 * night: 저녁 일정이 끝나고 각자 개인실 (무전만, 둘 다 잠들면 다음 날)
 */
export type Phase = 'choose' | 'act' | 'night' | 'ending' | 'battle';

/** 루트 값: 선택지가 더해 가는 숫자들. 엔딩 판정에 쓴다 */
export type Flags = Record<string, number>;

/** 기본 SD 도트 커스텀 파츠 (각 파츠 번호) */
export interface SdLook {
  hairStyle: number;
  hairColor: number;
  skin: number;
  outfit: number;
}

/** 유저가 올린 LD 스탠딩 표정 하나 */
export interface Expression {
  name: string;
  src: string;
}

export interface Character {
  name: string;
  sd: SdLook;
  /** 유저가 올린 SD 도트. 있으면 기본 파츠 대신 쓴다 */
  sdUpload?: string;
  /** 유저가 올린 LD 스탠딩. 없으면 대화 때 대사만 뜬다 */
  expressions: Expression[];
}

/** 본인만 보는 활동 기록 (정보 비대칭) */
export interface LogLine {
  day: number;
  part: Part;
  text: string;
  kind: 'script' | 'event' | 'system' | 'choice';
  /** 어느 장소에서 생긴 기록인지 (기록 열람의 지역별 정리용) */
  place?: string;
}

export interface PlayerState {
  userId: string;
  slot: Slot;
  character: Character;
  /** 이번 파트에 고른 장소 */
  place: string | null;
  /** 이번 파트에 마지막으로 한 활동 */
  activity: string | null;
  /** 이번 파트에 한 활동들 (한 장소에서 여러 개 할 수 있다) */
  done?: string[];
  /** 고르기를 기다리는 선택지가 달린 활동 */
  pending?: string | null;
  /** 내 루트 수치 (내가 고른 것만 쌓인다. 홈에서 막대로 보인다) */
  flags?: Flags;
  /** 파트너에게 전해 받은 기록 id */
  received?: string[];
  /** 내가 파트너에게 전한 기록 id */
  sent?: string[];
  /** 기록별로 전한 문단 id (일부만 전할 수 있다) */
  sentParts?: Record<string, string[]>;
  /** 기록별로 전해 들은 문단 id */
  receivedParts?: Record<string, string[]>;
  /** 이번 파트를 마쳤는지 */
  partDone: boolean;
  log: LogLine[];
  /** 찾은 기록 id. 본인만 볼 수 있다 */
  records: string[];
  /** 가 본 장소 id. 지도에서 속을 채워 보여준다 */
  visited?: string[];
  /** 층 열람 권한 등급. 처음은 1. 경험치가 차면 오른다 */
  grade?: number;
  /** 누적 경험치 */
  exp?: number;
  /** 밤에 잠들었는지 */
  asleep?: boolean;
}

export interface Message {
  id: string;
  from: Slot;
  /** talk: 같은 공간 대화, radio: 무전 */
  kind: 'talk' | 'radio';
  text: string;
  expression?: string;
  day: number;
  part: Part;
  /** 밤(개인실)에 보낸 무전 */
  night?: boolean;
  /** 기록을 전달한 메시지면 그 기록 id */
  record?: string;
  /** 이번에 전한 문단 id. 나머지는 가려서 보냈다 */
  parts?: string[];
  at: number;
}

export interface TeamState {
  code: string;
  day: number;
  part: Part;
  phase: Phase;
  players: Partial<Record<Slot, PlayerState>>;
  messages: Message[];
  /** 팀 전체에서 이미 일어난 일회성 이벤트 id */
  firedEvents: string[];
  /** 루트 값 (팀 공용) */
  flags?: Flags;
  /** 신뢰가 이미 오른 파트 ("일차:파트" 또는 "일차:n"=밤) */
  trustParts?: string[];
  /** 밤 화제에 둘 다 답한 날 */
  topicDays?: number[];
  /** 둘이 함께 고르는 선택지에서 각자 고른 것. 활동 id → 슬롯 → 선택지 id */
  shared?: Record<string, Partial<Record<Slot, string>>>;
  /** 정해진 엔딩 id */
  ending?: string;
  /** 진행 중인 전투 */
  battle?: BattleState;
  version: number;
}

export type Action =
  | { type: 'join'; userId: string; character: Character }
  | { type: 'updateCharacter'; slot: Slot; character: Character }
  | { type: 'choosePlace'; slot: Slot; place: string }
  | { type: 'doActivity'; slot: Slot; activity: string }
  | { type: 'say'; slot: Slot; kind: 'talk' | 'radio'; text: string; expression?: string; id: string; at: number }
  | { type: 'endPart'; slot: Slot }
  | { type: 'sleep'; slot: Slot; asleep: boolean }
  | { type: 'choose'; slot: Slot; option: string }
  | { type: 'battlePick'; slot: Slot; action: ActionKind; target?: string }
  | { type: 'endBattle'; slot: Slot }
  | { type: 'shareRecord'; slot: Slot; record: string; parts?: string[]; id: string; at: number };
