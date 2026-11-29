/**
 * 장소·활동·이벤트 데이터.
 * 장소 이름·배치와 문구는 전부 시스템 테스트용 임시다. 실제 내용은 스토리 설계가 정해지면 이 파일만 바꾸면 된다.
 */

export interface Activity {
  id: string;
  label: string;
  /** 활동하면 나오는 스크립트 한두 마디 */
  script: string[];
  /** 이 활동에서 일어날 수 있는 이벤트 id */
  event?: string;
}

export type Area = '본청' | '외부';

export interface Place {
  id: string;
  name: string;
  area: Area;
  /** 간이 지도 위 위치. 지도 그림과 같은 384×216 좌표 */
  x: number;
  y: number;
  /** 간이 지도에서 점선으로 이어진 장소 */
  links?: string[];
  /** 들어가려면 필요한 권한 등급. 'R'은 특별 열람(일반 등급으로는 못 들어감). 없으면 누구나 */
  grade?: number | 'R';
  /** 본청 단면도에서 이 층의 칸 [x, y, w, h]와 이름표 위치 [x, y] (384×216 좌표) */
  floor?: { rect: number[]; label: number[] };
  /** 장소에 들어가면 보이는 그림(384×216). 없으면 빈 틀이 나온다. 파일: public/assets/places/<id>.png */
  image?: string;
  activities: Activity[];
}

export interface GameEvent {
  id: string;
  /** 팀당 한 번만 일어나는지 */
  once: boolean;
  /** 발견한 사람만 보는 문구 */
  text: string[];
  /** 찾은 사람에게 생기는 기록 */
  record?: { id: string; title: string; body: string };
}

/** 장소 그림 경로. 배포 위치와 상관없이 쓰려고 BASE_URL을 붙인다 */
export const img = (id: string) => `${import.meta.env.BASE_URL}assets/places/${id}.png`;

export const AREAS: Area[] = ['본청', '외부'];

/** 지도 크기와 바탕 그림 */
export const MAP_W = 384;
export const MAP_H = 216;
export const AREA_MAPS: Record<Area, { title: string; image?: string }> = {
  본청: { title: "본청 본부 · 단면도  SEC A-A'", image: `${import.meta.env.BASE_URL}assets/maps/building.png` },
  외부: { title: '관악 군도 · 작전 해도', image: `${import.meta.env.BASE_URL}assets/maps/gwanak.png` },
};

export const PLACES: Place[] = [
  {
    id: 'archive',
    name: '서고',
    area: '본청',
    x: 120,
    y: 29,
    grade: 'R',
    floor: { rect: [159, 23, 67, 13], label: [268, 24] },
    image: img('archive'),
    activities: [
      { id: 'archive-sort', label: '기록 정리하기', script: ['(임시) 선반의 기록을 순서대로 정리했다.'] }
    ],
  },
  {
    id: 'exec',
    name: '8F 간부층',
    area: '본청',
    x: 120,
    y: 43,
    grade: 'R',
    floor: { rect: [133, 37, 119, 13], label: [268, 38] },
    image: img('exec'),
    activities: [
      { id: 'exec-wait', label: '문 앞에서 기다리기', script: ['(임시) 닫힌 문 너머로 낮은 목소리가 들렸다.'] }
    ],
  },
  {
    id: 'ops',
    name: '7F 작전실',
    area: '본청',
    x: 120,
    y: 57,
    grade: 3,
    floor: { rect: [133, 51, 119, 13], label: [268, 52] },
    image: img('ops'),
    activities: [
      { id: 'ops-brief', label: '작전 지도 보기', script: ['(임시) 벽에 붙은 지도를 훑어보았다.'] }
    ],
  },
  {
    id: 'comm',
    name: '6F 통신실',
    area: '본청',
    x: 120,
    y: 71,
    grade: 2,
    floor: { rect: [133, 65, 119, 13], label: [268, 66] },
    image: img('comm'),
    activities: [
      { id: 'comm-listen', label: '교신 듣기', script: ['(임시) 잡음 사이로 끊긴 목소리가 지나갔다.'] }
    ],
  },
  {
    id: 'dorm5',
    name: '5F 개인실',
    area: '본청',
    x: 120,
    y: 85,
    grade: 2,
    floor: { rect: [133, 79, 119, 13], label: [268, 80] },
    image: img('dorm'),
    activities: [
      { id: 'dorm5-rest', label: '쉬기', script: ['(임시) 침대에 누워 천장을 보았다.'] }
    ],
  },
  {
    id: 'dorm4',
    name: '4F 개인실',
    area: '본청',
    x: 120,
    y: 99,
    grade: 2,
    floor: { rect: [133, 93, 119, 13], label: [268, 94] },
    image: img('dorm'),
    activities: [
      { id: 'dorm4-rest', label: '쉬기', script: ['(임시) 창밖으로 물에 잠긴 거리가 보였다.'] }
    ],
  },
  {
    id: 'training',
    name: '3F 훈련실',
    area: '본청',
    x: 120,
    y: 113,
    grade: 1,
    floor: { rect: [133, 107, 119, 13], label: [268, 108] },
    image: img('training'),
    activities: [
      { id: 'training-shoot', label: '사격 훈련', script: ['(임시) 표적을 향해 몇 발 쏘았다.'] },
      { id: 'training-body', label: '체력 단련', script: ['(임시) 숨이 찰 때까지 달렸다.'] }
    ],
  },
  {
    id: 'mess',
    name: '2F 식당',
    area: '본청',
    x: 120,
    y: 127,
    grade: 1,
    floor: { rect: [133, 121, 119, 13], label: [268, 122] },
    image: img('mess'),
    activities: [
      { id: 'mess-eat', label: '배식 받기', script: ['(임시) 오늘도 같은 메뉴였다.'] }
    ],
  },
  {
    id: 'lobby',
    name: '1F 로비·선착장',
    area: '본청',
    x: 120,
    y: 141,
    grade: 1,
    floor: { rect: [133, 135, 119, 13], label: [268, 136] },
    image: img('lobby'),
    activities: [
      { id: 'lobby-look', label: '둘러보기', script: ['(임시) 오가는 사람들을 잠시 지켜보았다.'] }
    ],
  },
  {
    id: 'medical',
    name: 'B1 의무실',
    area: '본청',
    x: 120,
    y: 155,
    grade: 1,
    floor: { rect: [133, 149, 119, 13], label: [268, 150] },
    image: img('medical'),
    activities: [
      { id: 'medical-check', label: '검진 받기', script: ['(임시) 차가운 청진기가 등에 닿았다.'] }
    ],
  },
  {
    id: 'store',
    name: 'B2 비축고',
    area: '본청',
    x: 120,
    y: 169,
    grade: 1,
    floor: { rect: [133, 163, 119, 13], label: [268, 164] },
    image: img('store'),
    activities: [
      { id: 'store-count', label: '재고 세기', script: ['(임시) 상자 수를 장부와 맞춰 보았다.'] },
      { id: 'store-search', label: '안쪽 상자 뒤지기', script: ['(임시) 먼지 쌓인 상자를 하나씩 열어 본다.'], event: 'unknown-record' }
    ],
  },
  {
    id: 'engine',
    name: 'B3 기관실',
    area: '본청',
    x: 120,
    y: 183,
    grade: 1,
    floor: { rect: [133, 177, 119, 13], label: [268, 178] },
    image: img('engine'),
    activities: [
      { id: 'engine-check', label: '설비 점검', script: ['(임시) 낡은 계기판의 바늘이 떨렸다.'] }
    ],
  },
  {
    id: 'gwanak-dock',
    name: '선착장',
    area: '외부',
    x: 193,
    y: 181,
    links: ['roof',  'tents',  'flat'],
    image: img('gwanak-dock'),
    activities: [{ id: 'gwanak-dock-look', label: '배 살피기', script: ['(임시) 묶여 있는 배들이 물결에 흔들렸다.'] }],
  },
  {
    id: 'roof',
    name: '잠긴 옥상',
    area: '외부',
    x: 110,
    y: 156,
    links: ['apt',  'tents'],
    activities: [{ id: 'roof-look', label: '문 두드려 보기', script: ['(임시) 잠긴 문 너머는 조용했다.'] }],
  },
  {
    id: 'apt',
    name: '무너진 아파트',
    area: '외부',
    x: 71,
    y: 101,
    links: ['peak'],
    activities: [{ id: 'apt-look', label: '잔해 뒤지기', script: ['(임시) 무너진 벽 사이로 바람이 지나갔다.'] }],
  },
  {
    id: 'tents',
    name: '정착민 천막',
    area: '외부',
    x: 211,
    y: 105,
    links: ['peak',  'cistern'],
    activities: [{ id: 'tents-look', label: '정착민과 이야기하기', script: ['(임시) 낯선 얼굴들이 경계하는 눈으로 보았다.'] }],
  },
  {
    id: 'cistern',
    name: '빗물 저장고',
    area: '외부',
    x: 282,
    y: 136,
    links: ['tower',  'flat'],
    activities: [{ id: 'cistern-look', label: '물 상태 보기', script: ['(임시) 고인 물 위로 먼지가 떠 있었다.'] }],
  },
  {
    id: 'peak',
    name: '관악 바위',
    area: '외부',
    x: 181,
    y: 49,
    links: ['tower'],
    activities: [{ id: 'peak-look', label: '멀리 내다보기', script: ['(임시) 바위 위에서 물에 잠긴 도시가 보였다.'] }],
  },
  {
    id: 'tower',
    name: '옛 전파탑',
    area: '외부',
    x: 291,
    y: 68,
    activities: [{ id: 'tower-look', label: '탑 올려다보기', script: ['(임시) 녹슨 철골이 삐걱거렸다.'] }],
  },
  {
    id: 'flat',
    name: '갯벌',
    area: '외부',
    x: 313,
    y: 173,
    activities: [{ id: 'flat-look', label: '갯벌 걷기', script: ['(임시) 발이 진흙에 깊이 빠졌다.'] }],
  },
];

export const EVENTS: Record<string, GameEvent> = {
  'unknown-record': {
    id: 'unknown-record',
    once: true,
    text: ['(임시) 상자 바닥에서 출처를 알 수 없는 기록 한 장이 나왔다.', '이 기록은 당신만 볼 수 있다.'],
    record: {
      id: 'record-001',
      title: '(임시) 출처 불명의 기록',
      body: '(임시) 이 문서는 정보 비대칭 테스트용이다. 파트너에게 말로 전해야 한다.',
    },
  },
};

/** 기록 열람의 지역 분류. area가 없는 지역은 아직 갈 수 없다(잠김) */
export interface Region {
  id: string;
  name: string;
  area?: Area;
  desc: string;
}
export const REGIONS: Region[] = [
  { id: 'hq', name: '본청', area: '본청', desc: '(임시) 본부 건물. 층마다 열람 권한이 다르다.' },
  { id: 'gwanak', name: '관악', area: '외부', desc: '(임시) 물에 잠긴 관악 군도. 정착민과 폐허가 섞여 있다.' },
  { id: 'mandeok', name: '만덕', desc: '(임시) 아직 접촉하지 못한 지역.' },
];

/** 경험치와 등급 (임시 수치). GRADE_EXP[n] = n등급이 되는 데 필요한 누적 경험치 */
export const GRADE_EXP = [0, 0, 60, 160, 320];
export const MAX_GRADE = GRADE_EXP.length - 1;
export const EXP = { newPlace: 10, activity: 10, record: 30 };
export function gradeFor(exp: number): number {
  let g = 1;
  for (let i = 1; i <= MAX_GRADE; i++) if (exp >= GRADE_EXP[i]) g = i;
  return g;
}

/** 이 장소에서 찾을 수 있는 기록 id들 */
export function recordsAt(placeId: string): string[] {
  const place = findPlace(placeId);
  return (place?.activities ?? []).flatMap((a) => {
    const r = a.event ? EVENTS[a.event]?.record : undefined;
    return r ? [r.id] : [];
  });
}

/** 이 등급으로 들어갈 수 있는 장소인지 */
export function canEnter(place: Place, grade: number): boolean {
  if (place.grade === undefined) return true;
  return place.grade !== 'R' && place.grade <= grade;
}

export function findPlace(id: string | null | undefined): Place | undefined {
  return PLACES.find((p) => p.id === id);
}

export function findActivity(placeId: string, activityId: string): Activity | undefined {
  return findPlace(placeId)?.activities.find((a) => a.id === activityId);
}

export function findRecord(recordId: string) {
  return Object.values(EVENTS).find((e) => e.record?.id === recordId)?.record;
}
