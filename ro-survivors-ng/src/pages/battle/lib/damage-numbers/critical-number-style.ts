import type { BattleEvent } from '@widgets/battle-arena';
/** 影像合成時使用的顏色與基礎大小。 */
interface CriticalNumberStyle {
  readonly color: string;
  readonly scale: number;
  readonly markCount: number;
}

/** 取樣後的浮字動畫值，可跨浮字重用。 */
export interface DamageNumberPose {
  lift: number;
  drift: number;
  scale: number;
  opacity: number;
}

// 暴擊色階的錨點：最黃 → 橘 → 最紅。字級與記號不隨階級變化，只換顏色。
const CRITICAL_COLOR_STOPS = ['#ffe066', '#ffc052', '#ff9f3d', '#ff7d49', '#ff5a55'] as const;

const MAX_CRITICAL_TIERS = 8;

const CRITICAL_POP_SCALE = 2.125;

/** 兩個十六進位色碼之間的線性插值。 */
function mixHexColor(from: string, to: string, ratio: number): string {
  const channel = (hex: string, index: number) => Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  const mixed = [0, 1, 2].map((index) => Math.round(channel(from, index) + (channel(to, index) - channel(from, index)) * ratio));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * 取樣暴擊色：第一階最黃，階級越高越偏紅，最高階為紅色。
 * 只換顏色，字級與驚嘆號不再隨階級變化（使用者：「字級固定、也不要有記號，
 * 就單純顏色不一樣就好，最高級是紅色」）。
 */
function criticalColor(tier: number): string {
  const level = Math.min(MAX_CRITICAL_TIERS, Math.max(1, Math.trunc(tier)));
  const stops = CRITICAL_COLOR_STOPS.length - 1;
  const position = (level - 1) / Math.max(1, MAX_CRITICAL_TIERS - 1) * stops;
  const low = Math.min(stops, Math.floor(position));
  const high = Math.min(stops, low + 1);
  return mixHexColor(CRITICAL_COLOR_STOPS[low]!, CRITICAL_COLOR_STOPS[high]!, position - low);
}

/** 回傳階級的視覺樣式。字級固定、不加記號，只有顏色由黃轉紅。 */
export function criticalNumberStyle(tier: number): CriticalNumberStyle {
  return { color: criticalColor(tier), scale: 1, markCount: 0 };
}

/**
 * 取樣傷害浮字的升降、橫移、縮放與淡出，依原作 pJ 的兩種動態模式。
 * 一般傷害傳入階級 0，與暴擊共用同一條拋物線。
 */
export function criticalNumberPose(
  ageMs: number, tier: number, straight: boolean, reducedMotion: boolean,
  velocityX = 0, travelMs = ageMs,
  out: DamageNumberPose = { lift: 0, drift: 0, scale: 1, opacity: 1 },
  /** 連擊總和起飛時不做進場彈大，避免停留中突然脹大。 */
  pop = true,
  /** 連擊總和的拋物線高度倍率；1 為原作的一般浮字軌跡。 */
  flightScale = 1,
): DamageNumberPose {
  const progress = Math.min(1, Math.max(0, ageMs) / (straight ? 900 : 1500));
  const lift = straight
    ? 0.06 * travelMs
    : 140 * Math.sin(1.5 * Math.PI * progress) - 290 * progress;
  out.lift = reducedMotion ? 0 : lift * flightScale;
  out.drift = reducedMotion ? 0 : straight ? velocityX * travelMs / 1000 : 260 * progress;
  out.scale = straight || reducedMotion || !pop ? 1 : CRITICAL_POP_SCALE * (1 - progress);
  out.opacity = straight ? Math.min(1, (1 - progress) / 0.4) : 1 - progress;
  return out;
}


/** 傷害浮字顏色。 */
export function damageNumberColor(event: Extract<BattleEvent, { type: 'damage' | 'heal' }>): string {
  if (event.type === 'heal') return '#00ff00';
  if (event.isPlayerTarget) return '#ff0000';
  if (event.crit) return '#ffd24a';
  if (event.status === 'poison') return '#9d5cff';
  if (event.status === 'burn') return '#ff7a3c';
  if (event.status === 'bleed') return '#ff4d5e';
  return '#ffffff';
}
