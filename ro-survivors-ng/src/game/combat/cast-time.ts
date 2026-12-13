/**
 * 詠唱時間純函式（對齊 soul_linker `VP` / `OP` / `sf`）。
 * 供戰鬥核心與角色面板「最大詠唱（單體／範圍）」共用。
 */

/** 詠唱 DEX 減免分母，來源：soul_linker `OP={single:100,area:150}`。 */
export const CAST_DEX_DIVISOR: Readonly<Record<'single' | 'area', number>> = {
  single: 100,
  area: 150,
};

/** 加速／詠唱速率轉冷卻係數（soul_linker `sf(h)`）。 */
export function hasteFactor(haste: number): number {
  return 1 / (1 + Math.max(0, haste));
}

/** 詠唱時間（soul_linker `VP(t,e,a)`：基礎秒數 × DEX 減免 × 詠唱速率）。 */
export function castTimeSeconds(
  baseCastSec: number,
  mode: 'single' | 'area',
  dex: number,
  castHaste: number,
): number {
  if (baseCastSec <= 0) return 0;
  const dexFactor = Math.max(0, 1 - dex / CAST_DEX_DIVISOR[mode]);
  return baseCastSec * dexFactor * hasteFactor(castHaste);
}
