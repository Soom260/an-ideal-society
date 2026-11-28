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

export interface Place {
  id: string;
  name: string;
  area: '내부' | '외부';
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

export const PLACES: Place[] = [
  {
    id: 'archive',
    name: '서고',
    area: '내부',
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
    area: '내부',
    activities: [
      { id: 'training-shoot', label: '사격 훈련', script: ['(임시) 표적을 향해 몇 발 쏘았다.'] },
      { id: 'training-body', label: '체력 단련', script: ['(임시) 숨이 찰 때까지 달렸다.'] },
    ],
  },
  {
    id: 'patrol-north',
    name: '외부 순찰 (북)',
    area: '외부',
    activities: [
      { id: 'patrol-walk', label: '순찰 돌기', script: ['(임시) 정해진 경로를 따라 걸었다.'] },
      { id: 'patrol-look', label: '주변 살피기', script: ['(임시) 무너진 담장 너머를 살폈다.'] },
    ],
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
