import { describe, expect, it } from 'vitest';
import { type AccountStash, type GearInstance, normalizeAccountStash } from '../inventory/account-stash';
import type { Character } from './character.types';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from './character.rules';
import { initialStats } from './character-growth.rules';
import type { PetCollection } from '../pets/pet.types';
import {
  MAX_CHEST_DISCOUNT, MAX_DAMAGE_REDUCTION, MAX_FLEE_CHANCE, effectivePrimaryStat, levelDiffExpPenalty,
  powerCurve,
} from '../combat/formulas';
import { castTimeSeconds } from '../combat/cast-time';
import { chestCostFormula, expRequiredForLevel } from '../combat/battle-constants';
import { defToDamageReduction as defToDr } from '../equipment/refine.rules';
import { computeBattleStats } from './stats/compute-battle-stats';
import { rollPassiveBonuses } from './stats/passive-upgrade';
import { PASSIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';

/** 固定職業與初始素質，讓各案例只覆寫要比較的條件。 */
function makeTestCharacter(overrides: Partial<Character> = {}): Character {
  const base = createCharacter(
    { name: 'Novice', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'test-char', createdAt: 1, characters: [] },
  );
  return {
    ...base,
    stats: { str: 10, agi: 10, vit: 10, int: 5, dex: 10, luk: 5 },
    ...overrides,
  };
}

/** 建立不含其他進度的倉庫，讓裝備加成可以獨立驗證。 */
function makeEmptyStash(inventory: readonly GearInstance[] = []): AccountStash {
  return normalizeAccountStash({ inventory: [...inventory] });
}

describe('battle-constants 純公式', () => {
  it('素質軟上限 P0：50 以下線性、超過 50 平方根衰減', () => {
    expect(effectivePrimaryStat(30)).toBe(30);
    expect(effectivePrimaryStat(50)).toBe(50);
    expect(effectivePrimaryStat(80)).toBeCloseTo(50 + 20 * (Math.sqrt(4) - 1), 6);
  });

  it('威力曲線 xr：二轉至少保有 1.25x 跳階', () => {
    const r1 = powerCurve(40, 1);
    const r2 = powerCurve(40, 2);
    expect(r2).toBeGreaterThanOrEqual(r1 * 1.25 - 1e-9);
  });

  it('100 DEF 精確提供 50% 減傷', () => {
    expect(defToDr(0)).toBe(0);
    expect(defToDr(100)).toBeCloseTo(0.5, 6);
    expect(defToDr(300)).toBeCloseTo(0.75, 6);
  });

  it('詠唱時間 VP：單體 100 DEX 歸零、範圍 150 DEX 歸零且受 castHaste 縮短', () => {
    expect(castTimeSeconds(2, 'single', 50, 0)).toBeCloseTo(1, 6);
    expect(castTimeSeconds(2, 'single', 100, 0)).toBe(0);
    expect(castTimeSeconds(5, 'area', 75, 1)).toBeCloseTo(1.25, 6);
  });

  it('局內 EXP 曲線 MX 與角色等差懲罰 GQ', () => {
    const opening = [1, 2, 3, 4, 5];
    expect(opening.map((level) => expRequiredForLevel(level))).toEqual([3, 6, 9, 14, 19]);
    expect(opening.map((level) => expRequiredForLevel(level, false))).toEqual([5, 9, 14, 21, 28]);
    for (let level = 2; level <= 24; level++) {
      expect(expRequiredForLevel(level)).toBeGreaterThan(expRequiredForLevel(level - 1));
      expect(expRequiredForLevel(level)).toBeLessThan(expRequiredForLevel(level, false));
    }
    for (let level = 25; level <= 50; level++) {
      expect(expRequiredForLevel(level)).toBe(Math.ceil(6 + level * 7 + level * level * 0.8));
    }
    expect(levelDiffExpPenalty(10, 15)).toBe(1);
    expect(levelDiffExpPenalty(12, 10)).toBeCloseTo(0.25, 6);
    expect(levelDiffExpPenalty(40, 1)).toBe(0.01);
  });

  it('寶箱開啟費用公式對齊 30 + 25t + 1.5t² 與折扣上限 60%', () => {
    expect(chestCostFormula(0, 0)).toBe(30);
    expect(chestCostFormula(4, 0)).toBe(Math.round(30 + 100 + 24));
    expect(chestCostFormula(0, 0.9)).toBe(Math.round(30 * (1 - MAX_CHEST_DISCOUNT)));
  });
});

describe('player-init 屬性合成', () => {
  it('戰鬥以基本等級增加生命，料理只按總幸運換算一次', () => {
    const hero = makeTestCharacter();
    const character = { ...hero, level: 3, stats: { ...hero.stats, luk: 99 } };
    const input = { character, stash: makeEmptyStash(), runLevel: 10, passives: {}, runItems: {} };
    const before = computeBattleStats(input).stats;
    const meal = { ...input, runItems: { d_luk: { stacks: 1, vals: [2] } } };
    const after = computeBattleStats(meal).stats;
    expect(after).toEqual(computeBattleStats(meal).stats);
    expect(after.maxHp).toBe(Math.round((130 + 10) * 1.1));
    expect(after.regen).toBe(0);
    expect(after.potionMult).toBeCloseTo(1.2);
    expect(after).toMatchObject({ luk: 101, atk: before.atk, matk: before.matk, perfectFlee: 10 });
    expect(after.luckGoldBonus).toBeCloseTo((100 + 100 / 101) * 0.003, 10);
    expect(after.luckDiscoveryBonus).toBeCloseTo((100 + 100 / 101) * 0.002, 10);
  });

  it('正確套用六維素質衍生屬性、局內升級每級傷害 ×1.03、不附送生命與騎士二轉係數', () => {
    const knight = makeTestCharacter({
      promotion: 'knight',
      stats: { str: 30, agi: 20, vit: 25, int: 5, dex: 15, luk: 10 },
    });
    const lv1 = computeBattleStats({
      character: knight,
      stash: makeEmptyStash(),
      runLevel: 1,
      passives: {},
      runItems: {},
    });
    const lv11 = computeBattleStats({
      character: knight,
      stash: makeEmptyStash(),
      runLevel: 11,
      passives: {},
      runItems: {},
    });

    expect(lv1.derived.jobRank).toBe(2);
    expect(lv1.derived.skillMelee).toBeLessThan(1);
    expect(lv1.stats.atk).toBe(30);
    // 局內等級每級傷害 ×1.03（Arvin 12/17）。
    expect(lv11.stats.damageMult).toBeCloseTo(lv1.stats.damageMult * 1.03 ** 10, 5);
    expect(lv11.stats.maxHp).toBe(lv1.stats.maxHp);
  });

  it('正確彙整裝備、精煉、詞綴、卡片、寶石（含雙手 2 倍）、寵物、被動與局內道具', () => {
    const weapon: GearInstance = {
      uid: 'w1',
      itemId: 1163, // Claymore（雙手劍）
      quality: 3,
      refine: 5,
      tier: 3,
      ilvl: 50,
      affixes: [
        { stat: 'str', value: 6 },
        { stat: 'skill', skill: 'bash', value: 0.25 },
      ],
      cards: [4001, null], // Poring Card
      jewels: ['b.str.4', 'r.bash.4'],
    };
    const char = makeTestCharacter({
      equipped: { weapon: 'w1' },
      pet: 'poring',
    });
    const pets: PetCollection = {
      pets: {
        poring: { intimacy: 950, acc: true },
      },
    };

    const res = computeBattleStats({
      character: char,
      stash: makeEmptyStash([weapon]),
      pets,
      runLevel: 1,
      passives: { sword_mastery: 2, divine_protection: 3 },
      runItems: { p_dmg: { stacks: 1, vals: [0.2] } },
    });

    expect(res.loadout.basicSkillId).toBe('atk_twohand');
    expect(res.stats.str).toBeGreaterThan(16); // 基礎 10 + 詞綴精煉 + 寶石 2 倍
    expect(res.stats.skillMods['bash']?.dmg).toBeGreaterThan(0.25);
    expect(res.stats.damageMult).toBeGreaterThan(1.3);
    expect(res.stats.damageReduction).toBeGreaterThan(0.15);
  });

  it('正確夾限減傷上限 60% 與閃避上限 50%', () => {
    const char = makeTestCharacter({
      stats: { str: 5, agi: 99, vit: 10, int: 5, dex: 5, luk: 99 },
    });
    const res = computeBattleStats({
      character: char,
      stash: makeEmptyStash(),
      runLevel: 1,
      passives: { divine_protection: 20, improve_dodge: 20 },
      runItems: {},
    });

    expect(res.stats.damageReduction).toBeLessThanOrEqual(MAX_DAMAGE_REDUCTION);
    expect(res.stats.flee).toBeLessThanOrEqual(MAX_FLEE_CHANCE);
  });
});

it('按各屬性套用被動卡的整數加成，舊倍率仍可計算', () => {
  const character = makeTestCharacter({ stats: { ...initialStats(), vit: 0 } });
  const input = { character, stash: makeEmptyStash(), runLevel: 1, runItems: {}, easyMode: true };
  const base = computeBattleStats({ ...input, passives: {} }).stats;
  const spec = PASSIVE_SKILL_SPECS['pushcart']!;
  const bonuses = rollPassiveBonuses(spec.stats, 1.25);
  const after = computeBattleStats({ ...input, passives: { pushcart: bonuses } }).stats;
  const restored = computeBattleStats({ ...input, passives: { pushcart: 1.25 } }).stats;
  expect(bonuses).toEqual({ damageMult: 0.06, maxHp: 19 });
  expect(after.damageMult - base.damageMult).toBeCloseTo(0.06);
  expect(after.maxHp - base.maxHp).toBe(19);
  expect(restored.damageMult - base.damageMult).toBeCloseTo(0.0625);
});

it('舊神器不改變任何戰鬥素質', () => {
  const input = { character: makeTestCharacter(), stash: makeEmptyStash(), runLevel: 1, passives: {}, easyMode: true };
  const base = computeBattleStats({ ...input, runItems: {} }).stats;
  const rolls = [10, 10, 10];
  const after = computeBattleStats({ ...input, runItems: { g_bulwark: { vals: rolls, stacks: 3 } } }).stats;
  expect(after).toEqual(base);
});
