import { isSkillLevelTarget } from './skill-level-affix.rules';
import { AFFIX_SLOT_DATA } from '../items/affix-slots.catalog';
import { SLOT_AFFIX_EFFECTS } from '../items/affix-slot-effects.rules';
import { JobId } from '../jobs/job.constants';
import { WeaponType, isHeadGearSlot, LegacyAffixStat as LegacyStat, SlotAffixStat, SKILL_LEVEL_AFFIX } from '../items/item-identifiers';
import { EQUIPMENT_CATALOG, RARE_IMPLICIT_DEFINITIONS, RARE_IMPLICIT_MAP } from './equipment.catalog';
import {
  AFFIX_SLOTS_BY_RARITY,
  ARMOR_CARD_SLOTS_BY_RARITY,
  BASIC_AFFIX_BASE_VALUE,
  BASIC_ATTACK_SKILL_ID,
  EQUIPMENT_SLOTS,
  ITEM_TIERS,
  LEGACY_AFFIX_STAT_MAP,
  OFFENSIVE_AFFIX_POOL,
  PIERCE_ELIGIBLE_WEAPON_TYPES,
  PRIMARY_AFFIXES,
  PRIMARY_AFFIX_BASE_VALUE,
  RARITIES,
  RELIC_ITEM_IDS,
  SECONDARY_AFFIXES,
  TWO_HANDED_WEAPON_TYPES,
  WEAPON_CARD_SLOTS_BY_RARITY,
} from '../items/rarity.catalog';
import {
  type EquipmentDefinition,
  type EquipmentSlotDefinition,
  type EquipmentSlotId,
  type GearAffix,
  type GearInstance,
  GearSlotKind,
  type ItemBonusDefinition,
  type ItemStatEffect,
  type ItemTier,
  type ItemTierDefinition,
  type LegacyAffixStat,
  type PrimaryAffixStat,
  type RarityIndex,
  SecondaryAffixStat,
  type SkillDamageAffix,
} from './equipment.types';

/** 依裝備 ID 查詢靜態定義 */
export function getEquipmentById(itemId: number): EquipmentDefinition | undefined {
  return EQUIPMENT_CATALOG[itemId];
}

/** 依角色裝備欄位 ID 查詢欄位定義 */
export function getEquipmentSlotById(slotId: EquipmentSlotId): EquipmentSlotDefinition | undefined {
  return EQUIPMENT_SLOTS.find((slot) => slot.id === slotId);
}

/** 刺客可將短劍及單手劍放入副手。職業穿戴限制仍由裝備規則另行檢查。 */
export function canDualWield(job: JobId | undefined, def: EquipmentDefinition): boolean {
  return job === JobId.Assassin && def.slot === GearSlotKind.Weapon &&
    (def.wtype === WeaponType.Dagger || def.wtype === WeaponType.Sword);
}

/** 未提供職業時只比對原生部位。指定職業時也接受符合雙持條件的副手。 */
export function canEquipInSlot(def: EquipmentDefinition | undefined, slotId: EquipmentSlotId, job?: JobId): boolean {
  if (!def) return false;
  if (slotId === 'shield' && canDualWield(job, def)) return true;
  const slotDef = getEquipmentSlotById(slotId);
  return slotDef !== undefined && def.slot === slotDef.gear;
}

/** 判定是否為雙手武器（對應 bundle AP） */
export function isTwoHandedWeapon(def: EquipmentDefinition | undefined): boolean {
  return def?.slot === GearSlotKind.Weapon && def.wtype !== undefined && TWO_HANDED_WEAPON_TYPES.has(def.wtype);
}

/** 掉落和升級共用穿透資格。未指定武器類型的底材不可抽取穿透詞綴。 */
export function isPierceEligibleWeapon(def: EquipmentDefinition): boolean {
  return def.slot === GearSlotKind.Weapon && def.wtype !== undefined && PIERCE_ELIGIBLE_WEAPON_TYPES.has(def.wtype);
}

/** 判定是否為 6 件聖物（Relic）之一（對應 bundle Du / dm.has） */
export function isRelicItem(itemId: number): boolean {
  return RELIC_ITEM_IDS.has(itemId);
}

/** 取得階級倍率定義（Tier 1..4，對應 bundle m1 / wL） */
export function getTierDefinition(tier: number = 1): ItemTierDefinition {
  return ITEM_TIERS.find((entry) => entry.tier === tier) ?? ITEM_TIERS[0];
}

/** 驗證並正規化階級值（對應 bundle AX） */
export function normalizeItemTier(tier: unknown): ItemTier | undefined {
  if (typeof tier === 'number' && ITEM_TIERS.some((entry) => entry.tier === tier)) {
    return tier as ItemTier;
  }
  return undefined;
}

/**
 * 計算裝備卡片插槽上限（對應 bundle WX）。
 * 新手裝備沿用靜態 cardSlots；其餘依武器／防具與品質查 NO / GO 表。
 */
export function getCardSlotCount(
  itemId: number,
  quality: number = 0,
  instance?: Pick<GearInstance, 'cards' | 'forge' | 'qualityUpgrade' | 'baseProgress'>,
): number {
  if (instance?.baseProgress || instance?.forge !== undefined) return instance.cards.length;
  const def = EQUIPMENT_CATALOG[itemId];
  if (!def) return 0;
  if (def.starter) return def.cardSlots;
  const table = def.slot === GearSlotKind.Weapon ? WEAPON_CARD_SLOTS_BY_RARITY : ARMOR_CARD_SLOTS_BY_RARITY;
  return table[instance?.qualityUpgrade?.socketQuality ?? quality] ?? 0;
}

/**
 * 取得裝備實例的有效階級（對應 bundle En 的純函式版本）。
 * 若實例未記錄 tier，可用外部傳入的 fallbackTier（預設 1）。
 */
export function getEffectiveItemTier(instance: Pick<GearInstance, 'tier'>, fallbackTier: ItemTier = 1): ItemTier {
  return normalizeItemTier(instance.tier) ?? fallbackTier;
}

/** 取得稀有裝備隨階級成長的隱性數值加成清單（對應 bundle YX / ng） */
export function getRareImplicitEffects(itemId: number, tier: number = 1, affixPoolRules?: 1 | 2): ItemStatEffect[] {
  const keys = RARE_IMPLICIT_MAP[itemId];
  if (!keys || keys.length === 0) return [];
  const mult = getTierDefinition(tier).mult;
  const effects: ItemStatEffect[] = [];
  for (const key of keys) {
    const def = RARE_IMPLICIT_DEFINITIONS[key];
    if (def) {
      const effect = { stat: def.stat, value: def.baseValue * mult };
      effects.push(affixPoolRules ? replaceInnateEffect(itemId, effect, affixPoolRules) : effect);
    }
  }
  return effects;
}

/** 查詢新底材的合法固定效果。若無替換，保留原效果參照。 */
function replaceInnateEffect(itemId: number, effect: ItemStatEffect, version: 1 | 2): ItemStatEffect {
  const definition = EQUIPMENT_CATALOG[itemId];
  if (!definition) return effect;
  const overrides = AFFIX_SLOT_DATA.replacementOverrides[itemId];
  const replacements = AFFIX_SLOT_DATA.replacements[definition.slot];
  const stat = effect.stat as keyof NonNullable<typeof replacements>;
  const replacement = overrides?.[stat] ?? replacements?.[stat];
  const next = replacement
    ? { stat: replacement.stat, value: Number((effect.value * replacement.scale).toFixed(4)) }
    : effect;
  if (version === 2 && isHeadGearSlot(definition.slot) && next.stat === 'flee') {
    // 頭部既有的直接迴避改為同部位的範圍，沿用原值的百分比單位。
    return { stat: 'area', value: next.value };
  }
  return next;
}

/** 取得底材固定詞綴。替換後以數值與語系鍵組成描述。 */
export function getGearBaseBonuses(
  itemId: number,
  affixPoolRules?: 1 | 2,
): readonly (Omit<ItemBonusDefinition, 'text'> & { readonly text?: string })[] {
  const bonuses = EQUIPMENT_CATALOG[itemId]?.bonuses ?? [];
  if (!affixPoolRules) return bonuses;
  return bonuses.map((bonus) => {
    const effects = bonus.effects.map((effect) => replaceInnateEffect(itemId, effect, affixPoolRules));
    return effects.some((effect, index) => effect !== bonus.effects[index]) ? { effects } : bonus;
  });
}

/** 取得某品質擁有的基礎隨機詞綴數量（不含傳說額外技能詞綴，對應 bundle OJ） */
export function getBaseAffixSlotCount(quality: number = 0): number {
  const idx = Math.max(0, Math.min(AFFIX_SLOTS_BY_RARITY.length - 1, Math.trunc(quality)));
  return AFFIX_SLOTS_BY_RARITY[idx]?.length ?? 0;
}

/** 取得指定裝備在進攻副詞綴池中可抽取的鍵值（對應 bundle w8） */
export function getOffensiveAffixPool(itemId: number): readonly SecondaryAffixStat[] {
  const def = EQUIPMENT_CATALOG[itemId];
  if (def && (def.slot === GearSlotKind.Armor || isPierceEligibleWeapon(def))) {
    return [...OFFENSIVE_AFFIX_POOL, 'pierce'];
  }
  return OFFENSIVE_AFFIX_POOL;
}

/** 計算普攻傷害詞綴依階級縮放後的數值（對應 bundle E8） */
export function getBasicAttackAffixValue(tier: number = 1): number {
  return Number((BASIC_AFFIX_BASE_VALUE * getTierDefinition(tier).mult).toFixed(3));
}

/** 取得舊制固定擲值。品質決定槽位，裝備階級決定這些槽位的數值。 */
export function getLegacyDropAffixValue(stat: PrimaryAffixStat | SecondaryAffixStat, tier: ItemTier): number {
  const multiplier = getTierDefinition(tier).mult;
  if (isPrimaryAffixStat(stat)) return PRIMARY_AFFIX_BASE_VALUE * multiplier;
  const scale = stat === SecondaryAffixStat.Hp || stat === SecondaryAffixStat.Armor ? 1 : 100;
  return Math.max(1, Math.round(SECONDARY_AFFIXES[stat].base * multiplier * scale + 1e-9)) / scale;
}

/** 取得部位詞綴的同階數值。未知詞綴交由原存檔流程處理。 */
export function getSlotDropAffixValue(stat: string, tier: ItemTier): number | undefined {
  if (isPrimaryAffixStat(stat) || isSecondaryAffixStat(stat)) return getLegacyDropAffixValue(stat, tier);
  const multiplier = getTierDefinition(tier).mult;
  if (stat === SlotAffixStat.CritDamage) return 0.03 * multiplier;
  if (stat === SlotAffixStat.DamageReduction || stat === LegacyStat.Cast || stat === LegacyStat.Pickup) {
    return 0.01 * multiplier;
  }
  return undefined;
}

/** 檢查詞綴是否使用部位規則新增的鍵值。 */
function isSlotAffixStat(stat: string): stat is SlotAffixStat {
  return Object.hasOwn(SLOT_AFFIX_EFFECTS, stat);
}

/** 檢查單一詞綴鍵值是否屬於主屬性 */
export function isPrimaryAffixStat(stat: string): stat is PrimaryAffixStat {
  return Object.hasOwn(PRIMARY_AFFIXES, stat);
}

/** 檢查單一詞綴鍵值是否屬於副屬性 */
export function isSecondaryAffixStat(stat: string): stat is SecondaryAffixStat {
  return Object.hasOwn(SECONDARY_AFFIXES, stat);
}

/** 檢查單一詞綴鍵值是否屬於舊版相容詞綴 */
export function isLegacyAffixStat(stat: string): stat is LegacyAffixStat {
  return Object.hasOwn(LEGACY_AFFIX_STAT_MAP, stat);
}

/** 將隨機詞綴清單展開為角色屬性增量（不含 skill / basic 技能詞綴，對應 bundle B8 / KJ / Vv） */
export function getAffixStatEffects(affixes: readonly GearAffix[] | undefined): ItemStatEffect[] {
  if (!affixes || affixes.length === 0) return [];
  const result: ItemStatEffect[] = [];
  for (const affix of affixes) {
    if (affix.stat === 'skill' || affix.stat === BASIC_ATTACK_SKILL_ID) continue;
    if (isPrimaryAffixStat(affix.stat)) {
      result.push({ stat: PRIMARY_AFFIXES[affix.stat].stat, value: affix.value });
    } else if (isSecondaryAffixStat(affix.stat)) {
      result.push({ stat: SECONDARY_AFFIXES[affix.stat].stat, value: affix.value });
    } else if (isSlotAffixStat(affix.stat)) {
      result.push({ stat: SLOT_AFFIX_EFFECTS[affix.stat], value: affix.value });
    } else if (isLegacyAffixStat(affix.stat)) {
      const legacy = LEGACY_AFFIX_STAT_MAP[affix.stat];
      result.push({ stat: legacy.stat, value: affix.value * legacy.scale });
    }
  }
  return result;
}

/** 擷取裝備詞綴中的技能與普攻傷害加成（對應 bundle $J / ME） */
export function getSkillDamageAffixes(
  affixes: readonly GearAffix[] | undefined,
  refineMult: number = 1,
): SkillDamageAffix[] {
  if (!affixes || affixes.length === 0) return [];
  const result: SkillDamageAffix[] = [];
  for (const affix of affixes) {
    if (affix.stat === 'skill' && affix.skill) {
      result.push({ skill: affix.skill, dmg: affix.value * refineMult });
    } else if (affix.stat === BASIC_ATTACK_SKILL_ID) {
      result.push({ skill: BASIC_ATTACK_SKILL_ID, dmg: affix.value * refineMult });
    }
  }
  return result;
}

/** 驗證詞綴陣列中每一筆的 stat 皆合法（對應 bundle YJ） */
export function areAffixesValid(affixes: readonly GearAffix[] | undefined): boolean {
  if (!affixes) return true;
  return affixes.every(
    (affix) =>
      affix.stat === 'skill' ||
      (affix.stat === SKILL_LEVEL_AFFIX && affix.value === 1 && isSkillLevelTarget(affix.skill)) ||
      affix.stat === BASIC_ATTACK_SKILL_ID ||
      isPrimaryAffixStat(affix.stat) ||
      isSecondaryAffixStat(affix.stat) ||
      isLegacyAffixStat(affix.stat) ||
      isSlotAffixStat(affix.stat),
  );
}

/** 找出最高數值主屬性詞綴的英文後綴（對應 bundle XJ / vh） */
export function getPrimaryAffixSuffix(affixes: readonly GearAffix[] | undefined): string {
  let best: { stat: PrimaryAffixStat; value: number } | null = null;
  for (const affix of affixes ?? []) {
    if (isPrimaryAffixStat(affix.stat) && (!best || affix.value > best.value)) {
      best = { stat: affix.stat, value: affix.value };
    }
  }
  return best ? PRIMARY_AFFIXES[best.stat].suffix : '';
}

/** 格式化裝備顯示名稱（含精煉前綴與主屬性後綴，對應 bundle ea / WY）。
 * 語系組字規則對齊 WY：zh-TW 後綴在前（「力量之圓月刀」）、ja 名稱在前無空格（「ナイフ(力)」）、其餘名稱在前空一格。 */
export function formatItemDisplayName(
  instance: Pick<GearInstance, 'itemId' | 'refine' | 'affixes'>,
  translate: (key: string) => string = (key) => key,
  locale: 'es' | 'en' | 'zh-TW' | 'pt-BR' | 'ja' = 'es',
  localizedBaseName?: string,
): string {
  const def = EQUIPMENT_CATALOG[instance.itemId];
  const baseName = localizedBaseName ?? (def ? translate(def.englishName ?? def.name) : `#${instance.itemId}`);
  const suffix = getPrimaryAffixSuffix(instance.affixes);
  const localizedSuffix = suffix ? translate(suffix) : '';
  let fullName: string;
  if (localizedSuffix) {
    if (locale === 'zh-TW') fullName = `${localizedSuffix}${baseName}`;
    else if (locale === 'ja') fullName = `${baseName}${localizedSuffix}`;
    else fullName = `${baseName} ${localizedSuffix}`;
  } else {
    fullName = baseName;
  }
  const refine = instance.refine ?? 0;
  return refine > 0 ? `+${refine} ${fullName}` : fullName;
}

/**
 * 依加權機率抽取稀有度索引（對應 bundle Jb / RU 的純函式版本）。
 * @param minRarity 最低稀有度（0..4）
 * @param discovery 尋寶率原始值（>= 0），內部轉為 d / (1 + d)
 * @param isRelic 是否為聖物固定掉落（true 時固定回傳 5）
 * @param rng 隨機數函式 [0, 1)，便於單元測試固定種子
 */
export function rollRarityIndex(
  minRarity: number = 0,
  discovery: number = 0,
  isRelic: boolean = false,
  rng: () => number = Math.random,
): RarityIndex {
  if (isRelic) return 5;
  const floorIdx = Math.max(0, Math.min(4, Math.trunc(minRarity)));
  const weights = rarityWeights(discovery, floorIdx);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return floorIdx as RarityIndex;
  let roll = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] ?? 0;
    if (roll < 0) return i as RarityIndex;
  }
  return floorIdx as RarityIndex;
}

/** main 的 D$，依尋寶率取得各品質的機率。 */
export function rarityProbabilities(discovery: number): readonly number[] {
  const weights = rarityWeights(discovery, 0);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => total > 0 ? weight / total : 0);
}

/** 按尋寶率調整各品質的相對權重，低於保底品質的權重為零。 */
function rarityWeights(discovery: number, minRarity: number): number[] {
  const safeDiscovery = Math.max(0, discovery);
  const factor = safeDiscovery / (1 + safeDiscovery);
  return RARITIES.map((rarity, index) => index >= minRarity ? rarity.weight * (1 + factor) ** index : 0);
}

/**
 * 驗證裝備實例結構是否合法（對齊原版 save-transfer.js validGear）。
 */
export function isValidGearInstance(value: unknown): value is GearInstance {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (typeof obj['uid'] !== 'string' || obj['uid'].length === 0 || obj['uid'].length > 64) {
    return false;
  }
  if (typeof obj['itemId'] !== 'number' || !Number.isInteger(obj['itemId']) || obj['itemId'] <= 0) {
    return false;
  }
  if (
    obj['quality'] !== undefined &&
    (typeof obj['quality'] !== 'number' ||
      !Number.isInteger(obj['quality']) ||
      obj['quality'] < 0 ||
      obj['quality'] > 5)
  ) {
    return false;
  }
  if (
    obj['refine'] !== undefined &&
    (typeof obj['refine'] !== 'number' ||
      !Number.isInteger(obj['refine']) ||
      obj['refine'] < 0 ||
      obj['refine'] > 10)
  ) {
    return false;
  }
  if (obj['affixPoolRules'] !== undefined && obj['affixPoolRules'] !== 1 && obj['affixPoolRules'] !== 2) return false;
  if (!Array.isArray(obj['cards']) || obj['cards'].length > 4) {
    return false;
  }
  for (const cardId of obj['cards']) {
    if (cardId !== null && (typeof cardId !== 'number' || !Number.isInteger(cardId) || cardId <= 0)) {
      return false;
    }
  }
  if (obj['jewels'] !== undefined) {
    if (!Array.isArray(obj['jewels']) || obj['jewels'].length > 2) return false;
    for (const j of obj['jewels']) {
      if (j !== null && (typeof j !== 'string' || j.length > 48)) return false;
    }
  }
  return true;
}

/** 依裝備欄位種類篩選全部靜態裝備 */
export function listEquipmentBySlot(slot: GearSlotKind): EquipmentDefinition[] {
  return Object.values(EQUIPMENT_CATALOG).filter((item) => item.slot === slot);
}
