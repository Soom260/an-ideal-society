import { useEffect, useState } from 'react';
import { onSoundChange, play, setSound, soundSettings } from './sound';

/** 화면 왼쪽 아래 소리 켜고 끄기 + 음량 */
export function SoundToggle() {
  const [s, setS] = useState(soundSettings());
  useEffect(() => {
    const off = onSoundChange(() => setS(soundSettings()));
    return () => {
      off();
    };
  }, []);
  return (
    <div className="sound-toggle">
      <button
        className={s.on ? 'on' : ''}
        onClick={() => {
          setSound({ on: !s.on });
          if (!s.on) play('confirm');
        }}
        aria-label={s.on ? '소리 끄기' : '소리 켜기'}
      >
        {s.on ? '♪ 소리 켬' : '♪ 소리 끔'}
      </button>
      <button
        className={s.on && s.music ? 'on' : ''}
        disabled={!s.on}
        onClick={() => setSound({ music: !s.music })}
        aria-label={s.music ? '배경음 끄기' : '배경음 켜기'}
      >
        {s.music ? '♫ 음악 켬' : '♫ 음악 끔'}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={s.volume}
        disabled={!s.on}
        aria-label="음량"
        onChange={(e) => setSound({ volume: Number(e.target.value) })}
        onPointerUp={() => play('click')}
      />
    </div>
  );
}
