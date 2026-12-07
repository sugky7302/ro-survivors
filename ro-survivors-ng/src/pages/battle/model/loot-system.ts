/**
 * 戰利品掉落、裝備隨機生成、地面拾取吸附與收集系統。
 * 對齊 bundle：`Co.killEnemy`、`Co.updatePickups`、`Co.collect`、`QX`、`JX`、`Jb`、`WJ`。
 * 純 TypeScript，零 Angular / Three.js / DOM 依賴。
 */

import type { GearInstance } from '@entities/account-stash';
import { getExpandedMonsterCardDrop, listExpandedGenericDropCards } from '@entities/card';
import type { DifficultyConfig } from '@entities/difficulty';
import { calculateFinalDropMult } from '@entities/difficulty';
import {
  AFFIX_SLOTS_BY_RARITY,
  BASIC_ATTACK_SKILL_ID,
  DEFENSIVE_AFFIX_POOL,
  PRIMARY_AFFIXES,
  PRIMARY_AFFIX_BASE_VALUE,
  SECONDARY_AFFIXES,
  getBasicAttackAffixValue,
  getCardSlotCount,
  getEquipmentById,
  getOffensiveAffixPool,
  getTierDefinition,
} from '@entities/item';
import type { GearAffix, ItemTier, PrimaryAffixStat, RarityIndex } from '@entities/item';
import {
  JEWEL_EASY_MODE_DROP_CHANCE,
  JEWEL_FIXED_STATS,
  JEWEL_MIN_ITEM_TIER,
  formatJewelKey,
  type JewelQuality,
} from '@entities/jewel';
import { PET_CATALOG, PET_EGG_DROP_CHANCE } from '@entities/pet';
import type { StageTier } from '@entities/stage';

import {
  CARD_DROP_RATE_BOSS,
  CARD_DROP_RATE_MOB,
  CHEST_OPEN_RADIUS,
  ELITE_EXP_MULT,
  FESTIVAL_BALL_DROP_CHANCE,
  MEAT_BASE_HEAL,
  MEAT_PITY_INTERVAL_SEC,
  MEAT_STORY_PITY_INTERVAL_SEC,
  MOB_CHEST_DROP_CHANCE,
  MOB_MEAT_DROP_CHANCE,
  MOB_ZENY_DROP_CHANCE,
  PICKUP_COLLECT_RADIUS,
  PICKUP_MAGNET_SPEED,
  PICKUP_VACUUM_SPEED,
  QUALITY_EPIC,
  QUALITY_LEGENDARY,
  QUALITY_RARE,
  QUALITY_UNCOMMON,
  computeRarityWeights,
  gearDropRate,
} from './battle-constants';
import type { BattlePickupKind, BattlePickupState } from './battle-state';
import { MONSTER_CARD_DROPS, MONSTER_GEAR_DROPS } from './data/battle-tables.data';
import type { RuntimeMonster } from './wave-spawner';

/** 場上可變拾取物實體 */
export interface RuntimePickup {
  readonly id: number;
  readonly kind: BattlePickupKind;
  x: number;
  y: number;
  readonly value: number;
  readonly itemId?: number;
  readonly quality?: number;
  readonly jewelKey?: string;
  readonly ballIndex?: number;
  readonly cost?: number;
  magnetizing: boolean;
  vacuum: boolean;
  dead: boolean;
}

export function toPublicPickupState(p: RuntimePickup): BattlePickupState {
  return {
    id: p.id,
    kind: p.kind,
    x: p.x,
    y: p.y,
    value: p.value,
    itemId: p.itemId,
    quality: p.quality,
    jewelKey: p.jewelKey,
    ballIndex: p.ballIndex,
    cost: p.cost,
    magnetizing: p.magnetizing,
  };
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

/** 依品質與關卡階級產生完整 GearInstance（對齊 `WJ`） */
export function rollDroppedGearInstance(params: {
  readonly uid: string;
  readonly itemId: number;
  readonly quality: number;
  readonly tier: StageTier;
  readonly itemLevel: number;
  readonly rng: () => number;
}): GearInstance {
  const clampedQuality = Math.max(0, Math.min(QUALITY_LEGENDARY, Math.round(params.quality))) as RarityIndex;
  const itemTier: ItemTier = params.tier;
  const tierMult = getTierDefinition(itemTier).mult;
  const slots = AFFIX_SLOTS_BY_RARITY[clampedQuality] ?? [];
  const affixes: GearAffix[] = [];
  const primaryPool = Object.keys(PRIMARY_AFFIXES) as PrimaryAffixStat[];
  const offensivePool = getOffensiveAffixPool(params.itemId);

  for (const slotKind of slots) {
    if (slotKind === 1 || slotKind === 2) {
      if (primaryPool.length > 0) {
        const idx = Math.floor(params.rng() * primaryPool.length);
        const stat = primaryPool.splice(idx, 1)[0]!;
        affixes.push({ stat, value: PRIMARY_AFFIX_BASE_VALUE * tierMult });
      }
    } else {
      const pool = slotKind === 3 ? offensivePool : DEFENSIVE_AFFIX_POOL;
      const stat = pool[Math.floor(params.rng() * pool.length)] ?? 'maxHp';
      const secondary = SECONDARY_AFFIXES[stat];
      const base = secondary?.base ?? 0.05;
      affixes.push({ stat, value: Number((base * tierMult).toFixed(3)) });
    }
  }

  // 傳說（quality >= 4）額外附帶基礎普攻／技能詞綴
  if (clampedQuality >= QUALITY_LEGENDARY) {
    affixes.push({
      stat: BASIC_ATTACK_SKILL_ID,
      value: getBasicAttackAffixValue(itemTier),
    });
  }

  const cardSlotCount = getCardSlotCount(params.itemId, clampedQuality);

  return {
    uid: params.uid,
    itemId: params.itemId,
    quality: clampedQuality,
    affixes,
    cards: Array.from({ length: cardSlotCount }, () => null),
    refine: 0,
    ilvl: params.itemLevel,
    tier: itemTier,
  };
}

export interface MonsterDropInput {
  readonly monster: RuntimeMonster;
  readonly difficulty: DifficultyConfig;
  readonly stageTier: StageTier;
  readonly isStory: boolean;
  readonly isSeason: boolean;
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
  /** 是否啟用擴充內容（預設 false；開啟時 Mini／MVP 頭目額外以原作頭目掉卡率平均抽 1 次擴充卡片）。 */
  readonly expandedContent?: boolean;
  readonly rng: () => number;
  nextPickupId(): number;
}

export interface MonsterDropResult {
  readonly pickups: RuntimePickup[];
  readonly droppedMeat: boolean;
}

/** 計算怪物死亡後的全部地面掉落物（對齊 `Co.killEnemy`） */
export function rollMonsterDeathDrops(input: MonsterDropInput): MonsterDropResult {
  const { monster, difficulty, stageTier, rng } = input;
  const pickups: RuntimePickup[] = [];
  let droppedMeat = false;

  const isBoss = monster.tier === 'mini' || monster.tier === 'mvp';
  const isMvp = monster.tier === 'mvp';
  const easyMode = difficulty.easy === 1;
  const dropMult = calculateFinalDropMult(difficulty);

  const pushPickup = (
    kind: BattlePickupKind,
    dx: number,
    dy: number,
    value: number,
    extra: Partial<Pick<RuntimePickup, 'itemId' | 'quality' | 'jewelKey' | 'ballIndex'>> = {},
  ): void => {
    pickups.push({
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
    });
  };

  // 原作 `l`（`main-B5fPZH1M.js` `@634510`）：故事模式、同組仍有存活頭目或競技場模式時不掉卡／蛋／裝／寶石
  const suppressSpecialLoot =
    input.isStory || Boolean(input.hasAliveGroupSibling) || Boolean(input.isArena);

  // 1. 卡片掉落（JX：`soul_linker-JI7_ZzFw.js` `@2742427` `JX={boss:.01,mob:.001}`；`main-B5fPZH1M.js` `@635568` `kl.boss`）
  const cardId =
    MONSTER_CARD_DROPS[monster.defId] ??
    (input.expandedContent ? getExpandedMonsterCardDrop(monster.defId) : undefined);
  if (cardId && !suppressSpecialLoot) {
    const cardRate = (isBoss ? CARD_DROP_RATE_BOSS : CARD_DROP_RATE_MOB) * dropMult;
    if (!(isBoss && easyMode) && rng() < cardRate) {
      pushPickup('card', -14, 4, 0, { itemId: cardId, quality: QUALITY_EPIC });
    }
  }

  // 1b. 擴充內容頭目額外卡片掉落：Mini／MVP 擊倒時額外以相同頭目掉卡率平均抽無專屬怪物的 6 張 E2 擴充卡片（非擴充模式完全不抽、不耗 RNG）
  if (input.expandedContent && isBoss && !suppressSpecialLoot && !easyMode) {
    const expandedCards = listExpandedGenericDropCards().sort((a, b) => a.id - b.id);
    if (expandedCards.length > 0 && rng() < CARD_DROP_RATE_BOSS * dropMult) {
      const picked = expandedCards[Math.floor(rng() * expandedCards.length)]!;
      pushPickup('card', 14, -4, 0, { itemId: picked.id, quality: QUALITY_EPIC });
    }
  }

  // 2. 寵物蛋掉落（對齊 `main-B5fPZH1M.js` `@634964`：`h&&!h.from&&!h.secret&&!l&&!season&&!noEgg.has(h.id)&&ge()<un(!!boss)*c`）
  const petDef = PET_CATALOG.find((p) => p.id === monster.defId);
  if (
    petDef &&
    !petDef.from &&
    !petDef.secret &&
    !suppressSpecialLoot &&
    !input.isSeason &&
    !input.noEgg?.has(petDef.id)
  ) {
    const eggRate = (isBoss ? PET_EGG_DROP_CHANCE.boss : PET_EGG_DROP_CHANCE.mob) * dropMult;
    if (rng() < eggRate) {
      input.noEgg?.add(petDef.id);
      pushPickup('egg', 14, 4, 0, { itemId: petDef.egg, quality: QUALITY_EPIC });
    }
  }

  // 原作 main @636136 先完成所有裝備輪，再逐輪擲綠寶石。
  const lootRolls = isBoss ? Math.max(1, monster.def.lootRolls ?? 1) : 1;

  // 3. 裝備掉落（QX + qi）
  if (!suppressSpecialLoot) {
    const gearTable = MONSTER_GEAR_DROPS[monster.defId] ?? [];
    const minQuality = isMvp ? QUALITY_RARE : isBoss ? QUALITY_UNCOMMON : 0;
    for (let roll = 0; roll < lootRolls; roll++) {
      for (const entry of gearTable) {
        const def = getEquipmentById(entry.id);
        const isWeaponOrMagic = Boolean(def?.base?.atk || def?.base?.matk);
        const chance = gearDropRate(entry.rate, isBoss, isWeaponOrMagic) * dropMult;
        if (rng() < chance) {
          const quality = rollQualityIndex(minQuality, input.discovery, easyMode, rng);
          pushPickup('gear', (rng() - 0.5) * 70, 10 + rng() * 20, 0, {
            itemId: entry.id,
            quality,
          });
          if (isBoss) break;
        }
      }
    }
  }

  // 4. Tier 3 綠寶石掉落（每個頭目與小頭目，對齊 `main-B5fPZH1M.js` `dropJewel` `@639434`：`m_ = 1`、`Kl = 0.33`、`L5 = 3`、`fw.g`）
  if (!suppressSpecialLoot && isBoss && stageTier >= JEWEL_MIN_ITEM_TIER) {
    for (let roll = 0; roll < lootRolls; roll++) {
      const jewelChance = easyMode ? JEWEL_EASY_MODE_DROP_CHANCE : 1;
      if (rng() < jewelChance) {
        const statRoll = rng();
        const minQuality = isMvp ? QUALITY_RARE : QUALITY_UNCOMMON;
        const quality = Math.min(QUALITY_LEGENDARY, rollQualityIndex(minQuality, input.discovery, easyMode, rng)) as JewelQuality;
        const greenStats = JEWEL_FIXED_STATS.g;
        const stat = greenStats[Math.min(greenStats.length - 1, Math.floor(statRoll * greenStats.length))] ?? 'str';
        const jewelKey = formatJewelKey({ color: 'g', what: stat, quality });
        const offsetX = (((statRoll * 7) % 1) - 0.5) * 60;
        pushPickup('jewel', offsetX, -10, 2, { jewelKey, quality });
      }
    }
  }

  // 5. 節慶球掉落（季節關卡）
  if (input.isSeason && rng() < FESTIVAL_BALL_DROP_CHANCE * (isBoss ? 8 : 1)) {
    const ballIndex = Math.floor(rng() * 7);
    pushPickup('ball', 0, -16, ballIndex, { ballIndex });
  }

  // 6. 經驗寶石、肉塊、Zeny 與寶箱
  if (isBoss) {
    const perGem = Math.max(1, Math.ceil(monster.exp / 12));
    for (let i = 0; i < 12; i++) {
      pushPickup('gem', (rng() - 0.5) * 120, (rng() - 0.5) * 80, perGem);
    }
    pushPickup('meat', -10, 6, MEAT_BASE_HEAL * 2);
    droppedMeat = true;
    const bossZeny = Math.max(1, Math.round(monster.exp * 0.6 * input.zenyMult));
    pushPickup('zeny', 20, -10, bossZeny);
  } else {
    const baseGem = Math.max(1, Math.round(monster.exp * monster.gemMult * (monster.elite ? ELITE_EXP_MULT : 1)));
    pushPickup('gem', 0, 0, baseGem);

    if (input.extraGemChance > 0 && rng() < input.extraGemChance) {
      pushPickup('gem', 12, 6, Math.max(1, Math.round(monster.exp * monster.gemMult)));
    }

    if (monster.elite) {
      pushPickup('chest', 0, 6, 0);
      pushPickup('meat', -14, 4, MEAT_BASE_HEAL);
      droppedMeat = true;
      const eliteZeny = Math.max(1, Math.round((15 + monster.exp * 3) * input.zenyMult));
      pushPickup('zeny', 16, -8, eliteZeny);
    } else {
      if (rng() < MOB_ZENY_DROP_CHANCE) {
        const mobZeny = Math.max(1, Math.round((1 + Math.ceil(monster.exp / 2)) * input.zenyMult));
        pushPickup('zeny', -8, 4, mobZeny);
      }
      if (!input.isStory && rng() < MOB_CHEST_DROP_CHANCE) {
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

  return { pickups, droppedMeat };
}

export interface PickupUpdateHost {
  readonly dtSec: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly pickupRadius: number;
  readonly canAffordChest: boolean;
  readonly canOpenChestNow: boolean;
  onCollectPickup(pickup: RuntimePickup): void;
  onTryOpenChest(pickup: RuntimePickup): boolean;
}

/** 推進拾取物吸附與接觸收集（對齊 `Co.updatePickups`） */
export function updatePickups(pickups: RuntimePickup[], host: PickupUpdateHost): void {
  const radiusSq = host.pickupRadius * host.pickupRadius;
  const chestOpenSq = CHEST_OPEN_RADIUS * CHEST_OPEN_RADIUS;

  for (const p of pickups) {
    if (p.dead) continue;
    const dx = host.playerX - p.x;
    const dy = host.playerY - p.y;
    const distSq = dx * dx + dy * dy;

    if (p.kind === 'chest') {
      if (!p.vacuum && host.canAffordChest && distSq < radiusSq) {
        p.vacuum = true;
        p.magnetizing = true;
      }
      if (p.vacuum && distSq > 1) {
        const dist = Math.sqrt(distSq);
        const step = Math.min(dist, PICKUP_MAGNET_SPEED * host.dtSec);
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
      if (distSq < chestOpenSq && host.canOpenChestNow) {
        if (host.onTryOpenChest(p)) {
          p.dead = true;
        }
      }
      continue;
    }

    // 原作 `updateDrop`（`@640376`）：寶石吸附距離為 `pickupRadius * kM`（`kM = 3.5`），吸附速度 600（全圖吸取 1100）
    const effectiveRadiusSq = p.kind === 'jewel' ? radiusSq * 3.5 * 3.5 : radiusSq;
    if (!p.magnetizing && distSq < effectiveRadiusSq) {
      p.magnetizing = true;
    }

    if (p.magnetizing) {
      const dist = Math.sqrt(distSq) || 1;
      const baseSpeed = p.kind === 'jewel' ? 600 : PICKUP_MAGNET_SPEED;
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
