import { JOB_SCALING_BY_ID } from '../jobs/jobs.catalog';
import type { CardProc } from './cards.schema';
import { scoreTrigger } from '../equipment/gear-effects/trigger-skill';
import type { CardStatusInflictModifier, ExpandedCardDefinition } from './card-modifiers.rules';
import { CARD_ART_ALIASES, CARD_CATALOG } from './cards.catalog';
import {
  EXPANDED_CARD_CATALOG,
  EXPANDED_CARD_DROPS,
  ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS,
} from './expanded-cards.catalog';
import type {
  CardCompoundSlot,
  CardDefinition,
  CardFilterSlot,
  CardJobScaling,
  CardSocketMutationResult,
  CardStockMap,
  CardStripResult,
  CardTransferResult,
} from './card.types';

const BASE_PICKUP_RADIUS = 130;

/** 與 main-B5fPZH1M.js H5 / K_ / V_ 一致的卡片評分權重 */
const CARD_BASE_WEIGHTS: Readonly<Record<string, number>> = {
  damageMult: 250,
  speedMult: 120,
  areaMult: 100,
  extraProjectiles: 30,
  armor: 4,
  damageReduction: 250,
  maxHp: 0.25,
  maxHpPct: 180,
  regen: 12,
  regenStill: 6,
  regenMoving: 6,
  regen5: 2,
  lifesteal: 300,
  discovery: 80,
  dotDmg: 80,
  critChance: 150,
  pierceChance: 60,
  critMult: 50,
  doubleChance: 150,
  flee: 220,
  expMult: 60,
  physicalBossDamage: 100,
  demonResist: 50,
  extraGemChance: 60,
  // 依上游估算特定族群占四分之一。流血以三秒總傷換算，吸血按回復比例計分。
  orcDamage: 250 * 0.25,
  orcArcherChance: 60 * 0.25,
  meleeReflect: 40,
  killerMantisChance: 80 * Math.log2(1 + 3),
  hunterFlyChance: 300 * 0.1,
  punkSpeed: 120 * 0.2,
  clockGuard: 250 * 0.4 * 0.25,
  magicBossDamage: 100 * 0.25,
  physicalMobDamage: 250 * 0.25,
  xmasRangedPhysicalDamage: 125,
  xmasFrozenDamage: 50,
  xmasChillChance: 60,
  xmasSnowball: 60,
  xmasCookieHeal: 100,
  xmasGiftHeal: 100,
  xmasIceGuard: 60,
  xmasLowHpGuard: 100,
  xmasPumpkin: 5,
  xmasStormGust: 250,
  xmasHowl: 5,
  rideword: 1.5 * 0.25,
  timeholderStop: 25,
  basicAttackSpeed: 250 * 0.25,
  silenceResist: 120 * 0.5 * 0.25,
  nightmareSlowResist: 120 * 0.5 * 0.25,
  nightmareCurseChance: 0.25 * 4 * 250 + 0.5 * 4 * 120 * 0.5,
  killExpBonus: 60,
  zenyMult: 30,
  potionMult: 20,
  bossUndeadMult: 70,
  bossEliteMult: 70,
  lowHpDamage: 40,
  lowHpBleed: 50,
  endureReduction: 60,
  endureReflect: 40,
  berserk: 20,
  bleedLifesteal: 50,
  petrifyChance: 80,
  stunChance: 120,
  revives: 60,
  castHaste: 60,
  haste: 250,
  atk: 0.3,
  matk: 0.3,
  str: 1,
  agi: 1.5,
  vit: 1.5,
  int: 1,
  dex: 1.5,
  luk: 1.5,
};

const CARD_SCALING_WEIGHTS: Readonly<Record<CardJobScaling, Readonly<Record<string, number>>>> = {
  melee: {
    atk: 1.2,
    str: 3,
    dex: 1.5,
    reachMult: 80,
    critChance: 180,
    castHaste: 40,
  },
  ranged: {
    atk: 1.2,
    dex: 3,
    str: 1,
    projSpeedMult: 40,
    extraProjectiles: 50,
    critChance: 180,
    pierceChance: 150,
    castHaste: 40,
  },
  magic: {
    matk: 1.2,
    int: 3,
    dex: 2.5,
    atk: 0.2,
    str: 0.3,
    castHaste: 180,
    critChance: 180,
    doubleChance: 40,
  },
};

/** 依卡片 ID 查詢原作卡片定義 */
export function getCardById(cardId: number): CardDefinition | undefined {
  return CARD_CATALOG[cardId];
}

/** 依卡片 ID 查詢擴充卡片定義（僅收錄 `expanded: true` 之卡片） */
export function getExpandedCardById(cardId: number): ExpandedCardDefinition | undefined {
  return EXPANDED_CARD_CATALOG[cardId];
}

/** 檢查指定卡片 ID 是否為擴充卡片 */
export function isExpandedCard(cardId: number): boolean {
  return EXPANDED_CARD_CATALOG[cardId]?.expanded === true;
}

/** 查詢原作卡片於擴充模式開啟時附加的 E3 異常狀態詞綴（關閉時恆回空陣列）。 */
export function getOriginalCardExpandedStatusInflicts(
  cardId: number,
  expanded = true,
): readonly CardStatusInflictModifier[] {
  if (!expanded) return [];
  return ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS[cardId] ?? [];
}

/** 列出全部擴充卡片定義 */
export function listExpandedCards(): ExpandedCardDefinition[] {
  return Object.values(EXPANDED_CARD_CATALOG);
}

/** 查詢擴充怪物專屬掉落卡片編號（僅供擴充模式使用，不改動原作掉落表）。 */
export function getExpandedMonsterCardDrop(monsterId: string): number | undefined {
  return EXPANDED_CARD_DROPS.find((entry) => entry.monsterId === monsterId)?.cardId;
}

/** 列出未綁定特定怪物掉落的泛用擴充卡片（供頭目隨機擴充卡池抽取）。 */
export function listExpandedGenericDropCards(): ExpandedCardDefinition[] {
  const dedicated = new Set(EXPANDED_CARD_DROPS.map((entry) => entry.cardId));
  return Object.values(EXPANDED_CARD_CATALOG).filter((card) => !dedicated.has(card.id));
}

/** 將共用立繪的卡片別名轉為素材識別碼，其餘卡片沿用原編號。 */
export function getCardArtworkId(cardId: number): number {
  return CARD_ART_ALIASES[cardId] ?? cardId;
}

/**
 * 解析卡片立繪路徑：
 * - 擴充卡片指向 `expansion/cards/<id>.png`（由 `public/` 提供）；
 * - 原作卡片維持既有 `cards/<artworkId>.png` 路徑不變。
 */
export function getCardArtworkPath(cardId: number): string {
  const expanded = EXPANDED_CARD_CATALOG[cardId];
  if (expanded) {
    return expanded.image ?? `expansion/cards/${cardId}.png`;
  }
  return `cards/${getCardArtworkId(cardId)}.png`;
}

/**
 * 將裝備欄位名稱正規化為卡片鑲嵌部位（對應 bundle UX）。
 * head_top / head_mid / head_low -> headgear
 * acc / acc1 / acc2 -> accessory
 */
export function normalizeCardSlot(gearSlot: string): CardCompoundSlot {
  if (gearSlot.startsWith('head')) return 'headgear';
  if (gearSlot === 'acc' || gearSlot === 'acc1' || gearSlot === 'acc2') return 'accessory';
  return gearSlot as CardCompoundSlot;
}

/** 檢查指定卡片能否鑲嵌到該裝備欄位 */
export function canCardFitGearSlot(cardOrId: number | CardDefinition, gearSlot: string): boolean {
  const card =
    typeof cardOrId === 'number'
      ? (CARD_CATALOG[cardOrId] ?? EXPANDED_CARD_CATALOG[cardOrId])
      : cardOrId;
  if (!card) return false;
  return card.compound === normalizeCardSlot(gearSlot);
}

/** 依部位篩選卡片，all 回傳完整目錄。 */
export function listCardsByFilter(filter: CardFilterSlot): CardDefinition[] {
  const all = Object.values(CARD_CATALOG);
  if (filter === 'all') return all;
  return all.filter((card) => card.compound === filter);
}

// 以同一種效果的一次標準觸發量為單位，將傷害、控場時間及回復比例換算成分數。
const PROC_UNIT: Readonly<Record<CardProc['kind'], number>> = {
  burst: 1.35, frost: 1600, shock: 600, heal: 0.05, shield: 0.1, haste: 0.22, refresh: 600,
};

/** 依單張卡片預期發動間隔估分，計入不同事件的觸發機會及冷卻空窗。 */
function scoreProc(proc: CardProc): number {
  // 以每秒命中兩次、擊殺一次、每兩秒受傷一次作為跨裝備比較基準。
  const eventSeconds = { OnHit: 0.5, OnKill: 1, OnHurt: 2 }[proc.event];
  const interval = proc.cooldownMs / 1000 + eventSeconds / proc.chance;
  return 120 * proc.value / PROC_UNIT[proc.kind] / interval;
}

/**
 * 依事件頻率、冷卻及職業權重估算單張卡片的裝備分數。
 * @param cardOrId 卡片 ID 或卡片定義
 * @param jobOrScaling 職業 ID（如 'swordsman'）或主軸（'melee' | 'ranged' | 'magic'）
 */
export function scoreCard(cardOrId: number | CardDefinition, jobOrScaling: string): number {
  const card =
    typeof cardOrId === 'number'
      ? (CARD_CATALOG[cardOrId] ?? EXPANDED_CARD_CATALOG[cardOrId])
      : cardOrId;
  if (!card) return 0;
  const scaling: CardJobScaling =
    jobOrScaling === 'melee' || jobOrScaling === 'ranged' || jobOrScaling === 'magic'
      ? jobOrScaling
      : (JOB_SCALING_BY_ID[jobOrScaling] ?? 'melee');
  const weights: Record<string, number> = {
    ...CARD_BASE_WEIGHTS,
    ...CARD_SCALING_WEIGHTS[scaling],
  };

  let raw = 0;
  for (const bonus of card.bonuses) {
    if (bonus.proc) raw += scoreProc(bonus.proc);
    if (bonus.trigger) raw += scoreTrigger(bonus.trigger, weights);
    for (const effect of bonus.effects) {
      if (effect.stat === 'pickupRadius') {
        raw += 40 * (effect.value / BASE_PICKUP_RADIUS);
      } else {
        raw += (weights[effect.stat] ?? 0) * effect.value;
      }
    }
  }
  return Math.max(0, Math.round(raw));
}

/** 計算一組裝備插槽內全部卡片的裝備分數加總 */
export function scoreCardSlots(
  slots: readonly (number | null)[],
  jobOrScaling: string,
): number {
  return slots.reduce<number>(
    (sum, cardId) => sum + (cardId !== null ? scoreCard(cardId, jobOrScaling) : 0),
    0,
  );
}

/** 更新操作中的卡片庫存副本，餘額不為正時移除該筆。 */
function addCardToStock(stock: Record<number, number>, cardId: number, delta: number): void {
  const next = (stock[cardId] ?? 0) + delta;
  if (next > 0) {
    stock[cardId] = next;
  } else {
    delete stock[cardId];
  }
}

/**
 * 免費鑲嵌卡片（若原插槽已有他卡，自動免費退回庫存，不耗費 Zeny）。
 */
export function socketCard(
  slots: readonly (number | null)[],
  stock: CardStockMap,
  slotIndex: number,
  cardId: number,
  gearSlot: string,
): CardSocketMutationResult {
  if (slotIndex < 0 || slotIndex >= slots.length) {
    return { changed: false, slots, stock: { ...stock }, removedCardId: null };
  }
  if (!canCardFitGearSlot(cardId, gearSlot)) {
    return { changed: false, slots, stock: { ...stock }, removedCardId: null };
  }
  const currentCardId = slots[slotIndex] ?? null;
  if (currentCardId === cardId) {
    return { changed: false, slots, stock: { ...stock }, removedCardId: null };
  }
  if ((stock[cardId] ?? 0) <= 0) {
    return { changed: false, slots, stock: { ...stock }, removedCardId: null };
  }

  const nextSlots = [...slots];
  const nextStock: Record<number, number> = { ...stock };
  if (currentCardId !== null) {
    addCardToStock(nextStock, currentCardId, 1);
  }
  addCardToStock(nextStock, cardId, -1);
  nextSlots[slotIndex] = cardId;

  return {
    changed: true,
    slots: nextSlots,
    stock: nextStock,
    removedCardId: currentCardId,
  };
}

/**
 * 免費拆除單一插槽卡片並退回庫存（對應 bundle Xu 的純函式版本）。
 */
export function unsocketCard(
  slots: readonly (number | null)[],
  stock: CardStockMap,
  slotIndex: number,
): CardSocketMutationResult {
  if (slotIndex < 0 || slotIndex >= slots.length) {
    return { changed: false, slots, stock: { ...stock }, removedCardId: null };
  }
  const existing = slots[slotIndex] ?? null;
  if (existing === null) {
    return { changed: false, slots, stock: { ...stock }, removedCardId: null };
  }
  const nextSlots = [...slots];
  const nextStock: Record<number, number> = { ...stock };
  nextSlots[slotIndex] = null;
  addCardToStock(nextStock, existing, 1);
  return {
    changed: true,
    slots: nextSlots,
    stock: nextStock,
    removedCardId: existing,
  };
}

/**
 * 免費拆除裝備上全部卡片並退回庫存（對應 bundle fy 的純函式版本）。
 */
export function stripAllCards(
  slots: readonly (number | null)[],
  stock: CardStockMap,
): CardStripResult {
  const nextSlots = [...slots];
  const nextStock: Record<number, number> = { ...stock };
  let removedCount = 0;
  for (let i = 0; i < nextSlots.length; i++) {
    const cardId = nextSlots[i];
    if (cardId !== null && cardId !== undefined) {
      nextSlots[i] = null;
      addCardToStock(nextStock, cardId, 1);
      removedCount++;
    }
  }
  return { removedCount, slots: nextSlots, stock: nextStock };
}

/**
 * 將舊裝備上的卡片免費轉移至新裝備的空插槽；
 * 無法相容或超出新裝備空位的卡片自動退回卡片庫存。
 */
export function transferCards(
  fromSlots: readonly (number | null)[],
  toSlots: readonly (number | null)[],
  stock: CardStockMap,
  toGearSlot: string,
): CardTransferResult {
  const nextFrom = [...fromSlots];
  const nextTo = [...toSlots];
  const nextStock: Record<number, number> = { ...stock };
  let movedCount = 0;
  let returnedToStockCount = 0;

  for (let i = 0; i < nextFrom.length; i++) {
    const cardId = nextFrom[i];
    if (cardId === null || cardId === undefined) continue;
    nextFrom[i] = null;

    const emptyIdx = nextTo.findIndex((slot) => slot === null);
    if (emptyIdx >= 0 && canCardFitGearSlot(cardId, toGearSlot)) {
      nextTo[emptyIdx] = cardId;
      movedCount++;
    } else {
      addCardToStock(nextStock, cardId, 1);
      returnedToStockCount++;
    }
  }

  return {
    movedCount,
    returnedToStockCount,
    fromSlots: nextFrom,
    toSlots: nextTo,
    stock: nextStock,
  };
}
