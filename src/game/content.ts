/**
 * 장소·활동·이벤트 데이터.
 * 문구는 전부 시스템 테스트용 임시 문구다. 실제 내용은 스토리 설계가 정해지면 이 파일만 바꾸면 된다.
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
  /** 간이 지도 위 위치 (0~100, 가로·세로 비율) */
  x: number;
  y: number;
  /** 간이 지도에서 점선으로 이어진 장소 */
  links?: string[];
  /** 장소에 들어가면 보이는 그림. 없으면 빈 틀이 나온다. 경로 규칙: /assets/places/<id>.png */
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

export const AREAS: Area[] = ['본청', '외부'];

export const PLACES: Place[] = [
  {
    id: 'archive',
    name: '서고',
    area: '본청',
    x: 30,
    y: 35,
    links: ['training'],
    activities: [
      { id: 'archive-sort', label: '기록 정리하기', script: ['(임시) 선반의 기록을 순서대로 정리했다.'] },
      {
        id: 'archive-search',
        label: '오래된 기록 뒤지기',
        script: ['(임시) 먼지 쌓인 상자를 하나씩 열어 본다.'],
        event: 'unknown-record',
      },
    ],
  },
  {
    id: 'training',
    name: '훈련실',
    area: '본청',
    x: 70,
    y: 65,
    activities: [
      { id: 'training-shoot', label: '사격 훈련', script: ['(임시) 표적을 향해 몇 발 쏘았다.'] },
      { id: 'training-body', label: '체력 단련', script: ['(임시) 숨이 찰 때까지 달렸다.'] },
    ],
  },
  {
    id: 'patrol-north',
    name: '북쪽 순찰로',
    area: '외부',
    x: 50,
    y: 18,
    links: ['patrol-east', 'patrol-west'],
    activities: [
      { id: 'patrol-walk', label: '순찰 돌기', script: ['(임시) 정해진 경로를 따라 걸었다.'] },
      { id: 'patrol-look', label: '주변 살피기', script: ['(임시) 무너진 담장 너머를 살폈다.'] },
    ],
  },
  {
    id: 'patrol-east',
    name: '동쪽 순찰로',
    area: '외부',
    x: 80,
    y: 50,
    links: ['patrol-south'],
    activities: [{ id: 'patrol-east-walk', label: '순찰 돌기', script: ['(임시) 동쪽 경계를 따라 걸었다.'] }],
  },
  {
    id: 'patrol-south',
    name: '남쪽 순찰로',
    area: '외부',
    x: 50,
    y: 82,
    links: ['patrol-west'],
    activities: [{ id: 'patrol-south-walk', label: '순찰 돌기', script: ['(임시) 남쪽 물가를 따라 걸었다.'] }],
  },
  {
    id: 'patrol-west',
    name: '서쪽 순찰로',
    area: '외부',
    x: 20,
    y: 50,
    activities: [{ id: 'patrol-west-walk', label: '순찰 돌기', script: ['(임시) 서쪽 비탈을 따라 걸었다.'] }],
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

export function findPlace(id: string | null | undefined): Place | undefined {
  return PLACES.find((p) => p.id === id);
}

export function findActivity(placeId: string, activityId: string): Activity | undefined {
  return findPlace(placeId)?.activities.find((a) => a.id === activityId);
}

export function findRecord(recordId: string) {
  return Object.values(EVENTS).find((e) => e.record?.id === recordId)?.record;
}
