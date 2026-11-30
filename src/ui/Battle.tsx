import { useEffect, useRef, useState } from 'react';
import { ACTIONS, COMBOS, ENEMIES, MISSIONS, PLAYER_HP, type ActionKind, type BattleState, type ComboId } from '../game/battle';
import { findPlace } from '../game/content';
import type { Action, Character, Slot, TeamState } from '../game/types';
import { SegBar } from './Screens';
import { Sprite } from './Sprite';
import { Win } from './Win';
import { play } from './sound';

/** 도트 한 장: 문자 지도 + 팔레트 */
function PixelArt({ rows, pal, scale }: { rows: string[]; pal: Record<string, string>; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, cv.width, cv.height);
    rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (pal[ch]) {
          ctx.fillStyle = pal[ch];
          ctx.fillRect(x, y, 1, 1);
        }
      }),
    );
  }, [rows, pal]);
  return (
    <canvas
      ref={ref}
      className="sprite"
      width={rows[0].length}
      height={rows.length}
      style={{ width: rows[0].length * scale, height: rows.length * scale }}
    />
  );
}

const DRONE = [
  '..nnnnn..nnnnn..',
  '.....n....n.....',
  '..aaaaaaaaaaaa..',
  '.a.bbbbbbbbbb.a.',
  '...bccccccccb...',
  '..bccrrrrrrccb..',
  '..bccr....rccb..',
  '..bccrrrrrrccb..',
  '...bccccccccb...',
  '....bbbbbbbb....',
  '.....b....b.....',
  '....b......b....',
];
const DRONE_PAL = { n: '#a69ea1', a: '#646f7f', b: '#38373e', c: '#45445c', r: '#9c5a55' };

const GUARD: Character = { name: '경비병', sd: { hairStyle: 1, hairColor: 0, skin: 1, outfit: 0 }, expressions: [] };

function intentText(b: BattleState, key: string, names: Record<Slot, string>) {
  const e = b.enemies.find((x) => x.key === key)!;
  const i = e.intent;
  if (!i) return null;
  if (i.kind === 'guard') return { cls: 'guard', text: `방어 태세 -${i.power}` };
  return { cls: i.kind, text: `${i.kind === 'heavy' ? '강공격' : '공격'} → ${names[i.target!]} ${i.power}` };
}

/** 연계기 컷인: 화면을 가로지르는 띠 */
function CutIn({ combos, chars, onDone }: { combos: ComboId[]; chars: Character[]; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    play('cutin');
    const t = window.setTimeout(() => done.current(), 1100);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="cutin" onClick={onDone}>
      <div className="cutin-band">
        <div className="cutin-people">
          {chars.map((c, i) => (
            <Sprite key={i} character={c} scale={4} />
          ))}
        </div>
        <div className="cutin-text">
          <span>COMBO</span>
          <b>{combos.map((c) => COMBOS[c].name).join(' + ')}</b>
        </div>
      </div>
    </div>
  );
}

export function BattleView({
  state,
  me,
  run,
}: {
  state: TeamState;
  me: Slot;
  run: (a: Action) => void;
}) {
  const b = state.battle!;
  const m = MISSIONS[b.mission];
  const names = { A: state.players.A?.character.name ?? 'A', B: state.players.B?.character.name ?? 'B' };
  const partner: Slot = me === 'A' ? 'B' : 'A';
  const [action, setAction] = useState<ActionKind | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [cutin, setCutin] = useState<ComboId[] | null>(null);
  /** 맞았을 때 화면 흔들림 (턴 번호로 다시 재생) */
  const [shake, setShake] = useState(0);
  const place = findPlace(state.players[me]?.place);
  const picked = b.picks[me];
  const down = b.hp[me] <= 0;
  const alive = b.enemies.filter((e) => e.hp > 0);

  // 턴이 넘어가면: 선택 초기화, 피격음, 연계기 컷인
  const lastTurn = useRef(b.turn);
  useEffect(() => {
    if (b.turn === lastTurn.current) return;
    lastTurn.current = b.turn;
    setAction(null);
    setTarget(null);
    if (b.combos.length) setCutin(b.combos);
    else if (b.hits?.length) play('hit');
    // 우리 편이 맞으면 크게, 적만 맞으면 작게 흔든다
    if (b.hits?.some((h) => h.target === 'A' || h.target === 'B')) setShake(b.turn * 2);
    else if (b.hits?.length) setShake(b.turn * 2 + 1);
    if (b.result) window.setTimeout(() => play(b.result === 'win' ? 'levelUp' : 'sleep'), 300);
  }, [b.turn, b.combos, b.hits, b.result]);

  const canConfirm = !!action && (action !== 'attack' || !!target) && !picked && !down && !b.result;
  const confirm = () => {
    if (!canConfirm) return;
    play('confirm');
    run({ type: 'battlePick', slot: me, action: action!, target: action === 'attack' ? target! : undefined });
  };

  // 키보드: 1~4 행동, ←→ 표적, Enter 확정
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      const n = Number(e.key);
      if (n >= 1 && n <= ACTIONS.length && !picked) {
        const a = ACTIONS[n - 1].id;
        setAction(a);
        if (a === 'attack' && !target) setTarget(alive[0]?.key ?? null);
        play('move');
      } else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') && action === 'attack') {
        const i = alive.findIndex((x) => x.key === target);
        const step = e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : 1;
        const next = alive[(i + step + alive.length) % alive.length];
        if (next) setTarget(next.key);
        play('move');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        confirm();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const hitOn = (key: string) => b.hits?.filter((h) => h.target === key).reduce((a, h) => a + h.amount, 0);
  const status = (s: Slot) => (b.hp[s] <= 0 ? '쓰러짐' : b.picks[s] ? '행동 정함' : '고르는 중');

  return (
    <>
      {cutin && (
        <CutIn
          combos={cutin}
          chars={(['A', 'B'] as Slot[]).map((s) => state.players[s]!.character)}
          onDone={() => setCutin(null)}
        />
      )}
      <Win title={`battle.view — ${m.name}`} className="view" extra={<span className="turn-tag">TURN {String(b.turn).padStart(2, '0')}</span>}>
        <div key={shake} className={`battle ${shake ? (shake % 2 ? 'shake-s' : 'shake') : ''}`}>
          {place?.image && <img className="battle-bg" src={place.image} alt="" />}
          <div className="battle-enemies">
            {b.enemies.map((e) => {
              const def = ENEMIES[e.def];
              const it = intentText(b, e.key, names);
              const dmg = hitOn(e.key);
              const dead = e.hp <= 0;
              return (
                <button
                  key={e.key}
                  className={`enemy ${dead ? 'dead' : ''} ${target === e.key && action === 'attack' ? 'targeted' : ''}`}
                  disabled={dead || action !== 'attack' || !!picked}
                  onClick={() => {
                    setTarget(e.key);
                    play('move');
                  }}
                >
                  {it && !dead && <span key={b.turn} className={`intent ${it.cls}`}>{it.text}</span>}
                  <span key={dmg ? b.turn : 0} className={`enemy-art ${dmg ? 'hit' : ''}`}>
                    {def.look === 'drone' ? <PixelArt rows={DRONE} pal={DRONE_PAL} scale={4} /> : <Sprite character={GUARD} scale={3} />}
                    {!!dmg && (
                      <span key={b.turn} className="dmg">
                        -{dmg}
                      </span>
                    )}
                  </span>
                  <span className="enemy-name">{def.name}</span>
                  <SegBar value={e.hp} total={def.hp} className="hp-bar enemy-hp" />
                  {target === e.key && action === 'attack' && !picked && <span className="aim">▲ 표적</span>}
                </button>
              );
            })}
          </div>
          <div className="battle-party">
            {(['A', 'B'] as Slot[]).map((s) => {
              const ch = state.players[s]!.character;
              const dmg = hitOn(s);
              return (
                <div key={s} className={`member ${b.hp[s] <= 0 ? 'down' : ''} ${s === me ? 'me' : ''}`}>
                  <span key={dmg ? b.turn : 0} className={`member-art ${dmg ? 'hit' : ''}`}>
                    <Sprite character={ch} scale={2} />
                    {!!dmg && (
                      <span key={b.turn} className="dmg">
                        -{dmg}
                      </span>
                    )}
                  </span>
                  <div>
                    <b>{ch.name}</b>
                    <SegBar value={b.hp[s]} total={PLAYER_HP} className="hp-bar" />
                    <small>
                      HP {b.hp[s]}/{PLAYER_HP} · {status(s)}
                    </small>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Win>

      <Win title="작전.log" className="dialogue mode-battle">
        <div className="battle-panel">
          <div className="battle-actions">
            {b.result ? (
              <div className="battle-result">
                <b className={`res-${b.result}`}>{b.result === 'win' ? '작전 성공' : '작전 실패'}</b>
                <p>{b.result === 'win' ? m.win.text : m.lose.text}</p>
                <button className="primary" onClick={() => run({ type: 'endBattle', slot: me })}>
                  작전 종료
                </button>
              </div>
            ) : down ? (
              <p className="muted">쓰러졌다. {names[partner]}이(가) 응급처치로 일으켜 줄 수 있다.</p>
            ) : picked ? (
              <p className="muted">
                정했다: <b>{ACTIONS.find((a) => a.id === picked.action)?.label}</b>
                {picked.target && ` → ${ENEMIES[b.enemies.find((e) => e.key === picked.target)!.def].name}`}.{' '}
                {b.picks[partner] || b.hp[partner] <= 0 ? '' : `${names[partner]}을(를) 기다리는 중…`}
              </p>
            ) : (
              <>
                <div className="act-grid">
                  {ACTIONS.map((a, i) => (
                    <button
                      key={a.id}
                      className={action === a.id ? 'act on' : 'act'}
                      onClick={() => {
                        setAction(a.id);
                        if (a.id === 'attack' && !target) setTarget(alive[0]?.key ?? null);
                        play('move');
                      }}
                    >
                      <span className="option-no">{i + 1}</span>
                      <b>{a.label}</b>
                      <small>{a.desc}</small>
                    </button>
                  ))}
                </div>
                <div className="act-confirm">
                  <span className="muted small">
                    {action === 'attack' ? '위에서 표적을 고른다 (←→)' : '파트너가 뭘 고를지는 무전·대화로 맞춰야 한다'}
                  </span>
                  <button className="primary" disabled={!canConfirm} onClick={confirm}>
                    행동 확정 (Enter)
                  </button>
                </div>
              </>
            )}
          </div>
          <div className="battle-log">
            <span className="hud-label">LAST TURN</span>
            <ul>
              {b.log.map((l, i) => (
                <li key={`${b.turn}-${i}`} className={l.startsWith('◆') ? 'combo' : ''}>
                  {l}
                </li>
              ))}
            </ul>
            <span className="hud-label">COMBO</span>
            <ul className="combo-list">
              {Object.values(COMBOS).map((c) => (
                <li key={c.name}>
                  <b>{c.name}</b> {c.desc}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Win>
    </>
  );
}
