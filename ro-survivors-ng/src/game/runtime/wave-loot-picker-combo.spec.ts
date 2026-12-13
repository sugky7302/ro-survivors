import { describe, expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { ELITE_MULTIPLIERS } from '../monsters/monsters.rules';
import { EXPANDED_RUN_ITEM_SPECS } from '../run-items/expanded-run-items.catalog';

import { DEFAULT_MAP_BOUNDS, T3_BOSS_UP, T3_REVENGE } from '../combat/battle-constants';
import {
  createComboState,
  registerComboKill,
  tickCombo,
  toPublicComboState,
} from '../combat/combo-system';
import {
  rollDroppedGearInstance,
  rollMonsterDeathDrops,
  updatePickups,
} from '../loot/loot-system';
import { rollChestChoices, rollLevelUpChoices } from '../progression/picker-system';
import { RUN_ITEM_SPECS } from '../run-items/run-item-specs.catalog';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import {
  type RuntimeMonster,
  createRuntimeMonster,
  createWaveSpawnerState,
  resolveStageScript,
  tickWaveSpawner,
  triggerTier3Revenge,
  updateMonstersMovementAndAttacks,
} from '../spawning/wave-spawner';

function createSeededRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('wave-spawner 波次、精英、獸潮、頭目與 Tier 3', () => {
  it('正確計算精英 6x HP / 1.5x 傷害與 Tier 3 bossUp 1.75x HP / 1.5x 傷害', () => {
    const normal = createRuntimeMonster({
      id: 1,
      defId: 'poring',
      x: 1000,
      y: 1000,
      elapsedSec: 0,
      difficulty: DEFAULT_DIFFICULTY,
      stageTier: 1,
      gemExpMult: 1,
      elite: false,
    })!;
    const elite = createRuntimeMonster({
      id: 2,
      defId: 'poring',
      x: 1000,
      y: 1000,
      elapsedSec: 0,
      difficulty: DEFAULT_DIFFICULTY,
      stageTier: 1,
      gemExpMult: 1,
      elite: true,
    })!;

    // poring 基礎 HP = 30，非無盡縮放 0.95 → 一般 round(28.5)=29，精英 round(30*0.95*6)=171
    expect(normal.maxHp).toBe(Math.round(normal.def.hp * 0.95));
    expect(elite.maxHp).toBe(Math.round(elite.def.hp * 0.95 * ELITE_MULTIPLIERS.hp));
    expect(elite.damage).toBe(Math.round(normal.damage * ELITE_MULTIPLIERS.damage));

    const bossBase = createRuntimeMonster({
      id: 3,
      defId: 'mastering',
      x: 1000,
      y: 1000,
      elapsedSec: 0,
      difficulty: DEFAULT_DIFFICULTY,
      stageTier: 3,
      gemExpMult: 1,
      elite: false,
    })!;
    const bossT3 = createRuntimeMonster({
      id: 4,
      defId: 'mastering',
      x: 1000,
      y: 1000,
      elapsedSec: 0,
      difficulty: { ...DEFAULT_DIFFICULTY, bossUp: 1 },
      stageTier: 3,
      gemExpMult: 1,
      elite: false,
    })!;
    expect(bossT3.maxHp).toBeGreaterThan(Math.round(bossBase.maxHp * T3_BOSS_UP.hp));
    expect(bossT3.damage).toBeGreaterThan(Math.round(bossBase.damage * T3_BOSS_UP.dmg));
  });

  it('獸潮、頭目排程、MVP 狂暴與 Tier 3 revenge 皆正確觸發', () => {
    const script = resolveStageScript('prontera');
    const state = createWaveSpawnerState(script, DEFAULT_DIFFICULTY);
    const monsters: RuntimeMonster[] = [];
    const bossesAnnounced: string[] = [];
    let hordes = 0;
    let nextId = 1;
    const rng = createSeededRng(7);

    // 推進至獸潮觸發時間（120s）
    tickWaveSpawner(state, {
      elapsedSec: 121,
      dtSec: 0.05,
      playerX: 1200,
      playerY: 1200,
      bounds: DEFAULT_MAP_BOUNDS,
      difficulty: DEFAULT_DIFFICULTY,
      isStory: false,
      monsters,
      rng,
      nextMonsterId: () => nextId++,
      addMonster: (m) => monsters.push(m),
      onBossAnnounce: (id) => bossesAnnounced.push(id),
      onBossEnrage: () => {},
      onHordeAnnounce: () => {
        hordes += 1;
      },
      onMeteorHurtPlayer: () => {},
      emitFx: () => {},
    });

    expect(hordes).toBe(1);
    expect(monsters.length).toBeGreaterThan(20);

    // Tier 3 復仇（rng = 0 必定觸發）強化附近友軍
    const dead = createRuntimeMonster({
      id: 999,
      defId: 'poring',
      x: 1200,
      y: 1200,
      elapsedSec: 10,
      difficulty: { ...DEFAULT_DIFFICULTY, revenge: 1 },
      stageTier: 3,
      gemExpMult: 1,
      elite: false,
    })!;
    const neighbor = createRuntimeMonster({
      id: 1000,
      defId: 'poring',
      x: 1240,
      y: 1200,
      elapsedSec: 10,
      difficulty: { ...DEFAULT_DIFFICULTY, revenge: 1 },
      stageTier: 3,
      gemExpMult: 1,
      elite: false,
    })!;
    neighbor.hp = 1;
    const buffed = triggerTier3Revenge(
      dead,
      [dead, neighbor],
      { ...DEFAULT_DIFFICULTY, revenge: 1 },
      3,
      () => 0,
    );
    expect(buffed).toBe(1);
    expect(neighbor.statuses.revengeMs).toBe(T3_REVENGE.secs * 1000);
    expect(neighbor.hp).toBeGreaterThan(1);
  });

  it('怪物朝玩家移動並於接觸半徑內發動近戰攻擊', () => {
    const mob = createRuntimeMonster({
      id: 1,
      defId: 'poring',
      x: 1020,
      y: 1000,
      elapsedSec: 0,
      difficulty: DEFAULT_DIFFICULTY,
      stageTier: 1,
      gemExpMult: 1,
      elite: false,
    })!;
    mob.attackCooldownMs = 0;

    let meleeHits = 0;
    updateMonstersMovementAndAttacks([mob], {
      dtSec: 0.05,
      dtMs: 50,
      playerX: 1000,
      playerY: 1000,
      playerDead: false,
      bounds: DEFAULT_MAP_BOUNDS,
      difficulty: DEFAULT_DIFFICULTY,
      poisonSlow: 0,
      rng: () => 0.5,
      onMonsterMeleeHit: () => {
        meleeHits += 1;
      },
      onMonsterRangedHit: () => {},
      onMonsterShootArrow: () => {},
      emitGroundImpact: () => {},
    });

    expect(meleeHits).toBe(1);
    expect(mob.attackCooldownMs).toBeGreaterThan(1000);
  });
});

describe('loot-system、picker-system 與 combo-system', () => {
  it.each([
    { mixPoolRules: true, elapsedSec: 89, rawExp: [1, 1], gems: [1, 1] },
    { mixPoolRules: true, elapsedSec: 90, rawExp: [1.6, 1.6], gems: [2, 2] },
    { mixPoolRules: false, elapsedSec: 90, rawExp: [1, 5], gems: [1, 5] },
  ])('整關怪物池 $mixPoolRules 在 $elapsedSec 秒依目前波次縮放結晶經驗',
    ({ mixPoolRules, elapsedSec, rawExp, gems }) => {
      const script = resolveStageScript('prontera', false, mixPoolRules);
      const results = ['poring', 'baby_desert_wolf'].map((defId) => {
        const monster = createRuntimeMonster({
          id: 1, defId, x: 500, y: 500, elapsedSec, difficulty: DEFAULT_DIFFICULTY,
          stageTier: script.stageTier, gemExpMult: script.gemExpMult, elite: false, script,
        })!;
        let pickupId = 0;
        const drops = rollMonsterDeathDrops({
          monster, difficulty: DEFAULT_DIFFICULTY, stageTier: script.stageTier, isStory: false, isSeason: false,
          elapsedSec, lastMeatAtSec: 0, playerHp: 100, playerMaxHp: 100, discovery: 0, extraGemChance: 0,
          potionDropMult: 1, zenyMult: 1, rng: () => .99, nextPickupId: () => ++pickupId,
        });
        return { exp: monster.exp, raw: monster.exp * monster.gemMult,
          gem: drops.pickups.find((pickup) => pickup.kind === 'gem')?.value };
      });
      expect(results.map(({ exp }) => exp)).toEqual([1, 5]);
      results.forEach(({ raw }, index) => expect(raw).toBeCloseTo(rawExp[index]!));
      expect(results.map(({ gem }) => gem)).toEqual(gems);
    });

  it('Boss 與精英掉落經驗寶石、寶箱、肉塊、Zeny 與高品質隨機詞綴裝備', () => {
    const elite = createRuntimeMonster({
      id: 1,
      defId: 'poring',
      x: 500,
      y: 500,
      elapsedSec: 60,
      difficulty: DEFAULT_DIFFICULTY,
      stageTier: 1,
      gemExpMult: 1,
      elite: true,
    })!;
    let pid = 1;
    const drops = rollMonsterDeathDrops({
      monster: elite,
      difficulty: DEFAULT_DIFFICULTY,
      stageTier: 1,
      isStory: false,
      isSeason: false,
      elapsedSec: 60,
      lastMeatAtSec: 0,
      playerHp: 100,
      playerMaxHp: 100,
      discovery: 0,
      extraGemChance: 0,
      potionDropMult: 1,
      zenyMult: 1,
      rng: createSeededRng(11),
      nextPickupId: () => pid++,
    });

    expect(drops.pickups.some((p) => p.kind === 'gem')).toBe(true);
    expect(drops.pickups.some((p) => p.kind === 'chest')).toBe(true);
    expect(drops.pickups.some((p) => p.kind === 'meat')).toBe(true);
    expect(drops.pickups.some((p) => p.kind === 'zeny')).toBe(true);

    // 裝備詞綴與卡槽生成（傳說級附帶基礎攻擊詞綴）
    const gear = rollDroppedGearInstance({
      uid: 'g1',
      itemId: 1104,
      quality: 4,
      tier: 2,
      itemLevel: 30,
      rng: createSeededRng(19),
    });
    expect(gear.quality).toBe(4);
    expect(gear.affixes?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(gear.cards.length).toBeGreaterThan(0);

    // 拾取物吸附與收集
    let collected = 0;
    const gem = drops.pickups.find((p) => p.kind === 'gem')!;
    updatePickups([gem], {
      dtSec: 0.1,
      playerX: gem.x + 20,
      playerY: gem.y,
      pickupRadius: 130,
      canAffordChest: false,
      canOpenChestNow: true,
      onCollectPickup: () => {
        collected += 1;
      },
      onTryOpenChest: () => false,
    });
    expect(collected).toBe(1);
    expect(gem.dead).toBe(true);
  });

  it('picker-system 優先提供起始技能、尊重 banish 與 3 張寶箱道具', () => {
    const rng = createSeededRng(99);
    const levelChoices = rollLevelUpChoices({
      jobId: 'swordsman',
      maxSkills: 4,
      learnedTalentSkills: [],
      hasShield: false,
      slots: [],
      activeSkills: [createRuntimeSkillSlot('atk_sword', true)],
      passiveRanks: {},
      discovery: 0,
      easyMode: false,
      banishedIds: new Set(['magnum']),
      focusedIds: new Set(['bash']),
      rng,
    });

    expect(levelChoices.length).toBe(3);
    expect(levelChoices.some((c) => c.targetId === 'bash')).toBe(true);
    expect(levelChoices.some((c) => c.targetId === 'magnum')).toBe(false);

    const chestChoices = rollChestChoices({
      discovery: 0.5,
      easyMode: false,
      banishedIds: new Set(),
      focusedIds: new Set(),
      rng,
    });
    expect(chestChoices.length).toBe(3);
    expect(chestChoices.every((c) => c.kind === 'run_item')).toBe(true);
  });

  it('picker-system 提供 badge、sub 與 lines（對齊原作卡片欄位）', () => {
    const rng = createSeededRng(7);
    const fresh = rollLevelUpChoices({
      jobId: 'swordsman',
      maxSkills: 4,
      learnedTalentSkills: [],
      hasShield: false,
      slots: [],
      activeSkills: [],
      passiveRanks: {},
      discovery: 0,
      easyMode: false,
      banishedIds: new Set(),
      focusedIds: new Set(),
      rng,
    });
    const newSkill = fresh.find((c) => c.kind === 'new_skill');
    expect(newSkill?.badgeKey).toBe('skill.picker.skill');
    expect(newSkill?.freshKey).toBe('skill.picker.newSkill');
    expect(newSkill?.subKey).toBe('battle.ui.on');

    const rng2 = createSeededRng(3);
    const upgrades = rollLevelUpChoices({
      jobId: 'swordsman',
      maxSkills: 1,
      learnedTalentSkills: [],
      hasShield: false,
      slots: ['bash'],
      activeSkills: [createRuntimeSkillSlot('bash', false)],
      passiveRanks: {},
      discovery: 0,
      easyMode: false,
      banishedIds: new Set(),
      focusedIds: new Set(),
      rng: rng2,
    });
    const upgrade = upgrades.find((c) => c.kind === 'upgrade_skill');
    expect(upgrade?.badgeKey).toBeTruthy();
    expect(upgrade?.subKey).toBe('skill.picker.level');
    expect(upgrade?.lines?.length).toBeGreaterThan(0);
  });

  it('combo-system 每 20 連擊升階、3 秒後歸零且保留最高連擊 best', () => {
    const combo = createComboState();
    let tiered = false;
    for (let i = 0; i < 20; i++) {
      const res = registerComboKill(combo);
      if (res.tieredUp) tiered = true;
    }
    expect(tiered).toBe(true);
    const pub = toPublicComboState(combo);
    expect(pub.count).toBe(20);
    expect(pub.tier).toBe(1);
    expect(pub.best).toBe(20);
    expect(pub.expBonusMult).toBeCloseTo(1.1, 6);

    tickCombo(combo, 3100);
    const afterDecay = toPublicComboState(combo);
    expect(afterDecay.count).toBe(0);
    expect(afterDecay.tier).toBe(0);
    expect(afterDecay.best).toBe(20);
  });
});


it('每種原作與擴充寶箱道具都會擲出五階整數固定值或百分點', () => {
  const specs = { ...RUN_ITEM_SPECS, ...EXPANDED_RUN_ITEM_SPECS };
  for (const spec of Object.values(specs)) {
    const banishedIds = new Set(Object.keys(specs).filter((id) => id !== spec.id));
    for (const [rarity, random] of [0.02, 0.65, 0.86, 0.952, 0.999].entries()) {
      const [choice] = rollChestChoices({
        discovery: 0, easyMode: false, banishedIds, focusedIds: new Set(),
        expandedContent: true, rng: () => random,
      });
      expect(choice?.targetId).toBe(spec.id);
      expect(choice?.rarity).toBe(rarity);
      const points = choice!.amount!;
      const scale = spec.unit ? 1 : 100;
      expect(points).toBeGreaterThan(0);
      expect(points).toBe(Math.round(points * scale) / scale);
      expect(choice?.descriptionArgs?.['value']).toBe(points);
    }
  }
});


it('傷害藥水的新舊倍率各自鎖定五階，並保留其他傷害道具的原值', () => {
  const expected = {
    p_dmg: [10, 15, 20, 25, 30],
    p_area: [18, 24, 29, 35, 40],
    e_dmg: [10, 13, 15, 18, 20],
    b_dmg: [18, 24, 29, 35, 40],
  };
  for (const [id, points] of Object.entries(expected)) {
    const banishedIds = new Set(Object.keys(RUN_ITEM_SPECS).filter((item) => item !== id));
    for (const [quality, random] of [0.02, 0.65, 0.86, 0.952, 0.999].entries()) {
      const context = {
        discovery: 0, easyMode: false, banishedIds, focusedIds: new Set<string>(), rng: () => random,
      };
      const [candidate] = rollChestChoices(context);
      const [legacy] = rollChestChoices({ ...context, damagePotionRules: false });
      const oldPoints = id === 'p_dmg' ? expected.p_area[quality]! : points[quality]!;
      expect(candidate).toMatchObject({
        id: `run_item:${id}:${quality}`,
        amount: points[quality]! / 100, descriptionArgs: { value: points[quality]! / 100 },
      });
      expect(legacy).toMatchObject({
        id: candidate!.id, amount: oldPoints / 100, descriptionArgs: { value: oldPoints / 100 },
      });
    }
  }
});

it('固定種子的兩套倍率保留選卡索引、其他掉落與亂數進度', () => {
  /** 依同一初始種子依序重建各次抽選，並讀取下一個亂數。 */
  function trace(damagePotionRules: boolean) {
    const rng = createSeededRng(305);
    const context = {
      discovery: 0, easyMode: false, banishedIds: new Set<string>(), focusedIds: new Set(['p_dmg']),
      rng, damagePotionRules,
    };
    const choices = Array.from({ length: 32 }, () => rollChestChoices(context));
    return { choices, followingRoll: rng() };
  }
  const legacy = trace(false);
  const candidate = trace(true);
  expect(trace(false)).toEqual(legacy);
  expect(legacy.choices.flat().some((choice) => choice.targetId === 'p_dmg')).toBe(true);
  expect(candidate.followingRoll).toBe(legacy.followingRoll);
  expect(candidate.choices.map((row) => row.map(({ id }) => id)))
    .toEqual(legacy.choices.map((row) => row.map(({ id }) => id)));
  expect(candidate.choices.flat().filter(({ targetId }) => targetId !== 'p_dmg'))
    .toEqual(legacy.choices.flat().filter(({ targetId }) => targetId !== 'p_dmg'));
});
