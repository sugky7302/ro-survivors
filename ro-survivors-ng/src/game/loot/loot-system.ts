/**
 * 戰利品掉落、裝備隨機生成、地面拾取吸附與收集系統。
 * 對齊 bundle：`Co.killEnemy`、`Co.updatePickups`、`Co.collect`、`QX`、`JX`、`Jb`、`WJ`。
 * 純 TypeScript，零 Angular / Three.js / DOM 依賴。
 */

import { rollExpeditionQuality } from '../progression/expedition-quality';
import { rollFieldGear } from './field-gear';
import { huntMobGearChance, huntPool, huntChance, huntGenericCards } from './hunt-drops';
import type { Hunt } from '../modes/expedition/hunt';
import { MonsterTier } from '../monsters/monster.constants';
import type { GearInstance } from '../inventory/account-stash';
import { getExpandedMonsterCardDrop, listExpandedGenericDropCards } from '../cards/card.rules';
import { calculateFinalDropMult, countTier3Modifiers } from '../difficulty/difficulty.rules';
import { TIER3_MODIFIER_MIN_STAGE_TIER } from '../difficulty/difficulty.catalog';
import type { DifficultyConfig } from '../difficulty/difficulty.types';
import {
  AFFIX_SLOTS_BY_RARITY, BASIC_ATTACK_SKILL_ID, DEFENSIVE_AFFIX_POOL, PRIMARY_AFFIXES,
} from '../items/rarity.catalog';
import { rollForgePilot } from '../equipment/forge.rules';
import { rollSlotDropAffixes, rollTieredSlotAffixes } from '../equipment/affix-slots.rules';
import { mayaWorldGear, MAYA_WORLD_LOOT_QUALITY } from './maya-world-loot';
import { SecondaryAffixStat, RarityIndex, type PrimaryAffixStat } from '../items/item-identifiers';
import {
  getBasicAttackAffixValue, getCardSlotCount, getEquipmentById, getOffensiveAffixPool, getLegacyDropAffixValue,
  isRelicItem,
} from '../equipment/equipment.rules';
import { ForgeQuality } from '../equipment/forge.constants';
import { rollGearEffects } from '../equipment/gear-effect-roll.rules';
import type { GearAffix } from '../equipment/equipment.types';
import type { ItemTier } from '../items/item-tier.types';
import { PET_CATALOG } from '../pets/pet.rules';
import { PET_EGG_DROP_CHANCE } from '../pets/pet.constants';
import { FESTIVAL_FRAGMENT_IDS } from '../inventory/inventory-options.catalog';
import { festivalLoot } from '../modes/festival';
import { resolveFestivalActivity } from '../stages/gameplay-registry';
import type { StageTier } from '../stages/stages.schema';

import {
  BOSS_GEAR_CHANCE_MAX, CARD_DROP_RATE_BOSS, CURSED_CHEST_CHANCE, CARD_DROP_RATE_MOB, CHEST_OPEN_RADIUS, ELITE_EXP_MULT,
  MEAT_BASE_HEAL, MEAT_PITY_INTERVAL_SEC, MEAT_STORY_PITY_INTERVAL_SEC, MOB_CHEST_DROP_CHANCE,
  MOB_MEAT_DROP_CHANCE, MOB_ZENY_DROP_CHANCE, PICKUP_COLLECT_RADIUS, PICKUP_MAGNET_SPEED, PICKUP_VACUUM_SPEED,
  QUALITY_EPIC, QUALITY_LEGENDARY, QUALITY_RARE, QUALITY_UNCOMMON, computeRarityWeights, gearDropRate,
} from '../combat/battle-constants';
import type { BattleGemIcon, BattlePickupState } from './pickup-state';
import type { BattleMapBounds } from '../runtime/battle-input';
import { BattlePickupKind } from '../events/loot';
import { MONSTER_CARD_DROPS } from './monster-drops.catalog';
import { getMonsterGearDrops } from './monster-drops.rules';
import { connectedWalkablePoints, hasWalkableLine, nearestWalkablePoint } from '@engine';
import type { RuntimeMonster } from '../spawning/wave-spawner';

const ROOM_MOB_ZENY_DROP_CHANCE = 0.15;

/** 場上可變拾取物實體 */
export interface RuntimePickup {
  readonly id: number;
  readonly kind: BattlePickupKind;
  x: number;
  y: number;
  value: number;
  gemIcon?: BattleGemIcon;
  readonly itemId?: number;
  readonly quality?: number;
  readonly jewelKey?: string;
  readonly ballIndex?: number;
  readonly cost?: number;
  /** 詛咒寶箱：先打倒守衛精英才能開，道具品質 +1。 */
  cursed?: boolean;
  /** 詛咒寶箱召喚出的守衛怪物 ID。尚未召喚時為 undefined。 */
  guardIds?: number[];
  magnetizing: boolean;
  petCarried?: boolean;
  vacuum: boolean;
  dead: boolean;
}

/** 輸出拾取物位置與搬運旗標，供畫面判斷飄浮高度。 */
export function toPublicPickupState(p: RuntimePickup): BattlePickupState {
  return {
    id: p.id,
    kind: p.kind,
    x: p.x,
    y: p.y,
    value: p.value,
    ...(p.gemIcon && { gemIcon: p.gemIcon }),
    itemId: p.ballIndex !== undefined ? FESTIVAL_FRAGMENT_IDS[p.ballIndex] : p.itemId,
    quality: p.quality,
    jewelKey: p.jewelKey,
    ballIndex: p.ballIndex,
    cost: p.cost,
    ...(p.cursed && { cursed: true }),
    magnetizing: p.magnetizing,
    ...(p.petCarried && { petCarried: true }),
  };
}

/** 原作 dropGem 依掉落時的經驗量選擇貼圖。 */
export function gemIconForValue(value: number): BattleGemIcon {
  if (value <= 2) return 'gem_blue';
  return value <= 10 ? 'gem_yellow' : 'gem_red';
}

export function isGemIcon(kind: unknown): kind is BattleGemIcon {
  return kind === 'gem_blue' || kind === 'gem_yellow' || kind === 'gem_red';
}

/** 原作 dropGem 在場上超過 350 件時，先合併 60 單位內的結晶，再考慮替換距玩家最遠的結晶。 */
function addGemToGround(
  pickups: RuntimePickup[], gem: RuntimePickup, playerX: number, playerY: number,
): boolean {
  // 祭壇不佔結晶的 350 件上限，否則祭壇會讓既有的固定種子樣本位移。
  if (pickups.length > 350 && pickups.length - pickups.filter(({ kind }) => kind === BattlePickupKind.Shrine).length > 350) {
    let nearest: RuntimePickup | undefined;
    let farthest: RuntimePickup | undefined;
    let nearestSq = 60 ** 2;
    let farthestSq = -1;
    for (const other of pickups) {
      if (other.dead || other.kind !== BattlePickupKind.Gem) continue;
      const toDropSq = (other.x - gem.x) ** 2 + (other.y - gem.y) ** 2;
      const toPlayerSq = (other.x - playerX) ** 2 + (other.y - playerY) ** 2;
      if (toDropSq < nearestSq) {
        nearest = other;
        nearestSq = toDropSq;
      }
      if (toPlayerSq > farthestSq) {
        farthest = other;
        farthestSq = toPlayerSq;
      }
    }
    if (nearest) {
      nearest.gemIcon ??= gemIconForValue(nearest.value);
      nearest.value += gem.value;
      return false;
    }
    if (farthest) {
      gem.value += farthest.value;
      farthest.dead = true;
    }
  }
  gem.gemIcon = gemIconForValue(gem.value);
  return true;
}

/** 依稀有度權重表隨機抽取品質等級 0..4（對齊 `Jb`） */
export function rollQualityIndex(
  minRarity: number,
  discovery: number,
  easyMode: boolean,
  rng: () => number,
): RarityIndex {
  const weights = computeRarityWeights(minRarity, discovery, easyMode);
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return Math.min(4, Math.max(0, minRarity)) as RarityIndex;
  let roll = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] ?? 0;
    if (roll < 0) return i as RarityIndex;
  }
  return Math.min(4, Math.max(0, minRarity)) as RarityIndex;
}

/** Tier 3 關卡裝備品質的基礎權重（對齊原作 `rollT3GearQuality` 的 `w`）。 */
const T3_GEAR_WEIGHTS: readonly number[] = [55, 25, 13, 6.6, 1.5, 0];
/** 簡易模式對較高階級的保留比例（對齊原作 `keep` 表）。 */
const T3_EASY_KEEP: readonly number[] = [1, 1, 1, 0.7, 0.33, 0.33];
/** 兩次以上 Tier 3 詞條時開啟聖物的基礎比例，依最低可掉落階級選用。 */
const T3_RELIC_SHARE: readonly number[] = [0.01, 0.02, 0.03];

/** 擲骰 1.4.0 的裝備品質。一般與 T3 使用各自的品質下限，鄰級權重最多為前一級的 90%。 */
export function rollStandaloneGearQuality(
  enemyFloor: RarityIndex, discovery: number, easy: boolean, t3: boolean, checks: number, rng: () => number,
): RarityIndex {
  const floor = easy ? enemyFloor : t3 ? enemyFloor + 1 : Math.max(1, enemyFloor);
  const raw = Math.max(0, discovery);
  const scaled = raw / (1 + raw);
  const weights = T3_GEAR_WEIGHTS.map((weight, rank) => rank >= floor ? weight * (1 + scaled) ** rank : 0);
  const takeFromLowerTiers = (amount: number) => {
    const available = weights.slice(0, RarityIndex.Legendary).reduce((sum, weight) => sum + weight, 0);
    if (available <= 0) return;
    const keep = Math.max(0.01, 1 - amount / available);
    for (let rank = 0; rank < RarityIndex.Legendary; rank++) weights[rank]! *= keep;
  };

  if (easy && enemyFloor === RarityIndex.Common) weights[RarityIndex.Common]! *= 0.5;
  if (!easy && t3) {
    weights[floor]! *= [1, 0.75, 0.9][enemyFloor] ?? 1;
    weights[1]! *= 0.385;
    weights[2]! *= 0.55;
    if (checks > 0) {
      const legendaryBonus = weights[RarityIndex.Legendary]! * 0.5 * checks;
      takeFromLowerTiers(legendaryBonus);
      weights[RarityIndex.Legendary]! += legendaryBonus;
      const relic = weights.reduce((sum, weight) => sum + weight, 0)
        * (T3_RELIC_SHARE[enemyFloor] ?? 0) * checks * (1 + 4 * scaled);
      takeFromLowerTiers(relic);
      weights[RarityIndex.Relic] = relic;
    }
  }
  if (easy) {
    const lost = weights.reduce((sum, weight, rank) => sum + weight * (1 - T3_EASY_KEEP[rank]!), 0);
    const kept = weights.slice(0, RarityIndex.Epic).reduce((sum, weight) => sum + weight, 0);
    const lift = kept > 0 ? 1 + lost / kept : 1;
    for (let rank = 0; rank < weights.length; rank++) {
      weights[rank]! *= rank < RarityIndex.Epic ? lift : T3_EASY_KEEP[rank]!;
    }
  }
  for (let rank = floor + 1; rank < weights.length; rank++) {
    weights[rank] = Math.min(weights[rank]!, 0.9 * weights[rank - 1]!);
  }
  let rolled = rng() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let rank = floor; rank < weights.length; rank++) {
    rolled -= weights[rank]!;
    if (rolled < 0) return rank as RarityIndex;
  }
  return floor as RarityIndex;
}

/**
 * Tier 3 關卡的裝備品質擲骰（對齊原作 `rollT3GearQuality`，上游 commit `f08d6acb`）。
 * 一般難度會壓低最低可掉落階級；每一個 Tier 3 詞條追加 50% 傳說權重；
 * 兩個以上詞條開放聖物，權重從現有總量中扣除，維持總權重不變。
 * 簡易模式不使用詞條加成，並把史詩與傳說的權重依比例讓給較低階級。
 */
export function rollT3GearQuality(
  minRarity: number,
  discovery: number,
  easyMode: boolean,
  checks: number,
  rng: () => number,
): RarityIndex {
  const minimum = Math.max(0, Math.min(RarityIndex.Relic, Math.trunc(minRarity)));
  const modifierChecks = easyMode ? 0 : Math.max(0, Math.trunc(checks));
  const raw = Math.max(0, discovery);
  const scaled = raw / (1 + raw);
  const weights = T3_GEAR_WEIGHTS.map((weight, tier) => (tier >= minimum ? weight * (1 + scaled) ** tier : 0));
  // 從最低階級往上扣除，讓新增的聖物權重來自既有總量。
  const take = (amount: number): void => {
    let remaining = amount;
    for (let tier = 0; tier < RarityIndex.Legendary && remaining > 0; tier++) {
      const cut = Math.min(weights[tier] ?? 0, remaining);
      weights[tier] = (weights[tier] ?? 0) - cut;
      remaining -= cut;
    }
  };
  if (!easyMode) {
    weights[minimum] = (weights[minimum] ?? 0) * (minimum >= 2 ? 0.9 : minimum === 1 ? 0.75 : 0.6);
  }
  if (modifierChecks > 0) {
    take((weights[RarityIndex.Legendary] ?? 0) * 0.5 * modifierChecks);
    weights[RarityIndex.Legendary] = (weights[RarityIndex.Legendary] ?? 0) * (1 + 0.5 * modifierChecks);
  }
  if (modifierChecks >= 2) {
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const relic = total * (T3_RELIC_SHARE[Math.min(minimum, 2)] ?? 0)
      * (modifierChecks - 1) * (1 + 4 * scaled);
    take(relic);
    weights[RarityIndex.Relic] = relic;
  }
  if (easyMode) {
    let lost = 0;
    let kept = 0;
    for (let tier = 0; tier < weights.length; tier++) {
      const keep = T3_EASY_KEEP[tier] ?? 1;
      if (keep < 1) lost += (weights[tier] ?? 0) * (1 - keep);
      else kept += weights[tier] ?? 0;
    }
    if (lost > 0 && kept > 0) {
      const lift = (kept + lost) / kept;
      for (let tier = 0; tier < weights.length; tier++) {
        const keep = T3_EASY_KEEP[tier] ?? 1;
        weights[tier] = (weights[tier] ?? 0) * (keep < 1 ? keep : lift);
      }
    }
  }
  let pick = rng() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let tier = 0; tier < weights.length; tier++) {
    pick -= weights[tier] ?? 0;
    if (pick < 0) return tier as RarityIndex;
  }
  return minimum as RarityIndex;
}

/** 保留舊池的候選順序、擲骰次數與數值。 */
function rollLegacyDropAffixes(itemId: number, quality: RarityIndex, tier: ItemTier, rng: () => number): GearAffix[] {
  const slots = AFFIX_SLOTS_BY_RARITY[quality] ?? [];
  const affixes: GearAffix[] = [];
  const primaryPool = Object.keys(PRIMARY_AFFIXES) as PrimaryAffixStat[];
  const offensivePool = getOffensiveAffixPool(itemId);

  for (const slotKind of slots) {
    if (slotKind === 1 || slotKind === 2) {
      if (primaryPool.length > 0) {
        const idx = Math.floor(rng() * primaryPool.length);
        const stat = primaryPool.splice(idx, 1)[0]!;
        affixes.push({ stat, value: getLegacyDropAffixValue(stat, tier) });
      }
    } else {
      const pool = slotKind === 3 ? offensivePool : DEFENSIVE_AFFIX_POOL;
      const stat = pool[Math.floor(rng() * pool.length)] ?? SecondaryAffixStat.Hp;
      affixes.push({ stat, value: getLegacyDropAffixValue(stat, tier) });
    }
  }

  return affixes;
}

/** 依品質與關卡階級產生完整裝備。指定固定品質時允許粗糙，並依底材限制最高品質。 */
export function rollDroppedGearInstance(params: {
  readonly uid: string;
  readonly itemId: number;
  readonly quality: number;
  readonly tier: StageTier;
  readonly itemLevel: number;
  readonly fieldBase?: 1 | 2 | 3;
  readonly discovery?: number;
  readonly fixedQuality?: boolean;
  readonly affixPoolRules?: 1 | 2;
  readonly skillLevelAffixRules?: 1;
  /** 新局使用 T1～T7 詞綴階級；舊續玩與舊重播不帶此旗標。 */
  readonly affixTierRules?: 1;
  /** 新掉落才帶裝備效果；舊續玩與舊重播沒有旗標。 */
  readonly gearEffectRules?: 1 | 2;
  readonly rng: () => number;
}): GearInstance {
  const minQuality = params.fixedQuality ? ForgeQuality.Poor : RarityIndex.Common;
  const maxQuality = params.fixedQuality && !isRelicItem(params.itemId) ? RarityIndex.Legendary : RarityIndex.Relic;
  const quality = Math.max(minQuality, Math.min(maxQuality, Math.round(params.quality)));
  if (params.fieldBase) {
    return rollFieldGear(params.uid, params.itemId, quality, params.fieldBase, params.itemLevel,
      params.discovery ?? 0, params.rng);
  }
  const pilot = rollForgePilot({
    uid: params.uid, itemId: params.itemId, quality, cards: [],
    refine: 0, ilvl: params.itemLevel, tier: params.tier,
  }, params.rng, params.fixedQuality);
  if (pilot) return pilot;
  const itemTier: ItemTier = params.tier;
  // 舊制部位池的最低品質是普通。粗糙與普通都沒有隨機詞綴。
  const affixQuality = Math.max(RarityIndex.Common, quality) as RarityIndex;
  // 只有九部位池（版本 2）搭配新旗標時才使用 T1～T7 詞綴階級；
  // 版本 1 與舊旗標一律維持原數值，確保舊續玩與舊重播的亂數序列不變。
  const tieredPool = params.affixPoolRules === 2 && params.affixTierRules === 1;
  const affixes = params.affixPoolRules
    ? (tieredPool
      ? rollTieredSlotAffixes(params.itemId, affixQuality, itemTier, params.rng,
        params.skillLevelAffixRules, 2)
      : rollSlotDropAffixes(params.itemId, affixQuality, itemTier, params.rng,
        params.skillLevelAffixRules, params.affixPoolRules))
    : rollLegacyDropAffixes(params.itemId, affixQuality, itemTier, params.rng);

  // 舊版全裝備的傳說額外詞綴沿用普攻。新版由部位池選擇。
  if (params.affixPoolRules !== 2 && quality >= QUALITY_LEGENDARY) {
    affixes.push({
      stat: BASIC_ATTACK_SKILL_ID,
      value: getBasicAttackAffixValue(itemTier),
    });
  }

  const cardSlotCount = getCardSlotCount(params.itemId, quality);
  // 只有新局掉落帶裝備效果；舊紀錄與舊重播不消耗亂數，序列完全不變。
  const gearEffects = params.gearEffectRules ? rollGearEffects(quality, params.rng) : [];

  return {
    uid: params.uid,
    itemId: params.itemId,
    quality,
    ...(gearEffects.length > 0 ? { gearEffects } : {}),
    affixes,
    cards: Array.from({ length: cardSlotCount }, () => null),
    refine: 0,
    ilvl: params.itemLevel,
    tier: itemTier,
    ...(params.affixPoolRules && { affixPoolRules: params.affixPoolRules }),
  };
}

/** 計算一次擊殺的掉落物所需的關卡、怪物與玩家狀態。 */
export interface MonsterDropInput {
  /** 房間制只調整普通怪金幣機率。菁英與頭目仍保證掉落。 */
  readonly roomTrial?: true;
  readonly hunt?: Hunt;
  readonly stageId?: string;
  readonly monster: RuntimeMonster;
  readonly ground?: {
    readonly bounds: BattleMapBounds;
    readonly playerX: number;
    readonly playerY: number;
    readonly pickups: RuntimePickup[];
  };
  readonly difficulty: DifficultyConfig;
  readonly stageTier: StageTier;
  readonly isStory: boolean;
  /** 詛咒寶箱守衛：死亡不再掉寶箱，避免守衛→寶箱→守衛無限循環。 */
  readonly noChest?: boolean;
  readonly isSeason: boolean;
  /** 裝備效果提供的額外尋寶倍率（例如獵人的直覺）。 */
  readonly lootBonus?: number;
  /** 是否為競技場模式（對齊 `!!this.script.arena`） */
  readonly isArena?: boolean;
  /** 該頭目所屬 group 是否仍有其他存活頭目（對齊 `r.length > 0`） */
  readonly hasAliveGroupSibling?: boolean;
  /** 本局／帳號已擁有或已掉落之寵物 ID 集合（對齊 `this.noEgg`，命中掉落後自動加入） */
  readonly noEgg?: Set<string>;
  readonly elapsedSec: number;
  readonly lastMeatAtSec: number;
  readonly playerHp: number;
  readonly playerMaxHp: number;
  readonly discovery: number;
  readonly extraGemChance: number;
  readonly potionDropMult: number;
  readonly zenyMult: number;
  readonly fieldTable?: 1 | 2 | 3 | 4;
  readonly exploration?: number;
  /** 是否啟用擴充內容（預設 false；開啟時 Mini／MVP 頭目額外以原作頭目掉卡率平均抽 1 次擴充卡片）。 */
  readonly expandedContent?: boolean;
  /** 缺少或為 false 時沿用原作的高難度飽和規則（首領必掉）。 */
  readonly bossLootRules?: boolean;
  /** 套用 1.4.0 的單機掉落表、機率及品質權重。 */
  readonly standaloneBalanceRules?: boolean;
  /** 擴充遭遇使用 1.4.0 新增裝備資料。 */
  readonly expansionGearRules?: boolean;
  readonly rng: () => number;
  nextPickupId(): number;
}

export interface MonsterDropResult {
  readonly pickups: RuntimePickup[];
  readonly droppedMeat: boolean;
}

/** 共用實際擲骰與收益量測的裝備機率。首領用整組機率決定是否掉落，再按單件權重選一件。 */
export function gearRollChances(
  gearTable: readonly { readonly id: number; readonly rate: number }[],
  { hunt, standaloneBalanceRules, bossLootRules }: Pick<MonsterDropInput, 'hunt' | 'standaloneBalanceRules' | 'bossLootRules'>,
  isBoss: boolean, lootFactor: number, dropMult: number,
) {
  const rollRate = (hunt ? hunt.rewards.gear * lootFactor : dropMult) * (standaloneBalanceRules && !isBoss ? 2 : 1);
  const rates = gearTable.map((entry) => {
    if (hunt && !isBoss) return huntMobGearChance(entry.rate, hunt.rewards, lootFactor);
    const def = getEquipmentById(entry.id);
    const isWeaponOrMagic = Boolean(def?.base?.atk || def?.base?.matk);
    return Math.min(1, gearDropRate(entry.rate, isBoss, isWeaponOrMagic) * rollRate);
  });
  // 每輪首領裝備最多有 90% 機率掉一件。舊續玩與舊重播沿用逐件擲骰。
  const bossChance = isBoss && bossLootRules !== false
    ? Math.min(BOSS_GEAR_CHANCE_MAX, 1 - rates.reduce((miss, rate) => miss * (1 - rate), 1))
    : 0;
  return { rates, bossChance };
}

/** 計算怪物死亡後的全部地面掉落物（對齊 `Co.killEnemy`） */
export function rollMonsterDeathDrops(input: MonsterDropInput): MonsterDropResult {
  const { monster, difficulty, stageTier, rng } = input;
  const pickups: RuntimePickup[] = [];
  let droppedMeat = false;

  const isBoss = monster.tier === MonsterTier.Mini || monster.tier === MonsterTier.Mvp;
  const isMvp = monster.tier === MonsterTier.Mvp;
  const easyMode = difficulty.easy === 1;
  const lootFactor = 1 + Math.max(0, input.lootBonus ?? 0);
  const dropMult = (input.hunt?.rewards.base ?? calculateFinalDropMult(difficulty)) * lootFactor;
  const ground = input.ground;
  const isWalkable = ground?.bounds.isWalkable;
  let reachable: ((x: number, y: number) => boolean) | undefined;

  const pushPickup = (
    kind: BattlePickupKind,
    dx: number,
    dy: number,
    value: number,
    extra: Partial<Pick<RuntimePickup, 'itemId' | 'quality' | 'jewelKey' | 'ballIndex'>> = {},
  ): void => {
    const pickup: RuntimePickup = {
      id: input.nextPickupId(),
      kind,
      x: monster.x + dx,
      y: monster.y + dy,
      value,
      itemId: extra.itemId,
      quality: extra.quality,
      jewelKey: extra.jewelKey,
      ballIndex: extra.ballIndex,
      magnetizing: false,
      vacuum: false,
      dead: false,
    };
    if (kind === BattlePickupKind.Chest && !input.isStory && rng() < CURSED_CHEST_CHANCE) pickup.cursed = true;
    if (kind === BattlePickupKind.Gem) {
      if (ground && !addGemToGround(ground.pickups, pickup, ground.playerX, ground.playerY)) return;
      pickup.gemIcon ??= gemIconForValue(value);
    }
    if (ground && isWalkable && (kind === BattlePickupKind.Gem || kind === BattlePickupKind.Chest)
      && !hasWalkableLine(isWalkable, ground.playerX, ground.playerY, pickup.x, pickup.y)) {
      reachable ??= connectedWalkablePoints(
        isWalkable, ground.bounds.width, ground.bounds.height, ground.playerX, ground.playerY,
      );
      const point = nearestWalkablePoint(reachable, ground.bounds.width, ground.bounds.height, pickup.x, pickup.y);
      pickup.x = point.x;
      pickup.y = point.y;
    }
    pickups.push(pickup);
    ground?.pickups.push(pickup);
  };

  // 原作 `l`（`main-B5fPZH1M.js` `@634510`）：故事模式、同組仍有存活頭目或競技場模式時不掉卡／蛋／裝／寶石
  const suppressSpecialLoot =
    input.stageId === 'ant_nest' || input.isStory || Boolean(input.hasAliveGroupSibling) || Boolean(input.isArena);
  const seasonalLoot = input.isSeason ? festivalLoot : undefined;
  // 蟻地獄只有蟻后會掉裝備，且一律是最高品質的專屬獎勵。
  if (input.stageId === 'ant_nest' && monster.defId === 'maya') {
    pushPickup('gear', 0, 14, 0, { itemId: mayaWorldGear(rng), quality: MAYA_WORLD_LOOT_QUALITY });
  }

  // 1. 卡片掉落（JX：`soul_linker-JI7_ZzFw.js` `@2742427` `JX={boss:.01,mob:.001}`；`main-B5fPZH1M.js` `@635568` `kl.boss`）
  const hunt = input.hunt;
  if (hunt && (hunt.selection.stageId !== input.stageId || input.isSeason)) {
    throw new Error('掉落入口與狩獵快照不符。');
  }
  const pool = hunt && !suppressSpecialLoot
    ? huntPool(hunt.selection.entryId, monster.defId, !!input.expandedContent, hunt.selection.version) : undefined;
  const cardId = pool ? pool.cardId :
    MONSTER_CARD_DROPS[monster.defId] ??
    (input.expandedContent ? getExpandedMonsterCardDrop(monster.defId) : undefined);
  const cardEligible = !input.fieldTable || !isBoss || input.fieldTable >= (isMvp ? 3 : 2);
  if (cardEligible && cardId && !suppressSpecialLoot) {
    const cardRate = pool?.card && hunt
      ? huntChance(pool.card, hunt.rewards, easyMode, isBoss, lootFactor)
      : (isBoss ? CARD_DROP_RATE_BOSS : CARD_DROP_RATE_MOB) * dropMult
      * (input.standaloneBalanceRules && easyMode ? 0.5 : 1);
    if (!(isBoss && easyMode) && rng() < cardRate) {
      pushPickup('card', -14, 4, 0, { itemId: cardId, quality: QUALITY_EPIC });
    }
  }

  // 新狩獵從頭目額外卡池排除區域卡。舊局保留六張卡的順序，停用擴充時不消耗亂數。
  if (cardEligible && input.expandedContent && isBoss && !suppressSpecialLoot && !easyMode) {
    const expandedCards = pool ? huntGenericCards() : listExpandedGenericDropCards().sort((a, b) => a.id - b.id);
    if (expandedCards.length > 0 && rng() < CARD_DROP_RATE_BOSS * dropMult) {
      const picked = expandedCards[Math.floor(rng() * expandedCards.length)]!;
      pushPickup('card', 14, -4, 0, { itemId: picked.id, quality: QUALITY_EPIC });
    }
  }

  // 單機元宵節依原作保留蛇王蛋的掉落例外。
  // 苔燈菇分走魔菇的出場名額，兩者也共用同一個寵物蛋來源及去重條件。
  const petDropSource = monster.defId === 'moss_lantern' ? 'spore' : monster.defId;
  const petDef = PET_CATALOG.find((p) => p.id === petDropSource);
  const allowsPetEgg = petDef && (seasonalLoot
    ? input.stageId === 'snow_festival' ? petDef.id === 'garm' && isMvp
      : seasonalLoot.allowsEgg(petDef.id, Boolean(resolveFestivalActivity(input.stageId)?.rare))
    : !petDef.secret);
  if (
    petDef &&
    !petDef.from &&
    allowsPetEgg &&
    !suppressSpecialLoot &&
    !input.noEgg?.has(petDef.id)
  ) {
    const eggRate = petDef.id === 'alice' ? 0.01 : (isBoss ? PET_EGG_DROP_CHANCE.boss : PET_EGG_DROP_CHANCE.mob) * dropMult;
    if (rng() < eggRate) {
      input.noEgg?.add(petDef.id);
      pushPickup('egg', 14, 4, 0, { itemId: petDef.egg, quality: QUALITY_EPIC });
    }
  }

  // 每個首領按資料表指定次數獨立擲裝備。
  const lootRolls = isBoss ? Math.max(1, monster.def.lootRolls ?? 1) : 1;

  // 3. 裝備掉落（QX + qi）。Tier 3 關卡改用專屬品質擲骰（上游 `f08d6acb`）。
  if (!suppressSpecialLoot) {
    const t3Loot = stageTier >= TIER3_MODIFIER_MIN_STAGE_TIER;
    // 品質表依啟用數開放聖物。裝備掉率的倍率只在下方套用一次。
    const t3Checks = t3Loot ? hunt?.selection.modifiers.length ?? countTier3Modifiers(difficulty) : 0;
    const gearTable = pool?.equipment ?? getMonsterGearDrops(
      monster.defId, input.standaloneBalanceRules, input.expandedContent && input.expansionGearRules,
    );
    const minQuality = isMvp ? QUALITY_RARE : isBoss ? QUALITY_UNCOMMON : 0;
    const { rates, bossChance } = gearRollChances(gearTable, input, isBoss, lootFactor, dropMult);
    const dropGear = (entry: { readonly id: number }): void => {
      const quality = input.fieldTable ? rollExpeditionQuality(input.discovery, easyMode, rng, minQuality)
        : input.standaloneBalanceRules
        ? rollStandaloneGearQuality(minQuality, input.discovery, easyMode, t3Loot, t3Checks, rng)
        : t3Loot
        ? rollT3GearQuality(minQuality, input.discovery, easyMode, t3Checks, rng)
        : rollQualityIndex(minQuality, input.discovery, easyMode, rng);
      pushPickup('gear', (rng() - 0.5) * 70, 10 + rng() * 20, 0, {
        itemId: entry.id,
        quality,
      });
    };
    for (let roll = 0; roll < lootRolls; roll++) {
      if (isBoss && input.bossLootRules !== false) {
        if (rng() >= bossChance) continue;
        // 依各件機率加權挑一件，維持原本「不同首領偏好的掉落」分布。
        const total = rates.reduce((sum, rate) => sum + rate, 0);
        let pick = rng() * total;
        const chosen = gearTable.find((entry, index) => {
          pick -= rates[index] ?? 0;
          return pick < 0;
        }) ?? gearTable[0];
        if (chosen) dropGear(chosen);
        continue;
      }
      for (const [index, entry] of gearTable.entries()) {
        if (rng() < rates[index]!) {
          dropGear(entry);
          if (isBoss) break;
        }
      }
    }
  }

  // 保留舊存檔的顏色索引，結算直接發放同色碎片。
  if (seasonalLoot && input.stageId === 'louyang' && !suppressSpecialLoot) {
    const ballIndex = seasonalLoot.ballForDefeat(monster.defId);
    if (ballIndex !== undefined) pushPickup('ball', 0, 10, ballIndex, { ballIndex });
  }

  // 6. 經驗寶石、肉塊、Zeny 與寶箱
  if (isBoss) {
    const perGem = Math.ceil(monster.def.exp / 12);
    for (let i = 0; i < 12; i++) {
      pushPickup('gem', (rng() - 0.5) * 120, (rng() - 0.5) * 80, perGem);
    }
    pushPickup('meat', -10, 6, MEAT_BASE_HEAL * 2);
    droppedMeat = true;
    const bossZeny = Math.max(1, Math.round(monster.exp * 0.6 * input.zenyMult));
    pushPickup('zeny', 20, -10, bossZeny);
  } else {
    const mobGemExp = monster.def.exp * monster.gemMult;
    const baseGem = Math.max(1, Math.round(mobGemExp * (monster.elite ? ELITE_EXP_MULT : 1)));
    pushPickup('gem', 0, 0, baseGem);

    if (input.extraGemChance > 0 && rng() < input.extraGemChance) {
      pushPickup('gem', 12, 6, Math.max(1, Math.round(mobGemExp)));
    }

    if (monster.elite) {
      if (!input.noChest) pushPickup('chest', 0, 6, 0);
      pushPickup('meat', -14, 4, MEAT_BASE_HEAL);
      droppedMeat = true;
      const eliteZeny = Math.max(1, Math.round((15 + monster.exp * 3) * input.zenyMult));
      pushPickup('zeny', 16, -8, eliteZeny);
    } else {
      const zenyChance = input.roomTrial ? ROOM_MOB_ZENY_DROP_CHANCE : MOB_ZENY_DROP_CHANCE;
      if (rng() < zenyChance) {
        const mobZeny = Math.max(1, Math.round((1 + Math.ceil(monster.exp / 2)) * input.zenyMult));
        pushPickup('zeny', -8, 4, mobZeny);
      }
      if (!input.isStory && !input.noChest && rng() < MOB_CHEST_DROP_CHANCE * (1 + (input.exploration ?? 0))) {
        pushPickup('chest', 0, 6, 0);
      }
      const pityInterval = input.isStory ? MEAT_STORY_PITY_INTERVAL_SEC : MEAT_PITY_INTERVAL_SEC;
      const pityTriggered =
        input.elapsedSec - input.lastMeatAtSec > pityInterval &&
        input.playerHp < input.playerMaxHp * 0.4;
      const meatChance = MOB_MEAT_DROP_CHANCE * input.potionDropMult * (input.isStory ? 3 : 1);
      if (pityTriggered || rng() < meatChance) {
        pushPickup('meat', 10, 0, MEAT_BASE_HEAL);
        droppedMeat = true;
      }
    }
  }

  // 原作 spreadAroundChest：精英寶箱留在原位，其他掉落物沿圓周排開。
  if (monster.elite) {
    const chest = pickups.find(({ kind }) => kind === BattlePickupKind.Chest);
    if (chest) {
      const nearby = pickups.filter((pickup) => !pickup.dead && pickup !== chest);
      const startAngle = rng() * Math.PI * 2;
      nearby.forEach((pickup, index) => {
        const angle = startAngle + (index / nearby.length) * Math.PI * 2;
        const radius = 58 + rng() * 14;
        const x = chest.x + Math.cos(angle) * radius;
        const y = chest.y + Math.sin(angle) * radius;
        if (isWalkable && !isWalkable(x, y)) return;
        pickup.x = x;
        pickup.y = y;
      });
    }
  }
  return { pickups, droppedMeat };
}

/** 提供同一模擬步的玩家位置與吸附資格。開箱時由呼叫端重新檢查餘額和戰鬥階段。 */
export interface PickupUpdateHost {
  readonly dtSec: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly pickupRadius: number;
  readonly canAffordChest: boolean;
  readonly canOpenChestNow: boolean;
  /** 每塊肉分別判定，因為前一塊肉可能已回滿 HP。省略時使用舊規則。 */
  canCollectMeat?(): boolean;
  onCollectPickup(pickup: RuntimePickup): void;
  onTryOpenChest(pickup: RuntimePickup): boolean;
  /** 詛咒祭壇固定不動，玩家走近才開啟選單。省略時祭壇不會有反應。 */
  onTouchAltar?(pickup: RuntimePickup): boolean;
}

/** 推進拾取物吸附與接觸收集（對齊 `Co.updatePickups`） */
export function updatePickups(pickups: RuntimePickup[], host: PickupUpdateHost): void {
  const radiusSq = host.pickupRadius * host.pickupRadius;
  const chestOpenSq = CHEST_OPEN_RADIUS * CHEST_OPEN_RADIUS;
  const targetY = host.playerY - 20;

  for (const p of pickups) {
    if (p.dead || p.petCarried) continue;
    const checkMeat = p.kind === BattlePickupKind.Meat ? host.canCollectMeat : undefined;
    if (checkMeat?.() === false) {
      p.magnetizing = false;
      continue;
    }
    const dx = host.playerX - p.x;
    const dy = targetY - p.y;
    const distSq = dx * dx + dy * dy;

    if (p.kind === BattlePickupKind.Shrine) {
      if (distSq < chestOpenSq && host.canOpenChestNow) host.onTouchAltar?.(p);
      continue;
    }

    if (p.kind === BattlePickupKind.Chest) {
      if (!p.vacuum && host.canOpenChestNow && host.canAffordChest && distSq < radiusSq) p.vacuum = true;
      if (p.vacuum) {
        if (distSq < 30 ** 2) {
          p.vacuum = false;
        } else {
          const dist = Math.sqrt(distSq);
          const step = Math.min(dist - 24, PICKUP_VACUUM_SPEED * host.dtSec);
          p.x += (dx / dist) * step;
          p.y += (dy / dist) * step;
        }
      }
      p.magnetizing = p.vacuum;
      if (distSq < chestOpenSq && host.canOpenChestNow) {
        if (host.onTryOpenChest(p)) {
          p.dead = true;
        }
      }
      continue;
    }

    // 原作 `updateDrop`（`@640376`）：寶石吸附距離為 `pickupRadius * kM`（`kM = 3.5`），吸附速度 600（全圖吸取 1100）
    const effectiveRadiusSq = p.kind === BattlePickupKind.Jewel ? radiusSq * 3.5 * 3.5 : radiusSq;
    // 肉在滿 HP 時留在原位。若勝利寬限已安排全圖吸附，受傷後可繼續吸附。
    if (!p.magnetizing && (distSq < effectiveRadiusSq || (checkMeat && p.vacuum))) {
      p.magnetizing = true;
    }

    if (p.magnetizing) {
      const dist = Math.sqrt(distSq) || 1;
      const baseSpeed = p.kind === BattlePickupKind.Jewel ? 600 : PICKUP_MAGNET_SPEED;
      const speed = p.vacuum ? PICKUP_VACUUM_SPEED : baseSpeed;
      const step = Math.min(dist, speed * host.dtSec);
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;

      if (dist - step < PICKUP_COLLECT_RADIUS) {
        p.dead = true;
        host.onCollectPickup(p);
      }
    }
  }
}
