/** 對應玩家血條的色相、飽和度與亮度。 */
export interface HpBarTone {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

const fullHealthTone: HpBarTone = { h: 140, s: 88, l: 56 };
const greenHealthTone: HpBarTone = { h: 114, s: 88, l: 54 };
const yellowHealthTone: HpBarTone = { h: 53, s: 100, l: 54 };
const lowHealthTone: HpBarTone = { h: 0, s: 100, l: 62 };
const avatarFullHealthDarkening = 12;

/** 沿相鄰色相之間的高飽和度區間插值，避免過渡色變灰。 */
function interpolateHpBarTone(from: HpBarTone, to: HpBarTone, progress: number): HpBarTone {
  return {
    h: from.h + (to.h - from.h) * progress,
    s: from.s + (to.s - from.s) * progress,
    l: from.l + (to.l - from.l) * progress,
  };
}

/** 依實際生命比例取得玩家兩處血條的色調。護盾和繪製寬度不參與判斷。 */
export function hpBarTone(ratio: number): HpBarTone {
  const hp = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  if (hp >= 0.6) return interpolateHpBarTone(fullHealthTone, greenHealthTone, (1 - hp) / 0.4);
  if (hp >= 0.5) return interpolateHpBarTone(greenHealthTone, yellowHealthTone, (0.6 - hp) / (0.6 - 0.5));
  if (hp > 0.25) return interpolateHpBarTone(yellowHealthTone, lowHealthTone, (0.5 - hp) / 0.25);
  return { ...lowHealthTone };
}

/** 沿用玩家色階，僅在四分之三血到滿血之間平順加深頭像血條。 */
export function avatarHpBarTone(ratio: number): HpBarTone {
  const tone = hpBarTone(ratio);
  if (!Number.isFinite(ratio) || ratio <= 0.75) return tone;
  const progress = Math.min(1, (ratio - 0.75) * 4);
  const darkening = avatarFullHealthDarkening * progress ** 2 * (3 - 2 * progress);
  return { ...tone, l: tone.l - darkening };
}

/** 決定相鄰血量與護盾段的百分比。合計超出生命上限時共同縮放。 */
export function playerBarSegments(hp: number, maxHp: number, shield = 0): { hp: number; shield: number } {
  const life = Math.max(0, hp);
  const barrier = Math.max(0, shield);
  const capacity = Math.max(maxHp, life + barrier);
  return capacity > 0
    ? { hp: life / capacity * 100, shield: barrier / capacity * 100 }
    : { hp: 0, shield: 0 };
}
