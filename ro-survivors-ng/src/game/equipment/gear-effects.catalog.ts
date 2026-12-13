import data from './data/gear-effects.data.json';
import type { GearEffectKind } from './gear-effect-kind';
import type { GearEffectsData, GearEffectDefinition } from './gear-effects.schema';

export { GearEffectKind } from './gear-effect-kind';

const catalog = data as unknown as GearEffectsData;

/** 全部裝備效果（依資料檔順序）。 */
export const GEAR_EFFECTS: readonly GearEffectDefinition[] = catalog.effects;

const byId = new Map(GEAR_EFFECTS.map((effect) => [effect.id, effect]));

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
