import type { BossAtomHost } from '../boss-atom-queue';
import type { Point } from '../cast';

/** 只鎖定施放時的座標，避免工作保留會移動的完整實體。 */
export function castOrigin({ source }: Pick<BossAtomHost, 'source'>): Point {
  return { x: source.x, y: source.y };
}

/** 只適用於所有欄位均為必填數字的設定。版本 1 可完整重建時省略自訂參數。 */
export function customParams<T extends Record<string, number>>(values: T, defaults: Record<keyof T, number>): T | undefined {
  for (const key in values) if (values[key] !== defaults[key]) return values;
  return undefined;
}
