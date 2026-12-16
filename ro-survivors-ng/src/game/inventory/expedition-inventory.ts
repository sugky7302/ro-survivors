import { BASE_LIMITS, isBaseProgress } from '../equipment/base-progress';
import { z } from 'zod';
import { expeditionId } from '../equipment/loadouts/expedition';

export const expeditionGear = z.strictObject({
  uid: expeditionId,
  itemId: z.int().positive(),
  tier: z.literal([1, 2, 3]),
  branch: z.enum(['power', 'speed', 'defense']).optional(),
  quality: z.int().nonnegative(),
  refine: z.int().nonnegative(),
  fp: z.int().nonnegative(),
  cards: z.array(z.int().positive().nullable()),
  /** 舊存檔相容欄位，符文已移除，讀入後不使用。 */
  runes: z.array(expeditionId.nullable()).optional(),
  affixes: z.array(z.strictObject({
    id: expeditionId, tier: z.int().min(1).max(7), value: z.number(), grafted: z.boolean(),
    skill: expeditionId.optional(),
  }).refine(affix => affix.id === 'skillLevel'
    ? !!affix.skill && (affix.value === 1 || affix.value === 2)
    : affix.skill === undefined)),
}).refine(gear => {
  const limit = BASE_LIMITS[gear.tier];
  return isBaseProgress(gear) && gear.refine <= limit.refine && gear.cards.length <= limit.cards &&
    gear.affixes.length <= limit.affixes &&
    gear.affixes.filter(affix => affix.grafted).length <= limit.grafts &&
    gear.affixes.filter(affix => affix.id === 'skillLevel').length <= 1;
});

export const expeditionInventory = z.strictObject({
  gear: z.array(expeditionGear),
  materials: z.record(expeditionId, z.int().nonnegative()),
}).refine(({ gear }) => new Set(gear.map(item => item.uid)).size === gear.length);

/** 共用倉庫的裝備與材料資料。角色和預設僅引用實例 UID。 */
export type ExpeditionInventory = z.infer<typeof expeditionInventory>;
