/** 對應玩家血條的色相、飽和度與亮度。 */
export interface HpBarTone {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

/** 依生命比例取得色調。護盾和繪製寬度不參與判斷。 */
export function hpBarTone(ratio: number): HpBarTone {
  const hp = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  if (hp >= 0.5) return { h: 212, s: 85, l: Math.max(54, 22 + 40 * hp) };
  if (hp <= 0.25) return { h: 0, s: 100, l: 62 };
  const warning = (0.5 - hp) * 4;
  return { h: 38 - 26 * warning, s: 100, l: 54 + 2 * warning };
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
