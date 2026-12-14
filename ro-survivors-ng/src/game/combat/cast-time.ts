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

/** 主動技能只接受變動詠唱與冷卻修正，完全不讀取武器攻速。 */
export interface CastModifiers {
  readonly dex: number;
  readonly int: number;
  readonly castReduction?: number;
  readonly cdr?: number;
}

/** 由技能資料表指定的三段原始時間。單位均為毫秒。 */
export interface CastPhases {
  readonly castMs: number;
  readonly actionMs: number;
  readonly cooldownMs: number;
}

/** 只縮短變動詠唱及獨立冷卻。保留超額詠唱減免供指定天賦查詢。 */
export function activeTiming(phases: CastPhases, mode: 'single' | 'area', stats: CastModifiers) {
  const reduction = (stats.dex + stats.int / 2) / CAST_DEX_DIVISOR[mode] + (stats.castReduction ?? 0);
  const castMs = phases.castMs * Math.max(0, 1 - reduction);
  const actionMs = phases.actionMs;
  const cooldownMs = phases.cooldownMs * (1 - Math.min(1, Math.max(0, stats.cdr ?? 0)));
  const intervalMs = castMs + actionMs + cooldownMs;
  if (phases.castMs < 0 || phases.cooldownMs < 0 || actionMs < 0 || !Number.isFinite(intervalMs) || intervalMs <= 0) {
    throw new RangeError('各段時間不可為負，自動技能總間隔必須為正數。');
  }
  return { castMs, actionMs, cooldownMs, intervalMs, excessCast: phases.castMs > 0 ? Math.max(0, reduction - 1) : 0 };
}
