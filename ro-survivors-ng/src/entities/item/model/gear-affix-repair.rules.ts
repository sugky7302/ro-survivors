import {
  getBasicAttackAffixValue,
  getEffectiveItemTier,
  getLegacyDropAffixValue,
  getTierDefinition,
  getSlotDropAffixValue,
  isLegacyAffixStat,
  isPrimaryAffixStat,
  isSecondaryAffixStat,
} from './equipment.rules';
import { FORGE_FIXED_STATS, FORGE_QUALITIES } from './forge.data';
import { forgeAffixAt, forgeQualityAt, readForgeState } from './forge.rules';
import { BASIC_ATTACK_SKILL_ID, SKILL_AFFIX_DAMAGE_RANGE } from './rarity';
import { LegacyAffixStat, type GearAffix, type GearInstance, type ItemTier } from './types';

/** 舊存檔專用詞條的 T1 修補下限。比例存為小數，拾取半徑沿用舊存檔的換算倍率。 */
const LEGACY_COMPAT_BASE_VALUES: Readonly<Record<LegacyAffixStat, number>> = {
  [LegacyAffixStat.Dmg]: 0.01,
  [LegacyAffixStat.Cast]: 0.01,
  [LegacyAffixStat.Regen]: 0.1,
  [LegacyAffixStat.Pickup]: 0.03,
  [LegacyAffixStat.Exp]: 0.01,
  [LegacyAffixStat.Zeny]: 0.03,
  [LegacyAffixStat.Dodge]: 0.01,
};

/** 倉庫的原始詞條允許未辨識欄位，修補不變更其他存檔資料。 */
type SavedGear = Pick<GearInstance, 'itemId' | 'tier' | 'refine' | 'forge' | 'affixPoolRules'> & {
  readonly affixes?: readonly unknown[];
};

/** 取得零值舊制詞條的同階最低值。未知詞條交由原存檔格式保留。 */
function minimumLegacyAffixValue(stat: string, tier: ItemTier): number | undefined {
  if (isPrimaryAffixStat(stat) || isSecondaryAffixStat(stat)) return getLegacyDropAffixValue(stat, tier);
  if (isLegacyAffixStat(stat)) return LEGACY_COMPAT_BASE_VALUES[stat] * getTierDefinition(tier).mult;
  if (stat === BASIC_ATTACK_SKILL_ID) return getBasicAttackAffixValue(tier);
  if (stat === 'skill') return SKILL_AFFIX_DAMAGE_RANGE[0];
  return undefined;
}

/** 檢查詞條是否保存了需要修復的零值。 */
function isZeroAffix(value: unknown): value is GearAffix {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<GearAffix>;
  return typeof candidate.stat === 'string' && candidate.value === 0;
}

/** 以同階最低值修補零值，保留詞條順序、品質、目標與鎖定狀態。 */
export function repairZeroGearAffixes<G extends SavedGear>(gear: G): G {
  if (!gear.affixes?.some(isZeroAffix)) return gear;

  const tier = getEffectiveItemTier(gear);
  const forge = readForgeState(gear);
  const quality = forge && forgeQualityAt(forge.startQuality, gear.refine ?? 0);
  const fixedCount = quality === undefined ? 0 : FORGE_QUALITIES[quality].fixed;
  const rolls = forge?.rolls.slice();
  let repaired = false;
  let rollsChanged = false;
  const affixes = gear.affixes.map((affix, index) => {
    if (!isZeroAffix(affix)) return affix;

    let minimum: number | undefined;
    const rollIndex = index - fixedCount;
    const roll = rolls?.[rollIndex];
    if (quality !== undefined && rolls && roll?.stat === affix.stat && roll.skill === affix.skill) {
      const lowest = { ...roll, valueRoll: 0 };
      minimum = forgeAffixAt(quality, lowest).value;
      rolls[rollIndex] = lowest;
      rollsChanged = true;
    } else if (quality !== undefined && index < fixedCount && FORGE_FIXED_STATS[index] === affix.stat) {
      minimum = forgeAffixAt(quality, { stat: affix.stat, tierRoll: 0, valueRoll: 0 }, true).value;
    } else {
      minimum = (gear.affixPoolRules !== undefined ? getSlotDropAffixValue(affix.stat, tier) : undefined)
        ?? minimumLegacyAffixValue(affix.stat, tier);
    }

    if (minimum === undefined) return affix;
    repaired = true;
    return { ...affix, value: minimum };
  });

  if (!repaired) return gear;
  if (rollsChanged) return { ...gear, affixes, forge: { ...forge, rolls } };
  return { ...gear, affixes };
}
