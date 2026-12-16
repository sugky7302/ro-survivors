import type { ExpeditionRecord } from '../saves/run-session/expedition-contract';
import { JobId } from '../jobs/job.constants';
import { EQUIPMENT_CATALOG } from './equipment.catalog';
import { GearSlotKind, RarityIndex, SKILL_LEVEL_AFFIX } from '../items/item-identifiers';
import { MAGIC_WEAPON_TYPES } from './refine.catalog';

/** 首批四種技能與對應的語系鍵。 */
export const SKILL_LEVEL_NAMES = {
  soul_strike: 'skill.soulStrike.name',
  firebolt: 'skill.firebolt.name',
  coldbolt: 'skill.coldbolt.name',
  lightning: 'skill.lightning.name',
} as const;

/** 能由首批詞條指定的技能識別碼。 */
export type SkillLevelTarget = keyof typeof SKILL_LEVEL_NAMES;

/** 可以取得這組技能的法師職系。 */
const MAGE_LINEAGE: ReadonlySet<JobId> = new Set([JobId.Mage, JobId.Wizard, JobId.Sage]);

/** 檢查技能識別碼是否屬於首批規格。 */
export function isSkillLevelTarget(value: unknown): value is SkillLevelTarget {
  return typeof value === 'string' && Object.hasOwn(SKILL_LEVEL_NAMES, value);
}

/**
 * 「+技能等級」詞綴已停用：技能等級不再提高基礎傷害，詞綴不再產生、鍛造或生效。
 * 舊存檔的這條詞綴在讀取倉庫時移除。保留函式以維持呼叫端與舊重播的相容。
 */
export const SKILL_LEVEL_AFFIX_ENABLED = false;

/** 依品質、武器底材和可穿戴職系決定候選。詞綴停用後恆為空。 */
export function gearSkillLevelTargets(itemId: number, quality: number): readonly SkillLevelTarget[] {
  if (!SKILL_LEVEL_AFFIX_ENABLED) return [];
  const item = EQUIPMENT_CATALOG[itemId];
  if (!(quality >= RarityIndex.Epic) || item?.slot !== GearSlotKind.Weapon ||
      (item.wtype === undefined || !MAGIC_WEAPON_TYPES.has(item.wtype)) ||
      (item.jobs?.length && !item.jobs.some((job) => MAGE_LINEAGE.has(job)))) return [];
  return Object.keys(SKILL_LEVEL_NAMES) as SkillLevelTarget[];
}

/** 讀取一般裝備唯一的合法加級詞條。 */
export function readGearSkillLevelAffix(gear: {
  readonly itemId: number;
  readonly quality?: number;
  readonly baseProgress?: import('./base-progress').BaseProgress;
  readonly affixPoolRules?: 1 | 2;
  readonly forge?: unknown;
  readonly affixes?: readonly unknown[];
}): SkillLevelTarget | undefined {
  if ((!gear.baseProgress && gear.affixPoolRules === undefined) || gear.forge !== undefined || !gear.affixes?.length) return undefined;
  const targets = gearSkillLevelTargets(gear.itemId, gear.quality ?? 0);
  for (const affix of gear.affixes) {
    if (!affix || typeof affix !== 'object') continue;
    const { stat, skill, value } = affix as Readonly<Record<string, unknown>>;
    if (stat === SKILL_LEVEL_AFFIX && (value === 1 || (gear.baseProgress && value === 2)) && isSkillLevelTarget(skill) && targets.includes(skill)) return skill;
  }
  return undefined;
}

/** 從已驗證的出征副本合計穿戴中的加級詞綴。未學會的技能只供抽卡權重查詢。 */
export function expeditionSkillLevels(record: ExpeditionRecord): Readonly<Record<string, number>> {
  const equipped = new Set(Object.values(record.character.equipped));
  const levels: Record<string, number> = Object.create(null);
  for (const item of record.inventory.gear) {
    if (!equipped.has(item.uid)) continue;
    for (const affix of item.affixes) {
      if (affix.id !== 'skillLevel' || !affix.skill) continue;
      levels[affix.skill] = (levels[affix.skill] ?? 0) + affix.value;
    }
  }
  return Object.freeze(levels);
}
