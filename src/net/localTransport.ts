import { apply, GameError, newTeam } from '../game/rules';
import type { Action, Slot, TeamState } from '../game/types';
import type { Transport } from './transport';

const HEARTBEAT_MS = 2000;
const OFFLINE_AFTER_MS = 6000;

/**
 * 테스트용 목업 서버. 같은 브라우저의 탭 두 개를 파트너 두 명으로 쓴다.
 * 상태는 localStorage에 두고, 바뀌면 BroadcastChannel로 다른 탭에 알린다.
 * 실제 서비스에서는 Supabase 구현으로 바꾼다.
 */
export class LocalTransport implements Transport {
  private key: string;
  private channel: BroadcastChannel;
  private listeners = new Set<() => void>();
  private state: TeamState;
  private presenceSlot: Slot | null = null;
  private timer: number;

  constructor(code: string) {
    this.key = `ias:team:${code}`;
    this.state = this.read() ?? newTeam(code);
    this.channel = new BroadcastChannel(this.key);
    this.channel.onmessage = () => this.refresh();
    window.addEventListener('storage', this.onStorage);
    this.timer = window.setInterval(() => {
      this.beat();
      this.emit(); // 상대 접속 상태 갱신용
    }, HEARTBEAT_MS);
  }

  private onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(this.key)) this.refresh();
  };

  private read(): TeamState | null {
    try {
      const raw = localStorage.getItem(this.key);
      return raw ? (JSON.parse(raw) as TeamState) : null;
    } catch {
      return null;
    }
  }

  private refresh() {
    const s = this.read();
    if (s && s.version !== this.state.version) {
      this.state = s;
      this.emit();
    }
  }

  private emit() {
    this.listeners.forEach((l) => l());
  }

  private beat() {
    if (!this.presenceSlot) return;
    try {
      localStorage.setItem(`${this.key}:presence:${this.presenceSlot}`, String(Date.now()));
    } catch {
      /* 저장 공간이 없으면 접속 표시만 못 한다 */
    }
  }

  getState() {
    return this.state;
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispatch(action: Action): string | null {
    const current = this.read() ?? this.state;
    try {
      const next = { ...apply(current, action), version: current.version + 1 };
      localStorage.setItem(this.key, JSON.stringify(next));
      this.state = next;
      this.channel.postMessage('changed');
      this.emit();
      return null;
    } catch (e) {
      if (e instanceof GameError) return e.message;
      if (e instanceof DOMException) return '브라우저 저장 공간이 가득 찼습니다. 이미지 크기를 줄여 주세요.';
      throw e;
    }
  }

  isOnline(slot: Slot) {
    if (slot === this.presenceSlot) return true;
    const t = Number(localStorage.getItem(`${this.key}:presence:${slot}`) ?? 0);
    return Date.now() - t < OFFLINE_AFTER_MS;
  }

  setPresence(slot: Slot | null) {
    this.presenceSlot = slot;
    this.beat();
  }

  close() {
    if (this.presenceSlot) localStorage.removeItem(`${this.key}:presence:${this.presenceSlot}`);
    window.clearInterval(this.timer);
    window.removeEventListener('storage', this.onStorage);
    this.channel.close();
  }
}
