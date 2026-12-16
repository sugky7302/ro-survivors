import { AFFIX_SLOT_DATA } from '../items/affix-slots.catalog';
import { EQUIPMENT_CATALOG } from './equipment.catalog';
import { getBasicAttackAffixValue, getAffixStatEffects, getGearBaseBonuses, getRareImplicitEffects, getSlotDropAffixValue, isPierceEligibleWeapon } from './equipment.rules';
import { affixTierRange, rollAffixTier, rollAffixTierValue } from '../items/affix-tiers.rules';
import { GearSlotKind, isHeadGearSlot, PrimaryAffixStat, RarityIndex, SKILL_LEVEL_AFFIX, WeaponType } from '../items/item-identifiers';
import { AFFIX_SLOTS_BY_RARITY, BASIC_ATTACK_SKILL_ID } from '../items/rarity.catalog';
import { MAGIC_WEAPON_TYPES } from './refine.catalog';
import { gearSkillLevelTargets, type SkillLevelTarget } from './skill-level-affix.rules';
import { gearSkillDamageCandidates, rollSkillDamageAffixValue } from './skill-damage-affix.rules';
import type { AffixStatKey, EquipmentDefinition, GearAffix, ItemTier } from './equipment.types';

/** 遠程武器沿底材類型偏重 DEX 與 AGI。 */
const DEX_WEAPON_TYPES: ReadonlySet<WeaponType> = new Set([
  WeaponType.Bow, WeaponType.Pistol, WeaponType.Rifle, WeaponType.Shotgun,
  WeaponType.Shuriken, WeaponType.Instrument, WeaponType.Whip,
]);

/** 權重為同一欄剩餘候選的相對出現率。 */
interface WeightedAffix {
  readonly stat: AffixStatKey;
  readonly weight: number;
  readonly skill?: SkillLevelTarget;
}

/** 取得底材所屬的主屬性偏重。 */
function preferredPrimary(item: EquipmentDefinition): readonly PrimaryAffixStat[] {
  if (item.slot !== GearSlotKind.Weapon) return AFFIX_SLOT_DATA.slots[item.slot].preferred;
  if (item.wtype !== undefined && MAGIC_WEAPON_TYPES.has(item.wtype)) return ['int', 'dex'];
  if (item.wtype !== undefined && DEX_WEAPON_TYPES.has(item.wtype)) return ['dex', 'agi'];
  return ['str', 'agi'];
}

/** 用戰鬥屬性識別同一效果，避免隨機詞綴與固定效果重疊。 */
function effectKey(entry: WeightedAffix): string {
  return getAffixStatEffects([{ stat: entry.stat, value: 0 }])[0]?.stat ?? entry.stat;
}

/** 依整數權重抽取一項，消耗一次戰鬥 RNG。 */
function weightedPick(pool: readonly WeightedAffix[], rng: () => number, itemId: number, position: number): WeightedAffix {
  if (pool.length === 0) throw new Error(`裝備 ${itemId} 第 ${position} 欄的部位詞綴池為空。`);
  const total = pool.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = rng() * total;
  for (const entry of pool) {
    roll -= entry.weight;
    if (roll < 0) return entry;
  }
  return pool[pool.length - 1]!;
}

/** 以總權重 2 加入指定技能詞條族，族內目標平分權重。 */
function withSkillLevelFamily(pool: readonly WeightedAffix[], targets: readonly SkillLevelTarget[]): readonly WeightedAffix[] {
  if (targets.length === 0) return pool;
  return [
    ...pool.map((entry) => ({ ...entry, weight: entry.weight * targets.length })),
    ...targets.map<WeightedAffix>((skill) => ({ stat: SKILL_LEVEL_AFFIX, skill, weight: 2 })),
  ];
}

/** 一個詞綴欄位的選取結果；數值由呼叫端依舊制或詞綴階級規則填入。 */
export interface SlotAffixPick {
  readonly stat: AffixStatKey;
  readonly skill?: string;
}

/**
 * 依部位、品質與欄序選出詞綴欄位（不決定數值）。
 * 舊制數值與新制 T1～T7 共用這段選欄邏輯，確保兩種規則的選欄亂數序列一致。
 */
export function pickSlotAffixes(
  itemId: number,
  quality: RarityIndex,
  tier: ItemTier,
  rng: () => number,
  skillLevelAffixRules?: 1,
  version: 1 | 2 = 1,
): SlotAffixPick[] {
  const item = EQUIPMENT_CATALOG[itemId];
  if (!item) throw new Error(`找不到部位詞綴的裝備底材 ${itemId}。`);
  const slots = AFFIX_SLOTS_BY_RARITY[quality] ?? [];
  if (slots.length === 0) return [];
  const slot = AFFIX_SLOT_DATA.slots[item.slot];
  const used = new Set([
    ...getGearBaseBonuses(itemId, version).flatMap(({ effects }) => effects),
    ...getRareImplicitEffects(itemId, tier, version),
  ].map(({ stat }) => stat));
  const preferred = preferredPrimary(item);
  const primary = Object.values(PrimaryAffixStat).map((stat) => ({ stat, weight: preferred.includes(stat) ? 2 : 1 }));
  const canPierce = isPierceEligibleWeapon(item);
  const allowFlee = version === 1 || !isHeadGearSlot(item.slot);
  /** 排除已套用的效果，並依武器種類、部位與版本限制候選詞綴。 */
  const eligible = (pool: readonly WeightedAffix[]) => pool.filter((entry) =>
    !used.has(effectKey(entry)) && (entry.stat !== 'pierce' || canPierce) && (entry.stat !== 'flee' || allowFlee));
  const picks: SlotAffixPick[] = [];
  const skillTargets = skillLevelAffixRules === 1 ? gearSkillLevelTargets(itemId, quality) : [];

  for (const position of slots) {
    let pool: readonly WeightedAffix[] = eligible(position === 3 ? slot.third : position === 4 ? slot.fourth : primary);
    // 若只剩一個第四欄效果，第三欄先保留它給第四欄使用。
    if (position === 3 && slots.includes(4)) {
      const fourth = eligible(slot.fourth);
      if (fourth.length === 1) pool = pool.filter((entry) => effectKey(entry) !== effectKey(fourth[0]!));
    }
    if (position === 4) pool = withSkillLevelFamily(pool, skillTargets);
    // 新版頭部的功能池可能已用完。以同部位主屬性補足欄數。
    if (version === 2 && !pool.length) pool = eligible(primary);
    const entry = weightedPick(pool, rng, itemId, position);
    if (entry.stat === SKILL_LEVEL_AFFIX && entry.skill) {
      picks.push({ stat: entry.stat, skill: entry.skill });
      continue;
    }
    used.add(effectKey(entry));
    picks.push({ stat: entry.stat });
  }
  if (version === 2 && quality >= RarityIndex.Legendary) {
    if (item.slot === GearSlotKind.Weapon || item.slot === GearSlotKind.Acc) {
      picks.push({ stat: BASIC_ATTACK_SKILL_ID });
    } else {
      const combined = new Map<AffixStatKey, WeightedAffix>();
      for (const entry of eligible([...slot.third, ...slot.fourth])) {
        if (entry.weight > (combined.get(entry.stat)?.weight ?? 0)) combined.set(entry.stat, entry);
      }
      const pool = combined.size ? [...combined.values()] : eligible(primary);
      const entry = weightedPick(pool, rng, itemId, 5);
      picks.push({ stat: entry.stat });
    }
    // 傳說以上另抽一項指定技能或普攻的傷害加成，普攻與每招技能機率相同。
    if (skillLevelAffixRules === 1) {
      const hasBasic = picks.some((pick) => pick.stat === BASIC_ATTACK_SKILL_ID);
      const candidates = gearSkillDamageCandidates(itemId, tier, hasBasic);
      if (candidates.length > 0) {
        const target = candidates[Math.floor(rng() * candidates.length)]!;
        picks.push(target === BASIC_ATTACK_SKILL_ID ? { stat: BASIC_ATTACK_SKILL_ID } : { stat: 'skill', skill: target });
      }
    }
  }
  return picks;
}

/**
 * 產生同品質的一般掉落詞綴（舊制數值）。
 * 選欄與舊版完全相同，數值以部位詞綴的固定值乘裝備階級。
 */
export function rollSlotDropAffixes(
  itemId: number,
  quality: RarityIndex,
  tier: ItemTier,
  rng: () => number,
  skillLevelAffixRules?: 1,
  version: 1 | 2 = 1,
): GearAffix[] {
  return pickSlotAffixes(itemId, quality, tier, rng, skillLevelAffixRules, version).map((pick) => {
    if (pick.stat === SKILL_LEVEL_AFFIX && pick.skill) {
      return { stat: pick.stat, value: 1, skill: pick.skill };
    }
    if (pick.stat === 'skill' && pick.skill) {
      return { stat: pick.stat, value: rollSkillDamageAffixValue(rng), skill: pick.skill };
    }
    // 傳說的普攻額外詞綴沿用原作數值，不屬於部位詞綴表。
    if (pick.stat === BASIC_ATTACK_SKILL_ID) {
      return { stat: pick.stat, value: getBasicAttackAffixValue(tier) };
    }
    const value = getSlotDropAffixValue(pick.stat, tier);
    if (value === undefined) throw new Error(`未定義部位詞綴數值 ${pick.stat}。`);
    return { stat: pick.stat, value };
  });
}

/**
 * 產生同品質的一般掉落詞綴（新制 T1～T7 數值）。
 * 選欄序列與舊制一致；每個詞綴另外擲一次階級（下限由品質決定、上限由裝備等級決定）與一次數值。
 * 指定的技能有效等級詞綴不受階級影響，維持固定 +1。
 */
export function rollTieredSlotAffixes(
  itemId: number,
  quality: RarityIndex,
  tier: ItemTier,
  rng: () => number,
  skillLevelAffixRules?: 1,
  version: 1 | 2 = 1,
): GearAffix[] {
  const range = affixTierRange(quality, tier);
  const picks = pickSlotAffixes(itemId, quality, tier, rng, skillLevelAffixRules, version);
  return picks.map((pick) => {
    if (pick.stat === SKILL_LEVEL_AFFIX && pick.skill) {
      return { stat: pick.stat, value: 1, skill: pick.skill };
    }
    if (pick.stat === 'skill' && pick.skill) {
      return { stat: pick.stat, value: rollSkillDamageAffixValue(rng), skill: pick.skill };
    }
    // 普攻額外詞綴沿用原作數值，不參與 T1～T7 擲骰（不多耗亂數）。
    if (pick.stat === BASIC_ATTACK_SKILL_ID) {
      return { stat: pick.stat, value: getBasicAttackAffixValue(tier) };
    }
    const affixTier = rollAffixTier(range.floor, range.cap, rng);
    const value = rollAffixTierValue(pick.stat, affixTier, rng) ?? getSlotDropAffixValue(pick.stat, tier);
    if (value === undefined) throw new Error(`未定義部位詞綴數值 ${pick.stat}。`);
    return { stat: pick.stat, value, tier: affixTier };
  });
}
