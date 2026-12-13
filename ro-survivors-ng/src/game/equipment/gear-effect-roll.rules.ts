import { listGearEffects, type GearEffectKind } from './gear-effects.catalog';

/** 傳說品質會拿到 1 個小幅效果。 */
const MINOR_PER_LEGENDARY = 1;
/** 遺物品質會拿到 1 個小幅效果與 1 個改變玩法效果。 */
const RELIC_MINOR = 1;
const RELIC_GAMEPLAY = 1;

/**
 * 依品質決定要附加的裝備效果。
 *
 * - 傳說（品質 4）新增 1 個小幅效果。
 * - 遺物（品質 5）新增 1 個小幅效果與 1 個改變玩法效果。
 * - 其餘品質沒有裝備效果。
 *
 * 同一次呼叫不會重複抽到同一個效果；候選不足時回傳較少數量。亂數只透過傳入的 `rng` 取得，
 * 讓呼叫端能與掉落流程共用同一條序列。
 */
export function rollGearEffects(
  quality: number, rng: () => number, excluded: readonly string[] = [],
): readonly string[] {
  const legendary = quality >= 4;
  const relic = quality >= 5;
  if (!legendary) return [];
  /** 從指定種類抽取尚未使用的效果，並將抽中的識別碼加入共用排除集合。 */
  const pick = (kind: GearEffectKind, count: number, taken: Set<string>): string[] => {
    const pool = listGearEffects(kind).filter((effect) => !taken.has(effect.id) && !excluded.includes(effect.id));
    const picked: string[] = [];
    for (let i = 0; i < count && pool.length > 0; i++) {
      const index = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
      const [effect] = pool.splice(index, 1);
      if (!effect) break;
      taken.add(effect.id);
      picked.push(effect.id);
    }
    return picked;
  };
  const taken = new Set<string>();
  const minor = pick('minor', relic ? RELIC_MINOR : MINOR_PER_LEGENDARY, taken);
  const gameplay = pick('gameplay', relic ? RELIC_GAMEPLAY : 0, taken);
  return [...minor, ...gameplay];
}
