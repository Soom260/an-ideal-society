import type { Action, Slot, TeamState } from '../game/types';

/**
 * 게임 화면과 서버 사이의 연결.
 * 지금은 같은 브라우저 탭끼리 통신하는 LocalTransport만 있다.
 * 나중에 Supabase(Realtime + DB) 구현을 같은 인터페이스로 붙인다.
 */
export interface Transport {
  /** 현재 팀 상태 */
  getState(): TeamState;
  /** 상태가 바뀌거나 접속 상태가 바뀌면 호출 */
  subscribe(listener: () => void): () => void;
  /** 행동을 보낸다. 규칙에 맞지 않으면 에러 메시지를 돌려준다 */
  dispatch(action: Action): string | null;
  /** 해당 슬롯 플레이어가 지금 접속 중인지 */
  isOnline(slot: Slot): boolean;
  /** 이 탭의 플레이어가 접속 중임을 알린다 */
  setPresence(slot: Slot | null): void;
  close(): void;
}
