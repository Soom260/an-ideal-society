import { useMemo } from 'react';
import type { Character, SdLook } from '../game/types';
import { makeSd, PAL, SD_H, SD_W } from './sdArt';

export { HAIR_COLORS, HAIR_STYLES, OUTFITS, SKINS } from './sdArt';

export function renderSd(look: SdLook): string {
  const canvas = document.createElement('canvas');
  canvas.width = SD_W;
  canvas.height = SD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  makeSd(look.hairStyle, look.hairColor, look.skin, look.outfit).forEach((row, y) =>
    row.forEach((k, x) => {
      if (k) {
        ctx.fillStyle = PAL[k];
        ctx.fillRect(x, y, 1, 1);
      }
    }),
  );
  return canvas.toDataURL();
}

/** SD 도트. 걷지 않고 화면에 띄우는 용도만 */
export function Sprite({ character, scale = 2, title }: { character: Character; scale?: number; title?: string }) {
  const { sd, sdUpload } = character;
  const src = useMemo(() => sdUpload ?? renderSd(sd), [sdUpload, sd.hairStyle, sd.hairColor, sd.skin, sd.outfit]);
  return (
    <img
      className="sprite"
      src={src}
      alt={title ?? character.name}
      title={title ?? character.name}
      style={sdUpload ? { height: SD_H * scale } : { width: SD_W * scale, height: SD_H * scale }}
    />
  );
}
