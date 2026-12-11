import data from '../data/gear-effects.data.json';
import type { GearEffectKind } from './gear-effect-kind';
import type { GearEffectsData, GearEffectDefinition } from './gear-effects.schema';

export { GearEffectKind } from './gear-effect-kind';

const catalog = data as unknown as GearEffectsData;

/** 全部裝備效果（依資料檔順序）。 */
export const GEAR_EFFECTS: readonly GearEffectDefinition[] = catalog.effects;

const byId = new Map(GEAR_EFFECTS.map((effect) => [effect.id, effect]));

/** 傳說品質會拿到 1 個小幅效果。 */
const MINOR_PER_LEGENDARY = 1;
/** 遺物品質會拿到 1 個小幅效果與 1 個改變玩法效果。 */
const RELIC_MINOR = 1;
const RELIC_GAMEPLAY = 1;

/** 取得效果定義；未知 ID 回傳 undefined（舊存檔可能帶有已移除的效果）。 */
export function getGearEffect(id: string): GearEffectDefinition | undefined {
  return byId.get(id);
}

/** 列出指定種類的效果；省略種類時回傳全部，供升階三選一介面使用。 */
export function listGearEffects(kind?: GearEffectKind): readonly GearEffectDefinition[] {
  return kind ? GEAR_EFFECTS.filter((effect) => effect.kind === kind) : GEAR_EFFECTS;
}

/** 由效果取得單一數值參數；缺少時使用呼叫端提供的預設值。 */
export function gearEffectParam(effect: GearEffectDefinition, key: string, fallback = 0): number {
  return effect.params[key] ?? fallback;
}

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

/** 查詢一組效果中的定義；忽略未知 ID，方便舊存檔相容。 */
export function resolveGearEffects(ids: readonly string[] | undefined): readonly GearEffectDefinition[] {
  if (!ids || ids.length === 0) return [];
  const out: GearEffectDefinition[] = [];
  for (const id of ids) {
    const effect = byId.get(id);
    if (effect) out.push(effect);
  }
  return out;
}
