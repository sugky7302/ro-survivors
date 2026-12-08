/**
 * 戰利品掉落、裝備隨機生成、地面拾取吸附與收集系統。
 * 對齊 bundle：`Co.killEnemy`、`Co.updatePickups`、`Co.collect`、`QX`、`JX`、`Jb`、`WJ`。
 * 純 TypeScript，零 Angular / Three.js / DOM 依賴。
 */

import { MonsterTier } from '@entities/monster';
import type { GearInstance } from '@entities/account-stash';
import { getExpandedMonsterCardDrop, listExpandedGenericDropCards } from '@entities/card';
import { calculateFinalDropMult, type DifficultyConfig } from '@entities/difficulty';
import {
  AFFIX_SLOTS_BY_RARITY,
  rollForgePilot,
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
  type GearAffix,
  type ItemTier,
  type PrimaryAffixStat,
  type RarityIndex,
} from '@entities/item';
import {
  JEWEL_EASY_MODE_DROP_CHANCE,
  JEWEL_FIXED_STATS,
  JEWEL_MIN_ITEM_TIER,
  formatJewelKey,
  type JewelQuality,
} from '@entities/jewel';
import { FESTIVAL_SNAKE_PET_ID, PET_CATALOG, PET_EGG_DROP_CHANCE } from '@entities/pet';
import { festivalBallForDefeat } from '@entities/run-session';
import { PYRAMID_GEAR_SOURCES, type StageTier } from '@entities/stage';

import {
  CARD_DROP_RATE_BOSS,
  CARD_DROP_RATE_MOB,
  CHEST_OPEN_RADIUS,
  ELITE_EXP_MULT,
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
import { type BattleGemIcon, type BattleMapBounds, BattlePickupKind, type BattlePickupState } from './battle-state';
import { MONSTER_CARD_DROPS, MONSTER_GEAR_DROPS } from './data/battle-tables.data';
import { connectedWalkablePoints, hasWalkableLine, nearestWalkablePoint } from './nearest-walkable';
import type { RuntimeMonster } from './wave-spawner';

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
    itemId: p.itemId,
    quality: p.quality,
    jewelKey: p.jewelKey,
    ballIndex: p.ballIndex,
    cost: p.cost,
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
  if (pickups.length > 350) {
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
  const pilot = rollForgePilot({
    uid: params.uid, itemId: params.itemId, quality: clampedQuality, cards: [],
    refine: 0, ilvl: params.itemLevel, tier: params.tier,
  }, params.rng);
  if (pilot) return pilot;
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
      const flat = stat === 'hp' || stat === 'armor';
      const scale = flat ? 1 : 100;
      const value = Math.max(1, Math.round(base * tierMult * scale + 1e-9)) / scale;
      affixes.push({ stat, value });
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

/** 計算一次擊殺的掉落物所需的關卡、怪物與玩家狀態。 */
export interface MonsterDropInput {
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

  const isBoss = monster.tier === MonsterTier.Mini || monster.tier === MonsterTier.Mvp;
  const isMvp = monster.tier === MonsterTier.Mvp;
  const easyMode = difficulty.easy === 1;
  const dropMult = calculateFinalDropMult(difficulty);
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
    input.isStory || Boolean(input.hasAliveGroupSibling) || Boolean(input.isArena);

  // 1. 卡片掉落（JX：`soul_linker-JI7_ZzFw.js` `@2742427` `JX={boss:.01,mob:.001}`；`main-B5fPZH1M.js` `@635568` `kl.boss`）
  const cardId =
    MONSTER_CARD_DROPS[monster.defId] ??
    (input.expandedContent ? getExpandedMonsterCardDrop(monster.defId) : undefined);
  if (cardId && !suppressSpecialLoot && !(input.isSeason && isBoss)) {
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

  // 單機元宵節依原作保留蛇王蛋的掉落例外。
  const petDef = PET_CATALOG.find((p) => p.id === monster.defId);
  const festivalSnake = input.stageId === 'louyang' && input.isSeason && petDef?.id === FESTIVAL_SNAKE_PET_ID;
  if (
    petDef &&
    !petDef.from &&
    (!petDef.secret || festivalSnake) &&
    !suppressSpecialLoot &&
    (!input.isSeason || festivalSnake) &&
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
    const gearTable = MONSTER_GEAR_DROPS[PYRAMID_GEAR_SOURCES[monster.defId] ?? monster.defId] ?? [];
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

  // 原作 seasonBall 在元宵節擊敗指定頭目時發放對應球色。
  if (input.isSeason && !suppressSpecialLoot) {
    const ballIndex = festivalBallForDefeat(monster.defId);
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
  onCollectPickup(pickup: RuntimePickup): void;
  onTryOpenChest(pickup: RuntimePickup): boolean;
}

/** 推進拾取物吸附與接觸收集（對齊 `Co.updatePickups`） */
export function updatePickups(pickups: RuntimePickup[], host: PickupUpdateHost): void {
  const radiusSq = host.pickupRadius * host.pickupRadius;
  const chestOpenSq = CHEST_OPEN_RADIUS * CHEST_OPEN_RADIUS;
  const targetY = host.playerY - 20;

  for (const p of pickups) {
    if (p.dead || p.petCarried) continue;
    const dx = host.playerX - p.x;
    const dy = targetY - p.y;
    const distSq = dx * dx + dy * dy;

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
    if (!p.magnetizing && distSq < effectiveRadiusSq) {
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
