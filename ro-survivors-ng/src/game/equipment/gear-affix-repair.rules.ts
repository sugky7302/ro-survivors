import { createMulberry32 } from '@engine';
import { affixEffectKey, innateEffectKeys } from './affix-overlap.rules';
import { BASE_AFFIX_STATS } from './base-progress';
import { rollAffixTierValue } from '../items/affix-tiers.rules';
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
import { FORGE_FIXED_STATS } from './forge.catalog';
import { forgeAffixAt, forgeRuleAt, readForgeState } from './forge.rules';
import { BASIC_ATTACK_SKILL_ID, SKILL_AFFIX_DAMAGE_RANGE } from '../items/rarity.catalog';
import { LegacyAffixStat, type GearAffix, type GearInstance, type ItemTier } from './equipment.types';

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
  const rule = forge && forgeRuleAt(forge, gear.refine ?? 0);
  const fixedCount = rule?.fixed ?? 0;
  const rolls = forge?.rolls.slice();
  let repaired = false;
  let rollsChanged = false;
  const affixes = gear.affixes.map((affix, index) => {
    if (!isZeroAffix(affix)) return affix;

    let minimum: number | undefined;
    const rollIndex = index - fixedCount;
    const roll = rolls?.[rollIndex];
    if (rule && rolls && roll?.stat === affix.stat && roll.skill === affix.skill) {
      const lowest = { ...roll, valueRoll: 0 };
      minimum = forgeAffixAt(rule, lowest).value;
      rolls[rollIndex] = lowest;
      rollsChanged = true;
    } else if (rule && index < fixedCount && FORGE_FIXED_STATS[index] === affix.stat) {
      minimum = forgeAffixAt(rule, { stat: affix.stat, tierRoll: 0, valueRoll: 0 }, true).value;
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

/** 由實例識別碼推出固定的亂數種子，讓修補結果每次讀檔都一樣。 */
function seedOf(text: string): number {
  let seed = 2166136261;
  for (const letter of text) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619);
  return seed >>> 0;
}

/**
 * 舊版掉落可能讓隨機詞綴與底材固定屬性、或其他詞綴重複。
 * 只處理新制掉落（有基底進度、非鑄造）；重複的那一條換成沒用過的屬性，保留階級並以實例識別碼固定重擲數值。
 */
export function repairDuplicateAffixes<G extends SavedGear & { readonly uid?: string; readonly baseProgress?: unknown; readonly qualityUpgrade?: unknown }>(
  gear: G,
): G {
  if (!gear.baseProgress || gear.forge !== undefined || gear.qualityUpgrade || !gear.affixes?.length) return gear;
  const isBase = (stat: unknown): stat is string => typeof stat === 'string' && (BASE_AFFIX_STATS as readonly string[]).includes(stat);
  const taken = new Set(innateEffectKeys(gear.itemId, gear.affixPoolRules));
  const duplicates: number[] = [];
  gear.affixes.forEach((raw, index) => {
    const affix = raw as Partial<GearAffix> | null;
    if (!affix || typeof affix.stat !== 'string') return;
    const key = affixEffectKey(affix.stat);
    if (taken.has(key)) {
      if (isBase(affix.stat) && Number.isInteger(affix.tier) && (affix.tier as number) <= 5) duplicates.push(index);
    } else taken.add(key);
  });
  if (!duplicates.length) return gear;
  const rng = createMulberry32(seedOf(gear.uid ?? String(gear.itemId)));
  const affixes = gear.affixes.slice();
  for (const index of duplicates) {
    const old = affixes[index] as GearAffix;
    const options = BASE_AFFIX_STATS.filter(stat => !taken.has(affixEffectKey(stat)));
    const stat = options[Math.floor(rng() * options.length)];
    if (!stat) continue;
    const value = rollAffixTierValue(stat, old.tier as 1 | 2 | 3 | 4 | 5, rng);
    if (value === undefined) continue;
    taken.add(affixEffectKey(stat));
    affixes[index] = { ...old, stat, value };
  }
  return { ...gear, affixes };
}
