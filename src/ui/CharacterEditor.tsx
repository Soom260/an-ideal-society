import { useState } from 'react';
import type { Character, SdLook } from '../game/types';
import { loadImage } from './image';
import { HAIR_COLORS, HAIR_STYLES, OUTFITS, SKINS, Sprite } from './Sprite';

const EMPTY: Character = {
  name: '',
  sd: { hairStyle: 0, hairColor: 0, skin: 0, outfit: 0 },
  expressions: [],
};

function Swatches({ colors, value, onChange }: { colors: string[]; value: number; onChange: (i: number) => void }) {
  return (
    <div className="swatches">
      {colors.map((c, i) => (
        <button
          key={c}
          type="button"
          className={i === value ? 'swatch on' : 'swatch'}
          style={{ background: c }}
          aria-label={`색 ${i + 1}`}
          onClick={() => onChange(i)}
        />
      ))}
    </div>
  );
}

export function CharacterEditor({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Character;
  submitLabel: string;
  onSubmit: (c: Character) => void;
  onCancel?: () => void;
}) {
  const [c, setC] = useState<Character>(initial ?? EMPTY);
  const [exprName, setExprName] = useState('');
  /** 고른 스탠딩 사진. '추가'를 눌러야 목록에 들어간다 */
  const [pending, setPending] = useState<string | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [error, setError] = useState('');

  const setSd = (patch: Partial<SdLook>) => setC({ ...c, sd: { ...c.sd, ...patch } });

  async function uploadSd(file?: File) {
    if (!file) return;
    try {
      setC({ ...c, sdUpload: await loadImage(file, 80, true) });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function pickExpression(file?: File) {
    if (!file) return;
    try {
      setPending(await loadImage(file, 480));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function addExpression() {
    const name = exprName.trim();
    if (!pending) return setError('스탠딩 사진을 먼저 골라 주세요.');
    if (!name) return setError('표정 이름을 적어야 추가할 수 있어요.');
    if (c.expressions.some((x) => x.name === name)) return setError('같은 이름의 표정이 이미 있어요.');
    setC({ ...c, expressions: [...c.expressions, { name, src: pending }] });
    setPending(null);
    setExprName('');
    setFileKey((k) => k + 1);
    setError('');
  }

  return (
    <form
      className="panel editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (!c.name.trim()) return setError('캐릭터 이름을 적어 주세요.');
        onSubmit({ ...c, name: c.name.trim() });
      }}
    >
      <h2>캐릭터</h2>
      <label>
        이름
        <input value={c.name} maxLength={12} onChange={(e) => setC({ ...c, name: e.target.value })} />
      </label>

      <section>
        <h3>SD 도트</h3>
        <p className="hint">장소 화면과 대사 줄에 떠요. 기본 파츠로 꾸미거나 직접 올릴 수 있어요.</p>
        <div className="sd-row">
          <div className="sd-preview">
            <Sprite character={c} scale={3} />
          </div>
          <div className="sd-parts">
            {c.sdUpload ? (
              <p className="hint">올린 도트를 쓰는 중이에요.</p>
            ) : (
              <>
                <label>
                  머리 모양
                  <select value={c.sd.hairStyle} onChange={(e) => setSd({ hairStyle: Number(e.target.value) })}>
                    {HAIR_STYLES.map((n, i) => (
                      <option key={n} value={i}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="part-label">머리 색</span>
                <Swatches colors={HAIR_COLORS} value={c.sd.hairColor} onChange={(i) => setSd({ hairColor: i })} />
                <span className="part-label">피부</span>
                <Swatches colors={SKINS} value={c.sd.skin} onChange={(i) => setSd({ skin: i })} />
                <span className="part-label">옷</span>
                <Swatches colors={OUTFITS} value={c.sd.outfit} onChange={(i) => setSd({ outfit: i })} />
              </>
            )}
            <label className="file">
              내 도트 올리기
              <input type="file" accept="image/*" onChange={(e) => uploadSd(e.target.files?.[0])} />
            </label>
            {c.sdUpload && (
              <button type="button" className="link" onClick={() => setC({ ...c, sdUpload: undefined })}>
                기본 도트로 돌아가기
              </button>
            )}
          </div>
        </div>
      </section>

      <section>
        <h3>스탠딩</h3>
        <p className="hint">올리지 않으면 대화 때 대사만 나와요. 표정은 원하는 만큼 올릴 수 있어요.</p>
        <div className="expr-list">
          {c.expressions.map((x, i) => (
            <figure key={i}>
              <img src={x.src} alt={x.name} />
              <figcaption>
                {x.name}
                <button
                  type="button"
                  className="link"
                  onClick={() => setC({ ...c, expressions: c.expressions.filter((_, j) => j !== i) })}
                >
                  삭제
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="expr-add">
          <div className="expr-pending">{pending ? <img src={pending} alt="고른 스탠딩" /> : <span className="muted">사진</span>}</div>
          <label className="file">
            {pending ? '사진 바꾸기' : '사진 고르기'}
            <input key={fileKey} type="file" accept="image/*" onChange={(e) => pickExpression(e.target.files?.[0])} />
          </label>
          <input
            placeholder="표정 이름 (예: 평소)"
            value={exprName}
            maxLength={12}
            onChange={(e) => setExprName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addExpression();
              }
            }}
          />
          <button type="button" className="primary" disabled={!pending || !exprName.trim()} onClick={addExpression}>
            추가
          </button>
        </div>
      </section>

      {error && <p className="error">{error}</p>}
      <div className="buttons">
        {onCancel && (
          <button type="button" onClick={onCancel}>
            취소
          </button>
        )}
        <button type="submit" className="primary">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
