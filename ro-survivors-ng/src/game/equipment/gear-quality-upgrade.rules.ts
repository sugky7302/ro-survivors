import { AFFIX_TIER_DATA } from '../items/affix-tiers.catalog';
import {
  affixTierBands, affixTierRange, rollAffixTier, rollAffixTierValue, type AffixTier,
} from '../items/affix-tiers.rules';
import { getAffixStatEffects, getEffectiveItemTier, getEquipmentById, getGearBaseBonuses, getRareImplicitEffects } from './equipment.rules';
import { GearEffectKind, listGearEffects, resolveGearEffects } from './gear-effects.catalog';
import { rollGearEffects } from './gear-effect-roll.rules';
import { FORGE_QUALITIES } from './forge.catalog';
import { ForgeQuality } from './forge.constants';
import { forgeQualityForState, readForgeState } from './forge.rules';
import { getGearAffixRefineMultiplier } from './refine.rules';
import { GearSlotKind, PrimaryAffixStat, SKILL_LEVEL_AFFIX, isHeadGearSlot } from '../items/item-identifiers';
import type { AffixStatKey, GearAffix, GearInstance } from './equipment.types';
import { AFFIX_SLOT_DATA } from '../items/affix-slots.catalog';
import { PIERCE_ELIGIBLE_WEAPON_TYPES } from '../items/rarity.catalog';

/** 每個群組需選一個候選。候選固定到同件裝備的下一個品質。 */
export interface GearUpgradeChoices<T> {
  readonly id: string;
  readonly options: readonly T[];
}

/** 重擲值與預覽共用的同一份範圍。 */
export interface GearAffixUpgradeRow {
  readonly before: GearAffix;
  readonly low: GearAffix;
  readonly high: GearAffix;
  /** 已達上限可同階重擲。超出上限的既有詞綴直接保留。 */
  readonly limit?: 'at-cap' | 'above-cap';
}

/** 同一品質的正式升階材料、數值及選詞都由此資料產生。 */
export interface GearUpgradeDraft<G> {
  readonly gear: G;
  readonly quality: ForgeQuality;
  readonly dust: number;
  readonly kafra: number;
  readonly rows: readonly GearAffixUpgradeRow[];
  readonly affixes: readonly GearUpgradeChoices<GearAffix>[];
  readonly effects: readonly GearUpgradeChoices<string>[];
  readonly fixed: readonly GearAffix[];
  /** 此次新增的固定詞綴，不包含由既有欄位移入固定欄的詞綴。 */
  readonly addedFixed: readonly GearAffix[];
  /** 新品質的詞綴階級下限是否被裝備等級壓低。 */
  readonly levelLimited: boolean;
  readonly inherited: readonly GearAffix[];
  readonly random: readonly GearAffix[];
  readonly replacedInnate: readonly string[];
}

/** 每個品質的固定詞綴與隨機詞綴數量。 */
const STRUCTURE: Readonly<Record<ForgeQuality, readonly [fixed: number, random: number]>> = {
  [-1]: [1, 0], 0: [1, 1], 1: [1, 2], 2: [2, 2], 3: [2, 3], 4: [3, 3], 5: [3, 2],
};

const innateBands = new Map(Object.keys(AFFIX_TIER_DATA.bands).flatMap((key) => {
  const stat = key as AffixStatKey;
  const effect = getAffixStatEffects([{ stat, value: 1 }])[0];
  return effect ? [[effect.stat, { stat, unit: effect.value }] as const] : [];
}));

/** 將有階級表的舊固有效果轉成固定詞綴，避免重擲後同一效果再套用。 */
function promoteInnate(itemId: number, itemTier: number, rules?: 1 | 2): {
  readonly affixes: GearAffix[];
  readonly replaced: string[];
} {
  const effects = [
    ...getGearBaseBonuses(itemId, rules).flatMap(({ effects }) => effects),
    ...getRareImplicitEffects(itemId, itemTier, rules),
  ];
  const affixes: GearAffix[] = [];
  const replaced = new Set<string>();
  for (const { stat, value } of effects) {
    const band = innateBands.get(stat);
    if (!band || band.unit <= 0) continue;
    affixes.push({ stat: band.stat, value: value / band.unit });
    replaced.add(stat);
  }
  return { affixes, replaced: [...replaced] };
}

/** 裝備升階可在關閉或重開鐵匠後重現相同的選項和擲值。 */
function upgradeRng(uid: string, quality: number): () => number {
  let seed = 2166136261 ^ quality;
  for (const letter of uid) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619);
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

/** 舊詞綴沒有保存階級時，以其有效值落入或已超過的區間推算。 */
function storedTier(affix: GearAffix, bands: readonly (readonly [number, number])[]): AffixTier {
  const tier = affix.tier;
  if (tier && Number.isInteger(tier) && tier >= 1 && tier <= bands.length) return tier as AffixTier;
  return Math.max(1, bands.filter(([low]) => affix.value >= low).length) as AffixTier;
}

/** 取得升階預覽與實際值。已超上限的舊詞綴原樣保留。 */
function upgradeAffix(affix: GearAffix, cap: AffixTier, rng: () => number): {
  readonly row: GearAffixUpgradeRow;
  readonly result: GearAffix;
} {
  const bands = affixTierBands(affix.stat);
  if (!bands) return { row: { before: affix, low: affix, high: affix }, result: affix };
  const current = storedTier(affix, bands);
  if (current > cap) return {
    row: { before: affix, low: affix, high: affix, limit: 'above-cap' },
    result: { ...affix, tier: current },
  };
  const tier = Math.min(cap, current + 1) as AffixTier;
  const [min, max] = bands[tier - 1]!;
  const value = rollAffixTierValue(affix.stat, tier, rng) ?? affix.value;
  return {
    row: {
      before: affix,
      low: { ...affix, value: Math.max(affix.value, min) },
      high: { ...affix, value: Math.max(affix.value, max) },
      ...(current === cap && { limit: 'at-cap' }),
    },
    result: { ...affix, tier, value: Math.max(affix.value, value) },
  };
}

/** 新增詞綴依品質下限及裝備等級上限重擲。 */
function newAffix(stat: AffixStatKey, floor: AffixTier, cap: AffixTier, rng: () => number): GearAffix {
  const tier = rollAffixTier(floor, cap, rng);
  return { stat, tier, value: rollAffixTierValue(stat, tier, rng)! };
}

/** 依裝備效果種類建立不同的三選一群組，保留已有的效果。 */
function effectGroups(quality: ForgeQuality, existing: readonly string[], rng: () => number): GearUpgradeChoices<string>[] {
  const current = resolveGearEffects(existing);
  const excluded = [...existing];
  const groups: GearUpgradeChoices<string>[] = [];
  for (const kind of [GearEffectKind.Minor, GearEffectKind.Gameplay]) {
    const minQuality = kind === GearEffectKind.Minor ? ForgeQuality.Legendary : ForgeQuality.Artifact;
    if (quality < minQuality || current.some((effect) => effect.kind === kind)) continue;
    const pool = new Set(listGearEffects(kind).map(({ id }) => id));
    const options: string[] = [];
    for (let index = 0; index < 3; index++) {
      const id = rollGearEffects(minQuality, rng, excluded).find((effect) => pool.has(effect));
      if (!id) break;
      options.push(id);
      excluded.push(id);
    }
    if (options.length) groups.push({ id: kind, options });
  }
  return groups;
}

/** 建立可重現的升階計畫。舊詞綴與鑲嵌資料只會在確認後更新。 */
export function quoteGearUpgrade<G extends Omit<GearInstance, 'affixes' | 'jewels'> & {
  readonly affixes?: readonly unknown[];
}>(gear: G): GearUpgradeDraft<G> | undefined {
  const originalQuality = gear.quality ?? ForgeQuality.Common;
  const definition = getEquipmentById(gear.itemId);
  const forge = readForgeState(gear);
  if (!definition || definition.starter || !Number.isInteger(originalQuality) || !STRUCTURE[originalQuality as ForgeQuality] ||
      originalQuality >= ForgeQuality.Artifact || (gear.forge !== undefined && !forge) ||
      forge?.pending || forge?.reroll || gear.qualityUpgrade?.craft?.pending) return undefined;
  const quality = (originalQuality + 1) as ForgeQuality;
  const [fixedLimit, randomLimit] = STRUCTURE[quality];
  const itemTier = getEffectiveItemTier(gear);
  const { floor, cap, clamped } = affixTierRange(quality, itemTier);
  const rng = upgradeRng(gear.uid, quality);
  const innate = !forge && !gear.qualityUpgrade ? promoteInnate(gear.itemId, itemTier, gear.affixPoolRules) : undefined;
  const original = [...(innate?.affixes ?? []), ...(gear.affixes ?? []) as readonly GearAffix[]];
  if (original.some((affix) => !affix || typeof affix.stat !== 'string' || !Number.isFinite(affix.value))) return undefined;
  const multiplier = getGearAffixRefineMultiplier(gear);
  const currentFixed = gear.qualityUpgrade?.fixedCount
    ?? (forge ? FORGE_QUALITIES[forgeQualityForState(forge, gear.refine ?? 0)].fixed : innate?.affixes.length ?? 0);
  const replacements = original.map((affix) => {
    // 技能等級以固定 +1 判定。舊主要素質在戰鬥中先整數化。
    const scale = affix.stat === SKILL_LEVEL_AFFIX ? 1 : multiplier;
    const effective = affix.value * scale;
    const value = !forge && !gear.qualityUpgrade && Object.values(PrimaryAffixStat).some((stat) => stat === affix.stat)
      ? Math.round(effective) : effective;
    return upgradeAffix({ ...affix, value: Math.max(affix.value, value) }, cap, rng);
  });
  const updated = replacements.map(({ result }) => result);
  const fixed = updated.slice(0, Math.min(currentFixed, fixedLimit));
  const random = updated.slice(currentFixed, currentFixed + randomLimit);
  const inherited = [...updated.slice(fixed.length, currentFixed), ...updated.slice(currentFixed + randomLimit)];
  const used = new Set<string>([
    ...original.map(({ stat }) => stat),
    ...getGearBaseBonuses(gear.itemId, gear.affixPoolRules).flatMap(({ effects }) => effects.map(({ stat }) => stat)),
    ...getRareImplicitEffects(gear.itemId, itemTier, gear.affixPoolRules).map(({ stat }) => stat),
  ]);
  const primary = Object.values(PrimaryAffixStat);
  const slot = AFFIX_SLOT_DATA.slots[definition.slot];
  const extras = [...slot.third, ...slot.fourth].map(({ stat }) => stat as AffixStatKey);
  const canPierce = definition.slot === GearSlotKind.Weapon && PIERCE_ELIGIBLE_WEAPON_TYPES.has(definition.wtype ?? '');
  const pool = [...new Set([...primary, ...extras])].filter((stat) =>
    !used.has(stat) && affixTierBands(stat) && (stat !== 'flee' || !isHeadGearSlot(definition.slot)) &&
    (stat !== 'pierce' || canPierce));
  const addedFixed: GearAffix[] = [];
  while (fixed.length < fixedLimit) {
    const stat = pool.shift();
    if (stat) {
      const affix = newAffix(stat, floor, cap, rng);
      fixed.push(affix);
      addedFixed.push(affix);
    } else {
      const existing = inherited.shift() ?? random.pop();
      if (!existing) break;
      fixed.push(existing);
    }
  }
  const affixes: GearUpgradeChoices<GearAffix>[] = [];
  for (let index = random.length; index < randomLimit && pool.length; index++) {
    const needed = randomLimit - index;
    const options: GearAffix[] = [];
    const count = Math.min(3, Math.ceil(pool.length / needed));
    for (let i = 0; i < count; i++) {
      const [stat] = pool.splice(Math.floor(rng() * pool.length), 1);
      if (stat) options.push(newAffix(stat, floor, cap, rng));
    }
    affixes.push({ id: 'affix-' + index, options });
  }
  const dust = quality + 1;
  return {
    gear, quality, dust, kafra: dust * 40, fixed, addedFixed, levelLimited: clamped, inherited, random, affixes,
    rows: replacements.map(({ row }) => row),
    effects: effectGroups(quality, gear.gearEffects ?? [], rng),
    replacedInnate: gear.qualityUpgrade?.replacedInnate ?? innate?.replaced ?? [],
  };
}

/** 套用正式升階。群組有任何缺選或不合法時回傳 undefined，供交易避免扣費。 */
export function materializeGearUpgrade<G extends Omit<GearInstance, 'affixes' | 'jewels'> & {
  readonly affixes?: readonly unknown[];
}>(draft: GearUpgradeDraft<G>, choices: Readonly<Record<string, number>>): G | undefined {
  const addedAffixes = draft.affixes.map(({ id, options }) => options[choices[id] ?? -1]);
  const addedEffects = draft.effects.map(({ id, options }) => options[choices[id] ?? -1]);
  if (addedAffixes.some((value) => !value) || addedEffects.some((value) => !value)) return undefined;
  const original = draft.gear;
  const forge = readForgeState(original);
  const ordinaryRandom = [...draft.random, ...addedAffixes as GearAffix[]];
  return {
    ...original,
    quality: draft.quality,
    qualityUpgrade: {
      version: 1,
      fixedCount: draft.fixed.length,
      randomCount: ordinaryRandom.length,
      socketQuality: original.qualityUpgrade?.socketQuality ?? original.quality ?? ForgeQuality.Common,
      ...(draft.replacedInnate.length > 0 && { replacedInnate: draft.replacedInnate }),
      ...(original.qualityUpgrade?.craft && {
        craft: { ...original.qualityUpgrade.craft, locks: original.qualityUpgrade.craft.locks
          .filter((index) => index < ordinaryRandom.length) },
      }),
    },
    ...(forge && {
      forge: { ...forge, tieredAffixes: true, refineQuality: draft.quality, rolls: [], locks: undefined },
    }),
    affixes: [...draft.fixed, ...ordinaryRandom, ...draft.inherited],
    ...(addedEffects.length && { gearEffects: [...(original.gearEffects ?? []), ...addedEffects] }),
  };
}
