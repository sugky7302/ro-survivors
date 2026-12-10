import { AFFIX_SLOT_DATA } from './affix-slots.data';
import { EQUIPMENT_CATALOG } from './equipment';
import { getBasicAttackAffixValue, getAffixStatEffects, getGearBaseBonuses, getRareImplicitEffects, getSlotDropAffixValue } from './equipment.rules';
import { GearSlotKind, isHeadGearSlot, PrimaryAffixStat, RarityIndex, SKILL_LEVEL_AFFIX } from './item-identifiers';
import { AFFIX_SLOTS_BY_RARITY, BASIC_ATTACK_SKILL_ID, PIERCE_ELIGIBLE_WEAPON_TYPES } from './rarity';
import { MAGIC_WEAPON_TYPES } from './refine';
import { gearSkillLevelTargets, type SkillLevelTarget } from './skill-level-affix.rules';
import type { AffixStatKey, EquipmentDefinition, GearAffix, ItemTier } from './types';

/** 遠程武器沿底材類型偏重 DEX 與 AGI。 */
const DEX_WEAPON_TYPES = new Set(['활', '권총', '라이플', '샷건', '수리검', '악기', '채찍']);

/** 權重為同一欄剩餘候選的相對出現率。 */
interface WeightedAffix {
  readonly stat: AffixStatKey;
  readonly weight: number;
  readonly skill?: SkillLevelTarget;
}

/** 取得底材所屬的主屬性偏重。 */
function preferredPrimary(item: EquipmentDefinition): readonly PrimaryAffixStat[] {
  if (item.slot !== GearSlotKind.Weapon) return AFFIX_SLOT_DATA.slots[item.slot].preferred;
  if (MAGIC_WEAPON_TYPES.has(item.wtype ?? '')) return ['int', 'dex'];
  if (DEX_WEAPON_TYPES.has(item.wtype ?? '')) return ['dex', 'agi'];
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

/** 產生同品質的一般掉落詞綴。保留有效欄數與擲骰順序。 */
export function rollSlotDropAffixes(
  itemId: number,
  quality: RarityIndex,
  tier: ItemTier,
  rng: () => number,
  skillLevelAffixRules?: 1,
  version: 1 | 2 = 1,
): GearAffix[] {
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
  const canPierce = item.slot === GearSlotKind.Weapon && PIERCE_ELIGIBLE_WEAPON_TYPES.has(item.wtype ?? '');
  const allowFlee = version === 1 || !isHeadGearSlot(item.slot);
  const eligible = (pool: readonly WeightedAffix[]) => pool.filter((entry) =>
    !used.has(effectKey(entry)) && (entry.stat !== 'pierce' || canPierce) && (entry.stat !== 'flee' || allowFlee));
  const affixes: GearAffix[] = [];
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
      affixes.push({ stat: entry.stat, value: 1, skill: entry.skill });
      continue;
    }
    const value = getSlotDropAffixValue(entry.stat, tier);
    if (value === undefined) throw new Error(`未定義部位詞綴數值 ${entry.stat}。`);
    used.add(effectKey(entry));
    affixes.push({ stat: entry.stat, value });
  }
  if (version === 2 && quality >= RarityIndex.Legendary) {
    if (item.slot === GearSlotKind.Weapon || item.slot === GearSlotKind.Acc) {
      affixes.push({ stat: BASIC_ATTACK_SKILL_ID, value: getBasicAttackAffixValue(tier) });
    } else {
      const combined = new Map<AffixStatKey, WeightedAffix>();
      for (const entry of eligible([...slot.third, ...slot.fourth])) {
        if (entry.weight > (combined.get(entry.stat)?.weight ?? 0)) combined.set(entry.stat, entry);
      }
      const pool = combined.size ? [...combined.values()] : eligible(primary);
      const entry = weightedPick(pool, rng, itemId, 5);
      const value = getSlotDropAffixValue(entry.stat, tier);
      if (value === undefined) throw new Error(`未定義部位詞綴數值 ${entry.stat}。`);
      affixes.push({ stat: entry.stat, value });
    }
  }
  return affixes;
}
