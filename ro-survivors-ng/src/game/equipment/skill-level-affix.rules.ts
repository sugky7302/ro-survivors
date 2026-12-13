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

/** 依品質、武器底材和可穿戴職系決定候選。 */
export function gearSkillLevelTargets(itemId: number, quality: number): readonly SkillLevelTarget[] {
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
  readonly affixPoolRules?: 1 | 2;
  readonly forge?: unknown;
  readonly affixes?: readonly unknown[];
}): SkillLevelTarget | undefined {
  if (gear.affixPoolRules === undefined || gear.forge !== undefined || !gear.affixes?.length) return undefined;
  const targets = gearSkillLevelTargets(gear.itemId, gear.quality ?? 0);
  for (const affix of gear.affixes) {
    if (!affix || typeof affix !== 'object') continue;
    const { stat, skill, value } = affix as Readonly<Record<string, unknown>>;
    if (stat === SKILL_LEVEL_AFFIX && value === 1 && isSkillLevelTarget(skill) && targets.includes(skill)) return skill;
  }
  return undefined;
}
