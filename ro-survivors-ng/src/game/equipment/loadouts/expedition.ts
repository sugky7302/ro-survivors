import { z } from 'zod';
import { wizardTrialStateSchema } from '../../talents/wizard-trial-state';

export const expeditionId = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/);

export const expeditionSelection = z.strictObject({
  talentLoadout: z.string().trim().min(1).max(32).optional(),
  core: expeditionId.nullable(),
  designated: z.array(expeditionId).max(3).readonly().optional(),
  banished: z.array(expeditionId).readonly(),
}).refine(({ core, banished, designated }) =>
  (!designated || (new Set(designated).size === designated.length && designated.every(id => !banished.includes(id)))) &&
  new Set(banished).size === banished.length && (core === null || !banished.includes(core)),
).readonly();

/** 保存角色或預設指定的舊核心、有序指定與放逐清單，不含局內取得的技能。 */
export type ExpeditionSelection = z.infer<typeof expeditionSelection>;

/** 依放逐前的合法技能數計算上限。資格由帳號判定，不讀取局內次數。 */
export function expeditionBanishLimit(size: number, unlocked: boolean): number {
  return unlocked && Number.isSafeInteger(size) ? Math.max(0, Math.min(Math.floor(size * 0.4), size - 6)) : 0;
}

/** 比對目前合法池。鎖定時呼叫端須提供空的有效清單，原預設另存。 */
export function isEligibleSelection(selection: ExpeditionSelection, pool: ReadonlySet<string>, unlocked: boolean): boolean {
  return expeditionSelection.safeParse(selection).success &&
    (selection.core === null || pool.has(selection.core)) &&
    selection.banished.length <= expeditionBanishLimit(pool.size, unlocked) &&
    selection.banished.every(id => pool.has(id));
}

/** 快照只接受有限的候選權重與合法配置，舊局可省略整份資料。 */
export const expeditionPlanSchema = z.object({
  pool: z.array(z.object({
    id: expeditionId, name: z.string(), level: z.int().nonnegative(), rune: z.boolean().optional(),
    weight: z.literal([100, 150, 200]),
  })),
  precision: z.int().nonnegative().optional(),
  ferocity: z.int().nonnegative().optional(),
  mastery: z.int().nonnegative().optional(),
  knightDemoPending: z.literal(true).optional(),
  ironwall: z.object({ capacity: z.int().positive(), power: z.int().positive() }).optional(),
  talentDraws: z.int().min(0).max(2).optional(),
  talentPool: z.record(expeditionId, z.int().positive()).optional(),
  wizardTrial: wizardTrialStateSchema.optional(),
  officialTalents: z.literal(true).optional(),
  wizardTalents: z.partialRecord(z.enum(['icePrison', 'thunderIceNeedle', 'doublePageChant']), wizardTrialStateSchema).optional(),
  talentDemos: z.array(expeditionId).optional(),
  pickedTalents: z.record(expeditionId, z.int().positive()).optional(),
  limit: z.int().nonnegative(),
  core: expeditionId.nullable(),
  banished: z.array(expeditionId),
}).refine(({ pool, limit, core, banished, talentPool, pickedTalents }) => {
  // 新局的解鎖費用與效果等級分開。舊局仍允許以四級以上的投入等級還原效果。
  if (Object.entries(pickedTalents ?? {}).some(([id, value]) =>
      !talentPool || !Object.hasOwn(talentPool, id) || (value !== 1 && !(value >= 4 && value === talentPool[id])))) return false;
  const ids = new Set(pool.map(skill => skill.id));
  return ids.size === pool.length && (limit === 0 || limit === expeditionBanishLimit(ids.size, true)) &&
    isEligibleSelection({ core, banished }, ids, limit > 0);
});

/** 保存本局實際採用的職業技能池及放逐額度。 */
export type ExpeditionPlan = z.infer<typeof expeditionPlanSchema>;
