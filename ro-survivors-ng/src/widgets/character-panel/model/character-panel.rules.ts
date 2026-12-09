/**
 * 角色綜合面板純規則函式：裝備分數、衍生屬性、穿卸裝備、販賣、新裝備紅點。
 * 組合 entities/item、entities/card、entities/jewel、entities/talent、entities/character、entities/account-stash、entities/job。
 */

import {
  removeGearSafely,
  type AccountStash,
  type EquipmentReference,
  type GearInstance,
} from '@entities/account-stash';
import { canCardFitGearSlot, getCardById, scoreCardSlots, stripAllCards } from '@entities/card';
import {
  PRIMARY_STATS,
  AGI_HASTE_PER_POINT,
  DEX_DOUBLE_CAST_PER_POINT, LUK_DOUBLE_CAST_PER_POINT, OVERFLOW_CRIT_BASE,
  type Character,
  type PrimaryStat,
} from '@entities/character';
import {
  EQUIPMENT_SLOTS,
  previewForgeConversion,
  confirmForgeConversion,
  type ForgeConversionPreview,
  readForgeState,
  calculateItemGearScore,
  canEquipInSlot,
  computeRefinedBaseStats,
  defToDamageReduction,
  getEffectiveItemTier,
  getEquipmentById,
  getGearStatEffects,
  getRefineKind,
  getRefineSellRefund,
  isTwoHandedWeapon,
  EquipmentSlotId,
  GearSlotKind,
  type GearAffix,
  type ItemTier,
} from '@entities/item';
import {
  JEWEL_FIXED_STAT_TO_PLAYER_STAT,
  JEWEL_TWO_HANDED_MULTIPLIER,
  getJewelValue,
  getJewelSocketCount,
  parseJewelKey,
  scoreJewelSlots,
  JewelColor,
  type FixedJewelStatKey,
} from '@entities/jewel';
import { getJob, type JobId } from '@entities/job';
import { listStages } from '@entities/stage';
import { getJobLineage, getTalentById } from '@entities/talent';
import type { DerivedCombatStats } from './character-panel.types';

/** 檢查指定職業（含一轉血統）是否可穿戴該裝備 */
export function canJobEquipItem(jobId: JobId, itemId: number): boolean {
  const def = getEquipmentById(itemId);
  if (!def) return false;
  if (!def.jobs || def.jobs.length === 0) return true;
  const lineage = getJobLineage(jobId);
  return lineage.some((j) => def.jobs!.includes(j));
}

function asGearAffixes(raw: readonly unknown[] | undefined): readonly GearAffix[] | undefined {
  if (!raw) return undefined;
  return raw as readonly GearAffix[];
}

function asJewelKeys(raw: readonly unknown[] | undefined): readonly (string | null)[] | undefined {
  if (!raw) return undefined;
  return raw as readonly (string | null)[];
}

/** 原作 soul_linker `P0` 素質軟上限（超過 50 點後平方根曲線）。 */
function effectivePrimaryStat(stat: number): number {
  const excess = stat - 50;
  if (excess <= 0) return stat;
  return 50 + 20 * (Math.sqrt(1 + excess / 10) - 1);
}

/** 原作 soul_linker `xr(atk, rank, k)` 威力曲線（×倍率）。 */
function powerCurve(atk: number, rank = 1): number {
  const ratio = Math.max(0, atk) / 15.46;
  const coeff = 0.045;
  const value = 1 + ratio ** 2 * coeff;
  if (rank > 1) {
    return Math.max(value, 1.25 * powerCurve(atk, rank - 1));
  }
  return value;
}

/** 計算單件裝備含卡片與寶石的總裝備分數（對應 bundle Xo） */
export function computeGearInstanceScore(gear: GearInstance, jobId: JobId): number {
  const def = getEquipmentById(gear.itemId);
  if (!def) return 0;
  const cardSum = scoreCardSlots(gear.cards, jobId);
  const jewelMult = isTwoHandedWeapon(def) ? JEWEL_TWO_HANDED_MULTIPLIER : 1;
  const jewelSum = scoreJewelSlots(asJewelKeys(gear.jewels), jobId, jewelMult);
  return calculateItemGearScore(
    {
      itemId: gear.itemId,
      quality: gear.quality,
      tier: gear.tier,
      refine: gear.refine,
      forge: gear.forge,
      affixPoolRules: gear.affixPoolRules,
      affixes: asGearAffixes(gear.affixes),
    },
    jobId,
    { cardScoresSum: cardSum, jewelScoresSum: jewelSum },
  );
}

/** 計算角色全身已穿戴裝備之總裝備分數（對應 bundle hl） */
export function computeCharacterGearScore(character: Character, stash: AccountStash): number {
  let total = 0;
  for (const slot of EQUIPMENT_SLOTS) {
    const uid = character.equipped[slot.id];
    if (!uid) continue;
    const gear = stash.inventory.find((item) => item.uid === uid);
    if (gear) {
      total += computeGearInstanceScore(gear, character.job);
    }
  }
  return total;
}

/**
 * 計算角色衍生實戰屬性（對齊 bundle K5 / MJ）。
 * 彙總職業基底 + 角色六維 + 穿戴裝備（含基礎攻防、靜態詞條、隱性詞條、隨機詞綴、精煉）+ 卡片 + 寶石 + 天賦。
 */
export function computeDerivedCombatStats(
  character: Character,
  stash: AccountStash,
): DerivedCombatStats {
  return computeCharacterStats(character, stash).derived;
}

export function computeCharacterStats(character: Character, stash: AccountStash) {
  const jobDef = getJob(character.job as JobId);
  const baseHp = jobDef?.hp ?? 100;
  const baseArmor = jobDef?.armor ?? 0;

  const stats: Record<string, number> = {
    str: character.stats.str,
    agi: character.stats.agi,
    vit: character.stats.vit,
    int: character.stats.int,
    dex: character.stats.dex,
    luk: character.stats.luk,
    atk: 0,
    matk: 0,
    def: 0,
    armor: baseArmor,
    maxHp: baseHp,
    maxHpPct: 0,
    damageMult: 1,
    damageReduction: 0,
    critChance: 0.03,
    critMult: OVERFLOW_CRIT_BASE,
    flee: 0,
    speedMult: 1,
    areaMult: 1,
    haste: 0,
    castHaste: 0,
    regen: 0,
    discovery: 0,
    expMult: 1,
    zenyMult: 1,
    pierceChance: 0,
    doubleChance: 0,
    bossEliteMult: 1,
    bossUndeadMult: 1,
    reachMult: 1,
    lowHpDamage: 0,
    stunChance: 0,
    lifesteal: 0,
  };

  const addEffect = (stat: string, delta: number) => {
    stats[stat] = (stats[stat] ?? 0) + delta;
  };

  // 1. 穿戴裝備（基礎攻防 + 靜態詞條 + 隱性詞條 + 隨機詞綴 + 精煉倍率 + 卡片 + 固定屬性寶石）
  for (const slot of EQUIPMENT_SLOTS) {
    const uid = character.equipped[slot.id];
    if (!uid) continue;
    const gear = stash.inventory.find((item) => item.uid === uid);
    if (!gear) continue;
    const def = getEquipmentById(gear.itemId);
    if (!def) continue;

    const baseStats = computeRefinedBaseStats(gear);
    addEffect('atk', baseStats.atk);
    addEffect('matk', baseStats.matk);
    addEffect('def', baseStats.def);

    for (const eff of getGearStatEffects(gear)) {
      addEffect(eff.stat, eff.value);
    }

    for (const cardId of gear.cards) {
      if (!cardId) continue;
      const card = getCardById(cardId);
      if (!card) continue;
      for (const bonus of card.bonuses) {
        for (const eff of bonus.effects) {
          addEffect(eff.stat, eff.value);
        }
      }
    }

    const jewelMult = isTwoHandedWeapon(def) ? JEWEL_TWO_HANDED_MULTIPLIER : 1;
    for (const jewelKey of asJewelKeys(gear.jewels) ?? []) {
      if (!jewelKey) continue;
      const parsed = parseJewelKey(jewelKey);
      if (!parsed || parsed.color === JewelColor.Ruby || parsed.color === JewelColor.Citrine) continue;
      const playerStat = JEWEL_FIXED_STAT_TO_PLAYER_STAT[parsed.what as FixedJewelStatKey];
      if (playerStat) {
        addEffect(playerStat, getJewelValue(parsed, jewelMult));
      }
    }
  }

  // 2. 天賦屬性加成
  for (const [talentId, rank] of Object.entries(character.talents)) {
    if (rank <= 0) continue;
    const node = getTalentById(talentId);
    if (!node) continue;
    if (node.statPerRank) {
      for (const [stat, val] of Object.entries(node.statPerRank)) {
        addEffect(stat, val * rank);
      }
    } else if (node.statByRank) {
      const rankDeltas = node.statByRank[Math.min(rank, node.statByRank.length) - 1];
      if (rankDeltas) {
        for (const [stat, val] of Object.entries(rankDeltas)) {
          addEffect(stat, val);
        }
      }
    }
  }

  // 3. 六維轉衍生屬性（對應 bundle MJ / Q0 / Z0）
  const str = Math.max(0, stats['str'] ?? 1);
  const agi = Math.max(0, stats['agi'] ?? 1);
  const vit = Math.max(0, stats['vit'] ?? 1);
  const intel = Math.max(0, stats['int'] ?? 1);
  const dex = Math.max(0, stats['dex'] ?? 1);
  const luk = Math.max(0, stats['luk'] ?? 1);

  const effStr = effectivePrimaryStat(str);
  const effDex = effectivePrimaryStat(dex);
  const effInt = effectivePrimaryStat(intel);
  const jobRank = jobDef?.rank ?? 1;
  const atkMelee = (stats['atk'] ?? 0) + 3 * effStr;
  const atkRanged = (stats['atk'] ?? 0) + effStr + 3 * effDex;
  const matkFinal = (stats['matk'] ?? 0) + 3 * effInt;
  const maxHpRaw = (stats['maxHp'] ?? baseHp) * (1 + 0.02 * vit + (stats['maxHpPct'] ?? 0));
  const defFinal = (stats['def'] ?? 0) + (stats['armor'] ?? 0) + vit * 0.5;
  const totalDr = Math.min(0.6, (stats['damageReduction'] ?? 0) + defToDamageReduction(defFinal));
  const totalFlee = Math.min(0.5, (stats['flee'] ?? 0) + agi * 0.005);
  const totalCrit = (stats['critChance'] ?? 0.03) + luk * 0.003;
  const totalHaste = (stats['haste'] ?? 0) + agi * AGI_HASTE_PER_POINT;
  const totalCastHaste = (stats['castHaste'] ?? 0);
  const totalSpeed = (stats['speedMult'] ?? 1) + agi * 0.002;
  const totalRegen = (stats['regen'] ?? 0) + vit * 0.1;

  const derived: DerivedCombatStats = {
    maxHp: Math.max(30, Math.round(maxHpRaw)),
    atk: Math.round(atkMelee),
    atkRanged: Math.round(atkRanged),
    matk: Math.round(matkFinal),
    powerMelee: Math.round(powerCurve(atkMelee, jobRank) * 100) / 100,
    powerRanged: Math.round(powerCurve(atkRanged, jobRank) * 100) / 100,
    powerMagic: Math.round(powerCurve(matkFinal, jobRank) * 100) / 100,
    def: Math.round(defFinal * 10) / 10,
    damageReductionPct: Math.round(totalDr * 1000) / 10,
    critChancePct: Math.round(totalCrit * 1000) / 10,
    critMultPct: Math.round((stats['critMult'] ?? OVERFLOW_CRIT_BASE) * 100),
    fleePct: Math.round(totalFlee * 1000) / 10,
    speedMultPct: Math.round(totalSpeed * 100),
    areaMultPct: Math.round((stats['areaMult'] ?? 1) * 100),
    haste: totalHaste,
    castHaste: totalCastHaste,
    regen: Math.round(totalRegen * 10) / 10,
    discoveryPct: Math.round((stats['discovery'] ?? 0) * 100),
    damageMultPct: Math.round((stats['damageMult'] ?? 1) * 100),
    armor: Math.round((stats['armor'] ?? 0) * 10) / 10,
    expMultPct: Math.round((stats['expMult'] ?? 1) * 100),
    zenyMultPct: Math.round((stats['zenyMult'] ?? 1) * 100),
    piercePct: Math.round((stats['pierceChance'] ?? 0) * 1000) / 10,
    doubleChancePct: Math.round(((stats['doubleChance'] ?? 0) + dex * DEX_DOUBLE_CAST_PER_POINT
      + luk * LUK_DOUBLE_CAST_PER_POINT) * 1000) / 10,
    bossEliteMultPct: Math.round((stats['bossEliteMult'] ?? 1) * 100),
    bossUndeadMultPct: Math.round((stats['bossUndeadMult'] ?? 1) * 100),
    reachMultPct: Math.round((stats['reachMult'] ?? 1) * 100),
    lowHpDamagePct: Math.round((stats['lowHpDamage'] ?? 0) * 100),
    stunChancePct: Math.round((stats['stunChance'] ?? 0) * 1000) / 10,
    lifestealPct: Math.round((stats['lifesteal'] ?? 0) * 1000) / 10,
  };
  return { primary: { str, agi, vit, int: intel, dex, luk }, derived };
}

/** 找出裝備若已被同帳號其他角色穿戴時的角色名稱 */
export function findOtherHolderName(
  uid: string,
  characterId: string,
  otherCharacters: readonly {
    readonly id: string;
    readonly name: string;
    readonly equipped: Readonly<Record<string, string>>;
  }[],
): string | null {
  const holder = otherCharacters.find(
    (c) => c.id !== characterId && Object.values(c.equipped).includes(uid),
  );
  return holder?.name ?? null;
}

/**
 * 穿戴指定裝備（純函式不可變）：
 * - 自動檢查欄位、職業、他角佔用。
 * - 雙手武器自動卸除盾牌；穿戴盾牌時若持有雙手武器則自動卸除雙手武器。
 * - 若未指定 slotId 且裝備為飾品，優先填入空的 acc1 / acc2，皆滿則替換 acc1。
 */
export function equipGearItem(
  character: Character,
  stash: AccountStash,
  uid: string,
  targetSlotId?: EquipmentSlotId,
  otherCharacters: readonly {
    readonly id: string;
    readonly name: string;
    readonly equipped: Readonly<Record<string, string>>;
  }[] = [],
): { readonly ok: boolean; readonly character: Character; readonly slotId: EquipmentSlotId | null } {
  const gear = stash.inventory.find((item) => item.uid === uid);
  if (!gear || readForgeState(gear)?.pending) return { ok: false, character, slotId: null };
  if (gear.owner && gear.owner !== character.id) return { ok: false, character, slotId: null };
  if (findOtherHolderName(uid, character.id, otherCharacters)) {
    return { ok: false, character, slotId: null };
  }
  const def = getEquipmentById(gear.itemId);
  if (!def || !canJobEquipItem(character.job, gear.itemId)) {
    return { ok: false, character, slotId: null };
  }

  let resolvedSlot: EquipmentSlotId | null = targetSlotId ?? null;
  if (!resolvedSlot) {
    if (def.slot === GearSlotKind.Acc) {
      resolvedSlot = !character.equipped['acc1']
        ? 'acc1'
        : !character.equipped['acc2']
          ? 'acc2'
          : 'acc1';
    } else {
      resolvedSlot = def.slot as EquipmentSlotId;
    }
  }
  if (!canEquipInSlot(def, resolvedSlot)) {
    return { ok: false, character, slotId: null };
  }

  const nextEquipped: Record<string, string> = { ...character.equipped };
  // 若該件裝備已穿在另一飾品槽，先自原槽移除
  for (const [k, v] of Object.entries(nextEquipped)) {
    if (v === uid) delete nextEquipped[k];
  }

  if (resolvedSlot === EquipmentSlotId.Weapon && isTwoHandedWeapon(def)) {
    delete nextEquipped['shield'];
  } else if (resolvedSlot === EquipmentSlotId.Shield && nextEquipped['weapon']) {
    const wep = stash.inventory.find((item) => item.uid === nextEquipped['weapon']);
    if (wep && isTwoHandedWeapon(getEquipmentById(wep.itemId))) {
      delete nextEquipped['weapon'];
    }
  }

  nextEquipped[resolvedSlot] = uid;
  return {
    ok: true,
    character: { ...character, equipped: nextEquipped },
    slotId: resolvedSlot,
  };
}

/** 卸除單一裝備欄位 */
export function unequipGearSlot(character: Character, slotId: EquipmentSlotId): Character {
  if (!character.equipped[slotId]) return character;
  const next = { ...character.equipped };
  delete next[slotId];
  return { ...character, equipped: next };
}

/** 一鍵卸除角色全部已穿戴裝備 */
export function stripAllEquippedGear(character: Character): Character {
  if (Object.keys(character.equipped).length === 0) return character;
  return { ...character, equipped: {} };
}

/** 原作 cp-strip-all / fy。依穿戴 UID 拔卡，未穿戴裝備保留原狀。 */
export function stripEquippedCards(character: Character, stash: AccountStash): AccountStash {
  const equipped = new Set(Object.values(character.equipped));
  let cards = stash.cards;
  const inventory = stash.inventory.map((gear) => {
    if (!equipped.has(gear.uid) || gear.forge !== undefined) return gear;
    const stripped = stripAllCards(gear.cards, cards);
    if (!stripped.removedCount) return gear;
    cards = stripped.stock;
    return { ...gear, cards: stripped.slots };
  });
  return cards === stash.cards ? stash : { ...stash, inventory, cards };
}

/** 原作 pI。只填入空插槽，多餘的卡片留在舊裝備。 */
export function moveEquippedCards(stash: AccountStash, fromUid: string, toUid: string): AccountStash {
  if (fromUid === toUid) return stash;
  const from = stash.inventory.find(({ uid }) => uid === fromUid);
  const to = stash.inventory.find(({ uid }) => uid === toUid);
  const slot = to && getEquipmentById(to.itemId)?.slot;
  if (!from || !to || !slot || from.forge !== undefined || to.forge !== undefined) return stash;
  const toCards = [...to.cards];
  let moved = false;
  const fromCards = from.cards.map((id) => {
    const openSlot = toCards.indexOf(null);
    const card = id && getCardById(id);
    if (openSlot < 0 || !card || !canCardFitGearSlot(card, slot)) return id;
    toCards[openSlot] = id;
    moved = true;
    return null;
  });
  if (!moved) return stash;
  const inventory = stash.inventory.map((gear) => {
    if (gear === from) return { ...gear, cards: fromCards };
    if (gear === to) return { ...gear, cards: toCards };
    return gear;
  });
  return { ...stash, inventory };
}

export function markEquipmentRead(stash: AccountStash, uid: string, characterId: string): AccountStash {
  const gear = stash.inventory.find((entry) => entry.uid === uid);
  if (!gear?.isNew || (gear.owner && gear.owner !== characterId)) return stash;
  const { isNew: _isNew, ...readGear } = gear;
  return { ...stash, inventory: stash.inventory.map((entry) => entry === gear ? readGear : entry) };
}

/** 計算裝備販售可得卡普拉點數（基礎價 + 精煉礦石折半返還） */
export function computeGearSellPrice(gear: GearInstance): number {
  const def = getEquipmentById(gear.itemId);
  if (!def || def.starter) return 0;
  const tier = getEffectiveItemTier(gear, 1);
  const quality = gear.quality ?? 0;
  const basePrice = Math.round(10 * tier * (1 + quality * 0.75));
  const kind = getRefineKind(def);
  const refineRefund = kind && gear.refine ? getRefineSellRefund(kind, gear.refine) : 0;
  return basePrice + refineRefund;
}

/** 販賣可出售的裝備，退回卡片。等待升階選詞時保留裝備與配件。 */
export function sellGearItem(
  character: Character,
  stash: AccountStash,
  uid: string,
  allCharacters: readonly EquipmentReference[] = [],
): { readonly ok: boolean; readonly character: Character; readonly stash: AccountStash; readonly gained: number } {
  const gear = stash.inventory.find((item) => item.uid === uid);
  if (!gear || readForgeState(gear)?.pending) return { ok: false, character, stash, gained: 0 };
  const def = getEquipmentById(gear.itemId);
  if (def?.starter) return { ok: false, character, stash, gained: 0 };

  const refs: EquipmentReference[] = allCharacters.length
    ? [...allCharacters]
    : [{ id: character.id, equipped: character.equipped }];
  if (!refs.some((r) => r.id === character.id)) {
    refs.push({ id: character.id, equipped: character.equipped });
  }

  const removal = removeGearSafely(stash, uid, character.id, refs);
  if (!removal.ok) return { ok: false, character, stash, gained: 0 };

  const gained = computeGearSellPrice(gear);
  const updatedRef = removal.equipment.find((e) => e.id === character.id);
  return {
    ok: true,
    character: updatedRef ? { ...character, equipped: updatedRef.equipped } : character,
    stash: { ...removal.stash, kafra: removal.stash.kafra + gained },
    gained,
  };
}

/** 檢查角色可用背包中是否存在新獲得（isNew）裝備（控制 equip / inv 頁籤 has-new 紅點） */
export function hasNewEquipmentForCharacter(character: Character, stash: AccountStash): boolean {
  return stash.inventory.some(
    (gear) =>
      gear.isNew === true &&
      (!gear.owner || gear.owner === character.id) &&
      canJobEquipItem(character.job, gear.itemId),
  );
}

/** 清除角色可見裝備上的 isNew 旗標 */
export function clearNewEquipmentFlags(stash: AccountStash, characterId: string): AccountStash {
  if (!stash.inventory.some((g) => g.isNew && (!g.owner || g.owner === characterId))) {
    return stash;
  }
  return {
    ...stash,
    inventory: stash.inventory.map((g) =>
      g.isNew && (!g.owner || g.owner === characterId) ? { ...g, isNew: false } : g,
    ),
  };
}

/** 取得六維屬性清單（轉發常數供模板迴圈使用） */
export const PANEL_PRIMARY_STATS: readonly PrimaryStat[] = PRIMARY_STATS;

/** 預覽既有孔位與可保留的詞條。 */
export function characterForgePreview(gear: GearInstance): ForgeConversionPreview | undefined {
  return previewForgeConversion(gear, getJewelSocketCount(gear.tier, gear.quality));
}

/** 確認轉換前重新檢查實例，並在同一筆更新返還鑲嵌物與保存入場資格。 */
export function convertCharacterGear(
  character: Character,
  stash: AccountStash,
  expected: GearInstance,
  keep: ReadonlySet<number>,
  rng: () => number = Math.random,
): { readonly character: Character; readonly stash: AccountStash } | undefined {
  const gear = stash.inventory.find((entry) => entry.uid === expected.uid);
  if (!gear || JSON.stringify(gear) !== JSON.stringify(expected)) return undefined;
  const preview = characterForgePreview(gear);
  if (!preview) return undefined;
  const converted = confirmForgeConversion(gear, preview, keep, rng);
  if (!converted) return undefined;
  const cards = { ...stash.cards };
  const jewels = { ...stash.jewels };
  for (const id of preview.returnedCards) cards[id] = (cards[id] ?? 0) + 1;
  for (const id of preview.returnedJewels) jewels[id] = (jewels[id] ?? 0) + 1;
  const gs = computeCharacterGearScore(character, stash);
  const worn = Object.values(character.equipped).includes(gear.uid);
  const eligible = worn
    ? [...new Set([
        ...(Array.isArray(character.forgeStageEligibility) ? character.forgeStageEligibility : []),
        ...listStages(true).filter((stage) => stage.gsMin > 0 && stage.gsMin <= gs).map((stage) => stage.id),
      ])]
    : character.forgeStageEligibility;
  return {
    character: eligible ? { ...character, forgeStageEligibility: eligible } : character,
    stash: { ...stash, cards, jewels, inventory: stash.inventory.map((entry) => entry.uid === gear.uid ? converted : entry) },
  };
}
