import { useEffect, useState } from 'react';
import { other } from './game/rules';
import type { Slot } from './game/types';
import { LocalTransport } from './net/localTransport';
import type { Transport } from './net/transport';
import { CharacterEditor } from './ui/CharacterEditor';
import { GameScreen } from './ui/GameScreen';
import { SoundToggle } from './ui/SoundToggle';
import { play, unlockAudio } from './ui/sound';

unlockAudio();
// 누를 수 있는 버튼은 모두 작은 딸깍 소리
window.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement | null)?.closest?.('button');
  if (b && !(b as HTMLButtonElement).disabled) play('click');
});

interface Session {
  code: string;
  userId: string;
}

// 탭마다 따로 기억해서, 탭 두 개로 파트너 두 명을 테스트할 수 있게 한다
const SESSION_KEY = 'ias:session';

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function Login({ onLogin }: { onLogin: (s: Session) => void }) {
  const [code, setCode] = useState('');
  const [userId, setUserId] = useState('');
  return (
    <div className="center">
      <form
        className="panel login"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim() && userId.trim()) onLogin({ code: code.trim().toUpperCase(), userId: userId.trim() });
        }}
      >
        <h1>이상사회</h1>
        <label>
          파트너 코드
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="운영자에게 받은 코드" />
        </label>
        <label>
          아이디
          <input value={userId} onChange={(e) => setUserId(e.target.value)} />
        </label>
        <p className="hint">
          테스트 버전이에요. 비밀번호 없이 들어가고, 같은 브라우저의 탭 두 개를 파트너 두 명으로 써요.
        </p>
        <button className="primary" type="submit">
          들어가기
        </button>
      </form>
    </div>
  );
}

function Team({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [transport, setTransport] = useState<Transport | null>(null);
  useEffect(() => {
    const t = new LocalTransport(session.code);
    setTransport(t);
    return () => t.close();
  }, [session.code]);
  if (!transport) return null;
  return <TeamView transport={transport} session={session} onLogout={onLogout} />;
}

function TeamView({ transport, session, onLogout }: { transport: Transport; session: Session; onLogout: () => void }) {
  // 접속 상태는 상태 버전과 별개로 바뀌므로 알림마다 다시 그린다
  const [, force] = useState(0);
  useEffect(() => transport.subscribe(() => force((n) => n + 1)), [transport]);
  const state = transport.getState();

  const me = (['A', 'B'] as Slot[]).find((s) => state.players[s]?.userId === session.userId) ?? null;
  useEffect(() => transport.setPresence(me), [transport, me]);

  if (!me) {
    const full = !!state.players.A && !!state.players.B;
    return (
      <div className="center">
        {full ? (
          <div className="panel">
            <p className="error">이 파트너 코드는 이미 두 명이 쓰고 있어요.</p>
            <button onClick={onLogout}>돌아가기</button>
          </div>
        ) : (
          <CharacterEditor
            submitLabel="시작하기"
            onCancel={onLogout}
            onSubmit={(character) => transport.dispatch({ type: 'join', userId: session.userId, character })}
          />
        )}
      </div>
    );
  }

  return (
    <GameScreen
      state={state}
      me={me}
      partnerOnline={transport.isOnline(other(me))}
      dispatch={(a) => transport.dispatch(a)}
      onLogout={onLogout}
    />
  );
}

export default function App() {
  return (
    <>
      <Main />
      <SoundToggle />
    </>
  );
}

function Main() {
  const [session, setSession] = useState<Session | null>(loadSession);

  if (!session) {
    return (
      <Login
        onLogin={(s) => {
          sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
          setSession(s);
        }}
      />
    );
  }
  return (
    <Team
      session={session}
      onLogout={() => {
        sessionStorage.removeItem(SESSION_KEY);
        setSession(null);
      }}
    />
  );
}
