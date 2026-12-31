import { describe, expect, it } from 'vitest';

import { prepareHunt, restoreHunt } from '../modes/expedition/hunt';
import { getWorldEntryForStage } from '../stages/world-map.catalog';
import { applyHuntLevel, HuntLevel } from '../difficulty';
import { huntChance, huntGenericCards, huntPool, listHuntSources } from './hunt-drops';
import schema from './monster-drops.schema';
import drops from './data/monster-drops.data.json';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import {
  AFFIX_SLOTS_BY_RARITY, BASIC_ATTACK_SKILL_ID, DEFENSIVE_AFFIX_POOL, ITEM_TIERS, PRIMARY_AFFIXES,
} from '../items/rarity.catalog';
import { getOffensiveAffixPool } from '../equipment/equipment.rules';
import { RarityIndex } from '../items/item-identifiers';
import type { GearAffix } from '../equipment/equipment.types';
import { getMonster } from '../monsters/monsters.rules';
import type { MonsterTier } from '../monsters/monster.constants';

import { CARD_DROP_RATE_BOSS, CARD_DROP_RATE_MOB } from '../combat/battle-constants';
import { createMulberry32 } from '@engine';
import { MONSTER_CARD_DROPS, MONSTER_GEAR_DROPS } from './monster-drops.catalog';
import {
  rollDroppedGearInstance, rollMonsterDeathDrops, rollStandaloneGearQuality, rollT3GearQuality, updatePickups,
  type PickupUpdateHost, type RuntimePickup,
} from './loot-system';
import type { RuntimeMonster } from '../spawning/wave-spawner';

describe('1.4.0 單機掉落', () => {
  it('一般難度依怪物類別提高品質下限，只有 T3 挑戰能掉聖物', () => {
    const roll = rollStandaloneGearQuality;
    expect(roll(RarityIndex.Common, 0, false, false, 0, () => 0)).toBe(RarityIndex.Uncommon);
    expect(roll(RarityIndex.Common, 0, true, false, 0, () => 0)).toBe(RarityIndex.Common);
    expect(roll(RarityIndex.Uncommon, 0, false, true, 0, () => 0)).toBe(RarityIndex.Rare);
    expect(roll(RarityIndex.Rare, 0, false, true, 0, () => 0)).toBe(RarityIndex.Epic);
    expect(roll(RarityIndex.Common, 0, false, true, 1, () => 0.999)).toBe(RarityIndex.Relic);
    expect(roll(RarityIndex.Common, 0, true, true, 4, () => 0.999)).toBe(RarityIndex.Legendary);
  });

  it.each(['orc_hero', 'baphomet'])('%s 的新版裝備在 90%% 邊界依第 315 批規則擲骰', (id) => {
    const enemy = monster(id, 'mvp');
    const difficulty = { ...DEFAULT_DIFFICULTY, count: 3.5, damage: 1.75, hp: 2.5, speed: 1.75, events: 2.5 };
    const gear = (draw: number, expandedContent = true, expansionGearRules = true) => rolls({
      monster: enemy, difficulty, expandedContent, expansionGearRules, bossLootRules: true,
      standaloneBalanceRules: true, rng: () => draw,
    }).pickups.filter(({ kind }) => kind === 'gear');
    expect(gear(0.899)).toHaveLength(1);
    expect(gear(0.9)).toHaveLength(0);
    expect(gear(0.899, true, false)).toHaveLength(0);
    expect(gear(0.899, false)).toHaveLength(0);
  });

  it('只有新版擊殺掉落表包含新增武器', () => {
    const enemy = monster('drainliar', 'normal');
    const dropped = (standaloneBalanceRules: boolean) => rolls({
      monster: enemy, standaloneBalanceRules, rng: () => 0,
    }).pickups.filter(({ kind }) => kind === 'gear').map(({ itemId }) => itemId);
    expect(dropped(true)).toContain(1803);
    expect(dropped(false)).not.toContain(1803);
  });
});

/** 建立只含掉落判定所需資料的測試魔物。 */
function monster(defId: string, tier: MonsterTier): RuntimeMonster {
  return {
    id: 1,
    defId,
    def: { id: defId, name: defId, level: 1, hp: 100, speed: 1, damage: 1, exp: 100, radius: 12, tier },
    tier,
    elite: false,
    isT3Unit: false,
    x: 100,
    y: 100,
    hp: 100,
    maxHp: 100,
    exp: 100,
    gemMult: 1,
    radius: 12,
  } as unknown as RuntimeMonster;
}

/** 在固定玩家狀態下測試擊殺的掉落物。 */
function rolls(overrides: Partial<Parameters<typeof rollMonsterDeathDrops>[0]> = {}) {
  return rollMonsterDeathDrops({
    monster: monster('poring', 'mvp'),
    difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1,
    isStory: false,
    isSeason: false,
    elapsedSec: 0,
    lastMeatAtSec: 0,
    playerHp: 100,
    playerMaxHp: 100,
    discovery: 0,
    extraGemChance: 0,
    potionDropMult: 1,
    zenyMult: 1,
    rng: () => 0.5,
    nextPickupId: () => 1,
    ...overrides,
  });
}

it('房間制普通怪金幣機率為 15%，一般遠征仍為 22%，兩種模式維持同一面額', () => {
  const mob = monster('poring', 'normal');
  const trial = { monster: mob, roomTrial: true } as const;
  expect(rolls({ ...trial, rng: () => 0.14999 }).pickups)
    .toContainEqual(expect.objectContaining({ kind: 'zeny', value: 51 }));
  expect(rolls({ ...trial, rng: () => 0.15 }).pickups.some(p => p.kind === 'zeny')).toBe(false);
  expect(rolls({ monster: mob, rng: () => 0.21999 }).pickups)
    .toContainEqual(expect.objectContaining({ kind: 'zeny', value: 51 }));
  expect(rolls({ monster: mob, rng: () => 0.22 }).pickups.some(p => p.kind === 'zeny')).toBe(false);
});

it('房間制的菁英、頭目都保證掉落金幣，保留金額加成與菁英的局內經驗倍率', () => {
  const input = { roomTrial: true, zenyMult: 2, rng: () => 0.99 } as const;
  const elite = rolls({ ...input, monster: { ...monster('zombie', 'normal'), elite: true } });
  expect(elite.pickups).toContainEqual(expect.objectContaining({ kind: 'zeny', value: 630 }));
  expect(elite.pickups).toContainEqual(expect.objectContaining({ kind: 'gem', value: 500 }));
  const boss = rolls({ ...input, monster: monster('mastering', 'mvp') });
  expect(boss.pickups).toContainEqual(expect.objectContaining({ kind: 'zeny', value: 120 }));
});

it('卡崙蛋僅由雪夜祭卡崙掉落，已取得的蛋不再掉落', () => {
  const input = { stageId: 'snow_festival', isSeason: true, monster: monster('garm', 'mvp'), rng: () => 0 };
  expect(rolls(input).pickups).toEqual(expect.arrayContaining([
    expect.objectContaining({ kind: 'egg', itemId: 9150 }), expect.objectContaining({ kind: 'card', itemId: 94324 }),
  ]));
  for (const override of [{ stageId: 'louyang' }, { noEgg: new Set(['garm']) }, { monster: monster('garm_baby', 'normal') }]) {
    expect(rolls({ ...input, ...override }).pickups.some(p => p.kind === 'egg')).toBe(false);
  }
});

it.each(['spore', 'moss_lantern'])('%s 沿用魔菇蛋及同一個寵物去重鍵', id => {
  const noEgg = new Set<string>();
  const input = { stageId: 'payon', monster: monster(id, 'normal'), rng: () => 0, noEgg };
  const eggs = (result: ReturnType<typeof rolls>) => result.pickups.filter(pickup => pickup.kind === 'egg');
  expect(eggs(rolls(input))).toMatchObject([{ itemId: 9012 }]);
  expect(noEgg).toEqual(new Set(['spore']));
  expect(eggs(rolls({ ...input, monster: monster(id === 'spore' ? 'moss_lantern' : 'spore', 'normal') }))).toEqual([]);
});

const cardId = MONSTER_CARD_DROPS['poring']!;

describe('舊制掉落詞條下限', () => {
  it.each(ITEM_TIERS)('T$tier 的各品質可用詞條都能擲出正值', ({ tier }) => {
    const itemId = 2357;
    for (const quality of Object.values(RarityIndex)) {
      const observed = new Set<string>();
      const slots = AFFIX_SLOTS_BY_RARITY[quality];
      for (let draw = 0; draw < 60; draw++) {
        const gear = rollDroppedGearInstance({ uid: 'minimum', itemId, quality, tier, itemLevel: 1, rng: () => draw / 60 });
        const affixes = gear.affixes as readonly GearAffix[];
        expect(affixes).toHaveLength(slots.length + (quality >= RarityIndex.Legendary ? 1 : 0));
        for (const { stat, value } of affixes) {
          expect(value).toBeGreaterThan(0);
          observed.add(stat);
        }
      }
      const expected = [
        ...(slots.some((slot) => slot <= 2) ? Object.keys(PRIMARY_AFFIXES) : []),
        ...(slots.includes(3) ? getOffensiveAffixPool(itemId) : []),
        ...(slots.includes(4) ? DEFENSIVE_AFFIX_POOL : []),
        ...(quality >= RarityIndex.Legendary ? [BASIC_ATTACK_SKILL_ID] : []),
      ];
      expect(observed).toEqual(new Set(expected));
    }
  });
});

describe('rollMonsterDeathDrops 卡片掉落（原作 Co.killEnemy）', () => {
  it('MVP 以 boss 機率掉落專屬卡片（固定 RNG 小於機率）', () => {
    const res = rolls({ rng: () => CARD_DROP_RATE_BOSS * 0.5 });
    expect(res.pickups.filter((p) => p.kind === 'card')).toHaveLength(1);
    expect(res.pickups.find((p) => p.kind === 'card')).toMatchObject({ itemId: cardId });
  });

  it('MVP 在 RNG 大於機率時不掉卡', () => {
    const res = rolls({ rng: () => 0.5 });
    expect(res.pickups.filter((p) => p.kind === 'card')).toHaveLength(0);
  });

  it('一般怪物（非 boss）不會以 boss 機率掉 MVP 專屬卡片', () => {
    const normal = rolls({
      monster: monster('poring', 'normal'),
      rng: () => CARD_DROP_RATE_BOSS * 0.5, // 0.005：小於 boss 率但大於 mob 率
    });
    expect(normal.pickups.filter((p) => p.kind === 'card')).toHaveLength(0);
  });

  it('一般怪物以 mob 機率掉自己的卡片', () => {
    const normal = rolls({
      monster: monster('poring', 'normal'),
      rng: () => CARD_DROP_RATE_MOB * 0.5,
    });
    expect(normal.pickups.filter((p) => p.kind === 'card')).toHaveLength(1);
    expect(normal.pickups.find((p) => p.kind === 'card')).toMatchObject({ itemId: cardId });
  });

  it('easy 難度 boss 不掉卡（原作 boss && easy → 0）', () => {
    const res = rolls({
      difficulty: { ...DEFAULT_DIFFICULTY, easy: 1 },
      rng: () => 0,
    });
    expect(res.pickups.filter((p) => p.kind === 'card')).toHaveLength(0);
  });
});

it.each([
  ['mummy', 'zombie'], ['ancient_mummy', 'skel_soldier'], ['isis', 'orc_skeleton'],
  ['matyr', 'baby_desert_wolf'], ['mimic', 'skel_archer'],
])('金字塔的 %s 沿用 %s 的裝備與掉落機率', (pyramidId, originalId) => {
  const loot = (id: string, chance: number) => rolls({
    monster: monster(id, 'normal'), rng: () => chance, expandedContent: true,
  }).pickups;
  for (const chance of [0, 0.01, 0.1, 0.4, 0.75, 0.99]) {
    const gear = (id: string) => loot(id, chance).filter(({ kind }) => kind === 'gear').map(({ itemId }) => itemId);
    expect(gear(pyramidId)).toEqual(gear(originalId));
    expect(loot(pyramidId, chance).some(({ kind }) => kind === 'card')).toBe(false);
  }
});

describe('頭目裝備擲骰輪數', () => {
  it('王座 Goblin King 有三次裝備判定，每輪最多一件，三輪均不掉寶石', () => {
    const def = getMonster('goblin_king_t')!;
    const boss = { ...monster(def.id, def.tier), def };
    const { pickups } = rolls({ monster: boss, stageTier: 3, rng: createMulberry32(28) });
    // 首領整組裝備只擲一次並以 90% 為上限，每輪仍最多一件；實際品項由加權抽選決定。
    const table = MONSTER_GEAR_DROPS[def.id]!.map((entry) => entry.id);
    const gear = pickups.filter((pickup) => pickup.kind === 'gear').map((pickup) => pickup.itemId);
    expect(gear).toHaveLength(3);
    for (const id of gear) expect(table).toContain(id);
    expect(pickups.filter((pickup) => pickup.kind === 'jewel')).toHaveLength(0);
    expect(pickups.filter((pickup) => pickup.kind === 'gem')).toHaveLength(12);
  });

  it('三輪頭目在 Tier 2 仍擲三輪裝備，競技場則抑制指定掉落', () => {
    const def = getMonster('goblin_king_t')!;
    const boss = { ...monster(def.id, def.tier), def };
    const local = rolls({ monster: boss, stageTier: 2, rng: createMulberry32(28) });
    expect(local.pickups.filter((pickup) => pickup.kind === 'gear')).toHaveLength(3);
    expect(local.pickups.filter((pickup) => pickup.kind === 'jewel')).toHaveLength(0);

    const arena = rolls({ monster: boss, isArena: true, stageTier: 3, rng: createMulberry32(28) });
    expect(arena.pickups.map((pickup) => pickup.kind)).toEqual([...Array(12).fill('gem'), 'meat', 'zeny']);
  });

  it('未設定 lootRolls 的頭目保留單輪裝備判定且無寶石', () => {
    const def = getMonster('goblin_king')!;
    const boss = { ...monster(def.id, def.tier), def };
    const { pickups } = rolls({ monster: boss, stageTier: 3, rng: createMulberry32(28) });
    expect(pickups.filter(pickup => ['gear', 'jewel'].includes(pickup.kind))).toEqual([]);
  });
});

describe('原作經驗結晶與木寶箱', () => {
  it.each([
    ['一般怪物', false, 'normal', 0.00249, true],
    ['機率上限', false, 'normal', 0.0025, false],
    ['故事一般怪物', true, 'normal', 0, false],
    ['故事精英', true, 'normal', 0.99, true],
    ['頭目', false, 'mini', 0, false],
  ] as const)('%s 的寶箱掉落條件', (name, isStory, tier, chance, expected) => {
    const target = { ...monster('poring', tier), elite: name === '故事精英' };
    const { pickups } = rolls({ monster: target, isStory, rng: () => chance });
    expect(pickups.filter(({ kind }) => kind === 'chest')).toEqual(
      expected ? [expect.objectContaining({ x: 100, y: 106 })] : [],
    );
    if (target.elite) {
      const gem = pickups.find(({ kind }) => kind === 'gem')!;
      expect(gem.value).toBe(500);
      expect(Math.hypot(gem.x - 100, gem.y - 106)).toBeCloseTo(58 + chance * 14);
    }
  });

  it.each([
    [0.014, 1, 'gem_blue'],
    [0.02, 2, 'gem_blue'],
    [0.03, 3, 'gem_yellow'],
    [0.10, 10, 'gem_yellow'],
    [0.11, 11, 'gem_red'],
  ] as const)('依經驗倍率 %s 取整並套用結晶貼圖', (gemMult, value, gemIcon) => {
    const target = { ...monster('poring', 'normal'), gemMult };
    expect(rolls({ monster: target, extraGemChance: 1 }).pickups).toMatchObject([
      { kind: 'gem', x: 100, y: 100, value, gemIcon },
      { kind: 'gem', x: 112, y: 106, value, gemIcon },
    ]);
  });

  it('場上超過 350 件時，保留附近結晶原本的顏色並累加經驗', () => {
    const near: RuntimePickup = {
      id: 1, kind: 'gem', x: 101, y: 100, value: 1, gemIcon: 'gem_blue',
      magnetizing: false, vacuum: false, dead: false,
    };
    const pickups = [
      near,
      ...Array.from({ length: 350 }, (_, index): RuntimePickup => ({
        ...near, id: index + 2, kind: 'zeny',
      })),
    ];
    const result = rolls({
      monster: monster('poring', 'normal'),
      ground: { bounds: { width: 400, height: 400, spawnX: 200, spawnY: 200 }, playerX: 200, playerY: 200, pickups },
    });
    expect(result.pickups).toEqual([]);
    expect(near.value).toBe(101);
    expect(near.gemIcon).toBe('gem_blue');
  });
});

describe('updatePickups 拾取範圍與寶石吸附加成（原作 updateDrop @640376）', () => {
  const PLAYER = 1200;
  const RADIUS = 50;

  function pickup(kind: RuntimePickup['kind'], offsetX: number): RuntimePickup {
    return { id: 1, kind, x: PLAYER + offsetX, y: PLAYER - 20, value: 10, magnetizing: false, vacuum: false, dead: false };
  }

  function run(p: RuntimePickup): RuntimePickup[] {
    const collected: RuntimePickup[] = [];
    const host: PickupUpdateHost = {
      dtSec: 1 / 30,
      playerX: PLAYER,
      playerY: PLAYER,
      pickupRadius: RADIUS,
      canAffordChest: true,
      canOpenChestNow: true,
      onCollectPickup: (c) => collected.push(c),
      onTryOpenChest: () => false,
    };
    updatePickups([p], host);
    return collected;
  }

  it('拾取範圍內的 zeny 開始吸附並在靠近時收集', () => {
    const p = pickup('zeny', 30);
    expect(run(p)).toEqual([p]);
    expect(p.dead).toBe(true);
  });

  it('拾取範圍外的 zeny 不吸附也不收集', () => {
    const p = pickup('zeny', 100);
    expect(run(p)).toEqual([]);
    expect(p.magnetizing).toBe(false);
    expect(p.x).toBe(PLAYER + 100);
  });

  it('滿 HP 暫停勝利寬限的肉吸附，受傷後從原位恢復', () => {
    const meat = { ...pickup('meat', 100), magnetizing: true, vacuum: true };
    let injured = false;
    const collected: RuntimePickup[] = [];
    const host: PickupUpdateHost = {
      dtSec: 0.1, playerX: PLAYER, playerY: PLAYER, pickupRadius: RADIUS,
      canAffordChest: true, canOpenChestNow: true,
      canCollectMeat: () => injured,
      onCollectPickup: (drop) => collected.push(drop),
      onTryOpenChest: () => false,
    };
    updatePickups([meat], host);
    expect(meat).toMatchObject({ x: PLAYER + 100, magnetizing: false, dead: false });
    expect(collected).toEqual([]);

    injured = true;
    updatePickups([meat], host);
    expect(collected).toEqual([meat]);
    expect(meat.dead).toBe(true);
  });

  it('寶石的吸附距離是拾取範圍的 3.5 倍', () => {
    const inside = pickup('jewel', RADIUS * 3.5 - 5);
    run(inside);
    expect(inside.magnetizing).toBe(true);

    const outside = pickup('jewel', RADIUS * 3.5 + 5);
    run(outside);
    expect(outside.magnetizing).toBe(false);
  });
});

describe('Tier 3 裝備品質擲骰（上游 f08d6acb）', () => {
  /** 以固定種子統計各品質出現次數。 */
  function distribution(overrides: { minRarity?: number; discovery?: number; easy?: boolean; checks?: number } = {}) {
    const { minRarity = 0, discovery = 0, easy = false, checks = 0 } = overrides;
    const counts = new Array(6).fill(0);
    const rng = createMulberry32(20261209);
    for (let i = 0; i < 4000; i++) counts[rollT3GearQuality(minRarity, discovery, easy, checks, rng)]!++;
    return counts;
  }

  it('沒有詞條時不會出現低於最低可掉落階級的品質，也不產生聖物', () => {
    // 一般怪物最低為普通，一般難度把該階級權重壓到 0.6 倍但仍會出現。
    const normal = distribution();
    expect(normal[0]).toBeGreaterThan(0);
    expect(normal[5]).toBe(0);
    // 小頭目最低為優秀、MVP 最低為稀有；更低階級完全不計權重。
    const mini = distribution({ minRarity: 1 });
    expect(mini[0]).toBe(0);
    expect(mini[5]).toBe(0);
    const boss = distribution({ minRarity: 2 });
    expect(boss[0] + boss[1]).toBe(0);
    expect(boss[5]).toBe(0);
  });

  it('兩個以上 Tier 3 詞條才會出現聖物，且詞條越多聖物越多', () => {
    expect(distribution({ checks: 1 })[5]).toBe(0);
    const two = distribution({ checks: 2 })[5]!;
    const four = distribution({ checks: 4 })[5]!;
    expect(two).toBeGreaterThan(0);
    expect(four).toBeGreaterThan(two);
  });

  it('每個詞條提高傳說比例', () => {
    const none = distribution()[4]!;
    const checks = distribution({ checks: 4 })[4]!;
    expect(checks).toBeGreaterThan(none);
  });

  it('簡易模式不使用詞條加成，聖物維持零', () => {
    const easy = distribution({ easy: true, checks: 4 });
    expect(easy[5]).toBe(0);
    // 簡易模式壓低史詩與傳說，將權重讓給較低階級。
    expect(easy[3]).toBeLessThan(distribution({ checks: 4 })[3]!);
  });

  it('探索度提高高階品質比例', () => {
    const low = distribution();
    const high = distribution({ discovery: 3 });
    expect(high[4]! + high[3]!).toBeGreaterThan(low[4]! + low[3]!);
  });

  it('Tier 3 關卡的裝備掉落改用新擲骰，Tier 1／2 維持原規則', () => {
    const def = getMonster('poring')!;
    const normal = { ...monster('poring', 'normal'), def };
    const gearQualities = (stageTier: 1 | 2 | 3) => Array.from({ length: 200 }, (_, index) => rolls({
      monster: normal, stageTier, rng: createMulberry32(index + 1), nextPickupId: () => index,
    }).pickups.filter(({ kind }) => kind === 'gear').map(({ quality }) => quality ?? 0)).flat();
    const tier3 = gearQualities(3);
    expect(tier3.every((quality) => quality >= 0 && quality <= RarityIndex.Relic)).toBe(true);
    expect(tier3.length).toBeGreaterThan(0);
    // Tier 1 的一般怪物仍使用舊權重表，不會出現聖物。
    expect(gearQualities(1).every((quality) => quality <= RarityIndex.Legendary)).toBe(true);
  });
});

describe('狩獵入口的指定掉落', () => {
  const difficulty = { ...applyHuntLevel(DEFAULT_DIFFICULTY, HuntLevel.Hell6), revenge: 1 } as const;
  /** 保留相同魔物、裝備表與主亂數，僅替換入口或模式。 */
  function defeat(stageId: string, id: string, overrides: Partial<Parameters<typeof rolls>[0]> = {}) {
    const entry = getWorldEntryForStage(stageId, true)!;
    const hunt = prepareHunt(entry, difficulty)!;
    return rolls({ stageId, hunt, difficulty, stageTier: 3, standaloneBalanceRules: true, expandedContent: true,
      monster: monster(id, 'normal'), rng: () => 0, ...overrides }).pickups;
  }

  it('女僕卡與蛋分開判定，蛋固定 1% 且持有後不再掉落', () => {
    const noEgg = new Set<string>();
    const drops = (draw: number) => defeat('gl_knt01', 'alice', { noEgg, rng: () => draw }).map(p => p.itemId);
    expect(drops(0.01)).not.toContain(9027);
    expect(drops(0.0099)).toContain(9027);
    expect(noEgg.has('alice')).toBe(true);
    const repeat = drops(0);
    expect(repeat).toContain(4253);
    expect(repeat).not.toContain(9027);
  });

  it('監獄的頭目與同名魔物共享卡片，魔女另掉寵物蛋', () => {
    for (const [id, card] of [['rybio', 4194], ['injustice', 4268]] as const) {
      expect(defeat('gl_prison1', id).map(p => p.itemId)).toContain(card);
      expect(defeat('gl_prison1', id + '_boss', { monster: monster(id + '_boss', 'mini') })
        .map(p => p.itemId)).toContain(card);
    }
    expect(defeat('gl_prison1', 'zealotus', { monster: monster('zealotus', 'mvp') })
      .map(p => p.itemId)).toEqual(expect.arrayContaining([4277, 9026]));
  });

  it.each([
    ['toy_factory', 'stormy_knight', 'mvp', 18725],
    ['toy_factory', 'hatii', 'mini', 2311],
    ['deep_tide_rift', 'tide_armored_merman', 'normal', 2108],
  ] as const)('%s 的 %s 僅在新版狩獵掉落指定裝備', (stage, id, tier, itemId) => {
    const entry = getWorldEntryForStage(stage, true)!;
    const { selection } = prepareHunt(entry, difficulty)!;
    expect(selection.version).toBe(2);
    const old = restoreHunt({
      selection: { ...selection, version: 1 }, seed: 1, rng: { mode: 'mulberry32', state: 1 },
    }, stage, true, difficulty);
    expect(old?.selection.version).toBe(1);
    const target = monster(id, tier);
    expect(defeat(stage, id, { monster: target }).map(p => p.itemId)).toContain(itemId);
    expect(defeat(stage, id, { monster: target, hunt: old! }).map(p => p.itemId)).not.toContain(itemId);
    expect(defeat(stage, id, { monster: target, isStory: true }).map(p => p.itemId)).not.toContain(itemId);
    expect(huntPool('hunt_byalan', id, true).equipment.map(row => row.id)).not.toContain(itemId);
    expect(listHuntSources(true).filter(row => row.id === itemId).map(row => row.stageId))
      .toEqual(itemId === 2108 ? [stage, 'clock_tower', 'gl_knt01'] : [stage]);
    // 關閉擴充後仍可在鐘塔與古城騎士團取得 2108。
    expect(listHuntSources(false).filter(row => row.id === itemId).map(row => row.stageId))
      .toEqual(itemId === 2108 ? ['clock_tower', 'gl_knt01'] : []);
  });

  // 依 T54 的上游來源逐一核對。裝備順序會影響同一種子擲骰的結果。
  it.each([
    ['orc_village', 'orc_warrior', 4066, [1304, 2299]],
    ['orc_village', 'orc_lady', 4255, [2299, 2609]],
    ['orc_village', 'orc_baby', 4375, [1355, 2316]],
    ['orc_village', 'orc_archer', 4256, [1704, 2297, 2411, 2214]],
    ['orc_village', 'orc_skeleton', 4085, [2609, 1216]],
    ['orc_village', 'high_orc', 4322, [2299, 1304]],
    ['orc_village', 'goblin_leader', 4155, [5090, 5113, 2617]],
    ['orc_village', 'orc_hero', 4143, [2299, 1304, 2205, 1460]],
    ['maze', 'stem_worm', 4224, [2329]],
    ['maze', 'side_winder', 4117, [2505, 2605, 1711]],
    ['maze', 'hunter_fly', 4115, [1351, 13151, 2107]],
    ['maze', 'mantis', 4079, [28560, 2700, 1612]],
    ['maze', 'killer_mantis', 4301, [2504, 2277]],
    ['maze', 'baphomet_jr', 4129, [2255, 2609]],
    ['maze', 'vagabond_wolf', 4183, [2248]],
    ['maze', 'ghostring', 4047, [2274, 2336]],
    ['maze', 'baphomet', 4147, [2256, 1466, 2255, 1460]],
  ] as const)('%s 的 %s 保留原作卡片與裝備候選順序', (stage, monster, card, equipment) => {
    const entry = getWorldEntryForStage(stage, true)!;
    const pool = huntPool(entry.entryId, monster, true);
    expect(pool.cardId).toBe(card);
    expect(pool.equipment.map(item => item.id)).toEqual(equipment);
  });

  it.each([
    ['ghoul', 4110], ['wraith', 4190], ['khalitzburg', 4136], ['abysmal_knight', 4140], ['dark_lord', 4168],
  ] as const)('古城限定卡只在自由狩獵由 %s 掉落，救援不發卡', (id, card) => {
    const target = monster(id, id === 'dark_lord' ? 'mvp' : id === 'abysmal_knight' ? 'mini' : 'normal');
    expect(defeat('glast_heim', id, { monster: target, expandedContent: false }).map(p => p.itemId)).toContain(card);
    expect(defeat('maze', id, { monster: target }).map(p => p.itemId)).not.toContain(card);
    expect(defeat('glast_heim', id, {
      monster: target, stageId: 'glast_rescue', isStory: true, hunt: undefined,
    }).some(p => p.kind === 'card')).toBe(false);
  });

  it('兩區九張卡片只能從指定入口的對應魔物取得，舊版與劇情不新增來源', () => {
    const sources = listHuntSources(true).filter(row => row.kind === 'card' && row.regional?.since === 2);
    expect(sources.map(row => row.id).sort()).toEqual([4079, 4115, 4117, 4129, 4224, 4255, 4256, 4301, 4322]);
    for (const { monster, stageId, id } of sources) {
      const other = stageId === 'maze' ? 'orc_village' : 'maze';
      const current = prepareHunt(getWorldEntryForStage(stageId, true)!, difficulty)!;
      const legacy = { ...current, selection: { ...current.selection, version: 1 as const } };
      expect(defeat(stageId, monster).map(p => p.itemId), monster).toContain(id);
      expect(defeat(other, monster).map(p => p.itemId)).not.toContain(id);
      expect(defeat(stageId, monster, { hunt: legacy }).map(p => p.itemId)).not.toContain(id);
      expect(defeat(stageId, monster, { isStory: true }).map(p => p.itemId)).not.toContain(id);
    }
  });

  it('獸人裝備按魔物加入專用權重，其他地區及舊局維持既有來源', () => {
    for (const [id, rates] of [
      ['orc_warrior', [[1304, 4], [2299, 4]]],
      ['orc_lady', [[2299, 4], [2609, 20]]],
      ['high_orc', [[2299, 150], [1304, 100]]],
    ] as const) {
      const old = huntPool('hunt_orc_village', id, true, 1).equipment;
      expect(huntPool('hunt_maze', id, true).equipment).toEqual(old);
      expect(huntPool('hunt_orc_village', id, true).equipment).toEqual([
        ...old, ...rates.map(([id, rate]) => ({ id, rate })),
      ]);
    }
  });

  it('密穴的卡片與武器按魔物分流，原野、古城及原本的骷髏戰士維持原表', () => {
    const local = 'hunt_geffen_dungeon';
    const ghoul = defeat('geffen_dungeon', 'geffen_ghoul', { stageTier: 4 });
    expect(ghoul.flatMap(item => item.itemId ?? [])).toEqual([4110, 1216, 1214, 1809]);
    for (const id of ['ghoul', 'skel_soldier', 'geffen_ghoul']) {
      expect(huntPool('hunt_glast_heim', id, true).equipment.map(item => item.id)).not.toContain(1809);
    }
    expect(huntPool('hunt_glast_heim', 'ghoul', true).cardId).toBe(4110);
    expect(huntPool('hunt_maze', 'hunter_fly', true).cardId).toBe(4115);
    expect(huntPool(local, 'geffen_hunter_fly', true).cardId).toBe(4115);
    expect(huntPool('hunt_geffen', 'doppelganger', true)).toMatchObject({ equipment: [], cardId: undefined });
    expect(huntPool(local, 'doppelganger', true).equipment.map(row => row.id)).toEqual([5017, 1163, 2511, 1234, 1813]);
    expect(huntPool(local, 'doppelganger', true).cardId).toBe(4142);
    expect(rollDroppedGearInstance({ itemId: 1813, uid: 'claw', quality: 1, tier: 4,
      itemLevel: 60, rng: createMulberry32(1) })).toMatchObject({ tier: 4, ilvl: 60 });
  });

  it('同種魔物只抽本區專屬及共享裝備，各區不掉寶石', () => {
    const field = defeat('geffen', 'coco');
    const throne = defeat('goblin_throne', 'coco');
    expect(field.flatMap(p => p.itemId ?? [])).toEqual([4041, 2402, 2296]);
    expect(throne.flatMap(p => p.itemId ?? [])).toEqual([2502, 2296]);
    expect(field.find(p => p.jewelKey)?.jewelKey).toBeUndefined();
    expect(throne.find(p => p.jewelKey)?.jewelKey).toBeUndefined();
    expect(defeat('geffen', 'coco', { isStory: true }).some(p => p.itemId || p.jewelKey)).toBe(false);
    expect(defeat('geffen', 'coco', { hasAliveGroupSibling: true }).some(p => p.itemId || p.jewelKey)).toBe(false);
    expect(defeat('goblin_throne', 'coco', { hunt: undefined }).map(p => p.itemId)).toContain(4041);
  });

  it('卡片反查在停用擴充時移除獸人村，排除通用池，並依來源決定是否接受加成', () => {
    const rows = listHuntSources(true);
    expect(rows.filter(row => row.id === 4025).map(row => row.stageId)).toEqual(['payon_cave', 'pyramid', 'glast_heim']);
    expect(rows.filter(row => row.id === 1505).map(row => row.stageId)).toEqual(['payon_cave', 'glast_heim']);
    expect(rows.filter(row => row.id === 4375).map(row => row.stageId)).toEqual(['orc_village']);
    expect(listHuntSources(false).some(row => row.id === 4375)).toBe(false);
    expect(huntGenericCards().some(row => row.id === 4375)).toBe(false);
    expect(defeat('orc_village', 'orc_baby').map(p => p.itemId)).toContain(4375);
    expect(defeat('orc_village', 'orc_baby', { rng: () => 0.001 }).map(p => p.itemId)).not.toContain(4375);
    expect(defeat('geffen', 'coco', { rng: () => 0.001 }).map(p => p.itemId)).toContain(4041);
  });

  it('固定種子依照地圖預覽機率擲骰，查詢和倍速皆不改變掉落序列', () => {
    const hunt = prepareHunt(getWorldEntryForStage('geffen')!, difficulty)!;
    const row = listHuntSources(true).find(r => r.id === 4041)!.regional!;
    if (row.kind !== 'card') throw new Error('缺少卡片來源');
    const rate = huntChance(row, hunt.rewards, false, false);
    expect(rate).toBe(0.0025);
    expect(huntChance(row, hunt.rewards, true, true)).toBe(0);
    expect(huntChance(row, hunt.rewards, false, false, 1000)).toBe(1);
    const rng = createMulberry32(751);
    for (let i = 0; i < 20; i++) {
      const state = rng.capture!().state;
      const first = defeat('geffen', 'coco', { rng });
      const copy = createMulberry32(state);
      expect(first.some(p => p.itemId === 4041)).toBe(copy() < rate);
      for (const pace of [2, 3] as const) {
        const repeated = defeat('geffen', 'coco', { difficulty: { ...difficulty, pace }, rng: createMulberry32(state) });
        expect(repeated).toEqual(first);
      }
    }
  });

  it('資料驗證拒絕重複、無效來源及無效權重', () => {
    const row = drops.huntDrops[0]!;
    for (const item of [row, { ...row, id: 9999999 }, { ...row, entries: ['story_prt_castle'] },
      { ...row, monster: 'invalid' }, { ...row, chance: 0 }]) {
      const huntDrops = item === row ? [...drops.huntDrops, row] : [item];
      expect(schema.safeParse({ ...drops, huntDrops }).success).toBe(false);
    }
  });
});

it('尋寶率不改變魔物卡和王卡的機率，普通表排除王卡', () => {
  for (const enemy of [monster('poring', 'normal'), monster('baphomet', 'mvp')]) {
    for (const chance of [0, 0.00099, 0.001, 0.00999, 0.01, 0.1]) {
      /** 固定機率分位，只比較卡片掉落。 */
      const cards = (discovery: number, fieldTable: 1 | 3) =>
        rolls({ monster: enemy, discovery, fieldTable, rng: () => chance }).pickups.filter(p => p.kind === 'card');
      expect(cards(0.2, 3)).toEqual(cards(0, 3));
      if (!chance) expect(cards(0, 3)).toHaveLength(1);
      if (enemy.tier === 'mvp') expect(cards(1, 1)).toEqual([]);
    }
  }
});

describe('詛咒寶箱守衛', () => {
  const eliteNormal = () => ({ ...monster('poring', 'normal' as MonsterTier), elite: true } as RuntimeMonster);

  it('一般精英死亡會掉寶箱', () => {
    expect(rolls({ monster: eliteNormal() }).pickups.some(p => p.kind === 'chest')).toBe(true);
  });

  it('守衛精英死亡不掉寶箱，避免無限生成', () => {
    expect(rolls({ monster: eliteNormal(), noChest: true }).pickups.some(p => p.kind === 'chest')).toBe(false);
  });
});
