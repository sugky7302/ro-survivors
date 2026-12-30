import { performLocalRefine } from '../../equipment/forge/blacksmith.rules';
import { describe, expect, it } from 'vitest';
import { normalizeAccountStash, type AccountStash } from '../../inventory';
import {
  DEFAULT_CHARACTER_LOOK,
  createCharacter,
  initialStats,
  type Character,
} from '..';

import { buildBattleStatBreakdown, STAT_BREAKDOWN_KEYS } from './battle-stat-breakdown';
import { primaryCombatPreview, estimateIncomingHit } from '../combat-preview';
import { EMPTY_BUFF_SNAPSHOT, computeMonsterDamageToPlayer } from '../../combat/damage-pipeline';
import { defToDr } from '../../combat/battle-constants';
import { adjustedHp, characterStatSummary, computeLoadoutStats, projectBattleStats } from './battle-stat-projection';
import { computeBattleStats } from './compute-battle-stats';

/** 固定角色與穿戴裝備，讓各來源可單獨增減。 */
function makeCharacter(): { readonly character: Character; readonly stash: AccountStash } {
  const base = createCharacter(
    {
      name: 'StatsHero',
      job: 'swordsman',
      slot: 0,
      look: DEFAULT_CHARACTER_LOOK,
      stats: { ...initialStats(), str: 8, agi: 6, vit: 5, dex: 3, luk: 2 },
    },
    { id: 'stats-hero-1', createdAt: 1, characters: [] },
  );
  // 1104 是武器、2357 是護甲，兩件都穿上，並在武器上插一張武器卡（4019 蜂兵）。
  const inventory = [
    { uid: 'wep-1', itemId: 1104, quality: 3, refine: 2, cards: [4019] },
    { uid: 'arm-1', itemId: 2357, quality: 2, cards: [] },
  ];
  return {
    character: {
      ...base,
      level: 30,
      stats: base.stats,
      equipped: { ...base.equipped, weapon: 'wep-1', armor: 'arm-1' },
    },
    stash: normalizeAccountStash({ inventory, cards: { 4019: 1 } }),
  };
}

const RUN_ITEMS = { p_dmg: { stacks: 1, vals: [0.18] } };
const PASSIVES = { sword_mastery: 2 };

describe('角色資訊分項', () => {
  it('三欄相加等於總計，總計等於戰鬥實際使用的數值', () => {
    const { character, stash } = makeCharacter();
    const input = {
      character,
      stash,
      runLevel: 6,
      passives: PASSIVES,
      runItems: RUN_ITEMS,
      agiDexBuff: 0.2,
      easyMode: false,
      expandedContent: false,
    };
    const battleStats = computeBattleStats(input).stats;
    const rows = buildBattleStatBreakdown({ ...input, battleStats });

    expect(rows.map((row) => row.key)).toEqual([...STAT_BREAKDOWN_KEYS]);
    for (const row of rows) {
      expect(row.base + row.gear + row.run, row.key).toBe(row.total);
    }
    // 總計就是戰鬥實際值（百分比欄位換成整數百分比）。
    const byKey = new Map(rows.map((row) => [row.key, row]));
    expect(byKey.get('str')?.total).toBe(Math.round(battleStats.str));
    expect(byKey.get('maxHp')?.total).toBe(Math.round(battleStats.maxHp));
    expect(byKey.get('atk')?.total).toBe(Math.round(battleStats.atk));
    expect(byKey.get('critChance')?.total).toBe(Math.round(battleStats.critChance * 100));
    expect(byKey.get('haste')?.total).toBe(Math.round(battleStats.haste * 100));
    // 傷害加成以 100% 為基準，只顯示相對加成。
    expect(byKey.get('damageMult')?.total).toBe(Math.round((battleStats.damageMult - 1) * 100));
    expect(byKey.get('speedMult')?.total).toBe(Math.round((battleStats.speedMult - 1) * 100));
  });

  it('有裝備、有升級卡、有料理時三欄都有貢獻', () => {
    const { character, stash } = makeCharacter();
    const input = {
      character,
      stash,
      runLevel: 6,
      passives: PASSIVES,
      runItems: RUN_ITEMS,
      easyMode: false,
      expandedContent: false,
    };
    const rows = buildBattleStatBreakdown({
      ...input,
      battleStats: computeBattleStats(input).stats,
    });
    const byKey = new Map(rows.map((row) => [row.key, row]));

    // 裝備：武器（含精煉）的 ATK。
    expect(byKey.get('atk')?.gear).toBeGreaterThan(0);
    // 局內：局內道具（傷害）與升級卡（劍類精通 → 傷害）都要算在局內欄。
    expect(byKey.get('damageMult')?.run).toBeGreaterThan(0);
    // 角色自帶：素質點與職業基礎。
    expect(byKey.get('str')?.base).toBe(8);
    expect(byKey.get('str')?.gear).toBe(0);
    // 局內升級不額外提高生命。
    expect(byKey.get('maxHp')?.run).toBe(0);
  });

  it('沒有裝備、沒有局內加成時，裝備與局內欄都是 0', () => {
    const { character, stash } = makeCharacter();
    const bare: Character = { ...character, equipped: {} };
    const input = {
      character: bare,
      stash,
      runLevel: 1,
      passives: {},
      runItems: {},
      easyMode: false,
      expandedContent: false,
      // 新局的暴擊基準為 1.5 倍（溢出規則）；舊局是 1.6 倍。
      overflowRules: true,
    };
    const rows = buildBattleStatBreakdown({
      ...input,
      battleStats: computeBattleStats(input).stats,
    });
    for (const row of rows) {
      expect(row.gear, row.key).toBe(0);
      expect(row.run, row.key).toBe(0);
      expect(row.total, row.key).toBe(row.base);
    }
    // 沒有任何加成時，傷害加成顯示 0%。
    expect(rows.find((row) => row.key === 'damageMult')?.total).toBe(0);
    // 暴擊傷害以 0% 為基準，基礎暴擊（1.5 倍）顯示為 +0%。
    expect(rows.find((row) => row.key === 'critMult')?.total).toBe(0);
  });
});

/** 局內 Lv.12 的等級傷害倍率（每級 ×1.03，看局內等級而非帳號角色等級）。 */
const RUN_LEVEL_12_DAMAGE = 1.03 ** 11;

describe('同一角色與精煉裝備的開局基準', () => {
  it('角色與訓練複本採用開局值，圖鑑以 100 HP 和手動輸入的裝備攻擊力試算', () => {
    const input = makeCharacter();
    const panel = characterStatSummary(input);
    const preview = computeLoadoutStats(input);
    const battle = projectBattleStats({
      ...input, passives: {}, runItems: {}, runLevel: 1,
      overflowRules: true, standaloneBalanceRules: true, skillLevelAffixRules: true,
    });
    const wiki = primaryCombatPreview(input.character.stats, 40, 0, 1, 100, input.character.level);
    expect(preview).toEqual(battle);
    const { stats, derived } = battle;
    expect(stats).toMatchObject({ maxHp: 289, atk: 56.6, atkRanged: expect.closeTo(50.6), matk: 8.5, def: 25, armor: 1, flee: 0.012 });
    expect(panel.derived).toMatchObject({
      maxHp: stats.maxHp, atk: 57, atkRanged: 51, matk: 9,
      haste: stats.haste, fleePct: 1.2, speedMultPct: 100, def: 25, damageReductionPct: Math.round(defToDr(25) * 1000) / 10,
    });
    expect(wiki).toMatchObject({
      meleeAtk: stats.atk, rangedAtk: stats.atkRanged, matk: stats.matk, powerMelee: derived.powerMelee,
      powerRanged: derived.powerRanged, powerMagic: derived.powerMagic, maxHp: 257,
      critChance: stats.critChance, doubleCast: stats.doubleChance, flee: stats.flee, haste: stats.haste,
    });
    const hit = estimateIncomingHit(80, stats.armor, stats.damageReduction, defToDr(stats.def), stats.flee);
    const actual = computeMonsterDamageToPlayer({
      stats, rawDamage: 80, buffs: EMPTY_BUFF_SNAPSHOT, shield: 0, rng: () => 0.99,
    });
    expect(actual.hpDamage).toBe(hit.landed);
    expect(hit.landed).toBe(63);
  });

  it('先套用被動、料理及敏捷靈巧增益，再計算等級、塔強化與指定機率', () => {
    const input = { ...makeCharacter(), runLevel: 12, passives: PASSIVES, runItems: RUN_ITEMS, agiDexBuff: 0.2 };
    const { stats } = projectBattleStats(input);
    expect(stats).toMatchObject({ maxHp: 289, atkRanged: 51.32, doubleChance: 0, damageMult: expect.closeTo(1.34 * RUN_LEVEL_12_DAMAGE) });
    const tower = projectBattleStats(input, { damage: 2 }, { attributes: { dex: 10 }, crit: 0, double: 2 });
    expect(tower.stats.damageMult).toBeCloseTo(1.34 * 1.1 * RUN_LEVEL_12_DAMAGE);
    expect(tower.stats).toMatchObject({ dex: 12, critChance: 0, doubleChance: 2 });
    expect(input.character.stats.dex).toBe(3);
    expect(computeLoadoutStats(input).stats).toMatchObject({ dex: 3, maxHp: 289, damageMult: expect.closeTo(1) });
    expect(adjustedHp(110, 143, 151)).toBe(118);
    expect(adjustedHp(148, 151, 143)).toBe(143);
    expect(adjustedHp(110, 151, 143)).toBe(110);
  });

  it('簡易模式省略被動遞減。保留新舊暴擊倍率、溢出機率及防禦上限', () => {
    const input = {
      ...makeCharacter(), runLevel: 1, runItems: {},
      passives: { sword_mastery: { damageMult: 4, flee: 4, critChance: 1.5, doubleChance: 2, damageReduction: 1 } },
    };
    const legacy = computeBattleStats(input).stats;
    const easy = computeBattleStats({ ...input, easyMode: true, overflowRules: true }).stats;
    expect(legacy).toMatchObject({ damageMult: expect.closeTo(4), critMult: 1.6 });
    expect(easy).toMatchObject({ damageMult: expect.closeTo(5), critMult: 1.5 });
    for (const stats of [legacy, easy]) {
      expect(stats).toMatchObject({ flee: 0.5, damageReduction: 0.6, critChance: 1.536, doubleChance: 2 });
    }
  });
});

it('新基底精煉失敗保留原物，舊寶石不影響戰鬥，武器分支各自生效', () => {
  const { character, stash } = makeCharacter();
  const weapon = { ...stash.inventory[0]!, refine: 9,
    baseProgress: { tier: 3, branch: 'speed', fp: 0 } } as const;
  const stock = { ...stash, inventory: [weapon], kafra: 999999, materials: { ...stash.materials, 984: 5 } };
  const failed = performLocalRefine(character, stock, weapon.uid, [], () => 0.9999);
  expect(failed).toMatchObject({ attempted: true, success: false, destroyed: false, newRefine: 9 });
  expect(failed.stash.inventory[0]).toMatchObject(weapon);
  const input = { character, stash: stock, runLevel: 1, passives: {}, runItems: {} };
  const speed = computeBattleStats(input).stats;
  expect(speed.flatAspd).toBe(2);
  const gem = { ...weapon, jewels: ['g.str.4', 'r.bash.3', 'y.bash.haste.4'] };
  expect(computeBattleStats({ ...input, stash: { ...stock, inventory: [gem] } }).stats).toEqual(speed);
  const power = { ...weapon, baseProgress: { ...weapon.baseProgress, branch: 'power' as const } };
  const stats = computeBattleStats({ ...input, stash: { ...stock, inventory: [power] } }).stats;
  expect(stats.flatAspd).toBeUndefined();
  expect(stats.damageMult).toBeCloseTo(speed.damageMult * 1.04);
  expect(stats.haste).toBe(speed.haste);
});

it('死靈卡只在命中時觸發，不再提高固定攻速，兩件尋寶、三件金幣與幸運獨立計入', () => {
  const { character, stash } = makeCharacter();
  const input = { character, stash, runLevel: 1, passives: {}, runItems: {} };
  const baseProgress = { tier: 2, fp: 10, branch: 'defense' } as const;
  const parts = [2207, 2502, 2402].map(itemId => ({ uid: String(itemId), itemId, cards: [null], baseProgress }));
  const fixed = { ...character, equipped: { weapon: 'wep-1', head_top: '2207', garment: '2502', shoes: '2402' } };
  const plain = { ...stash.inventory[0]!, cards: [null] };
  const sets = computeBattleStats({ ...input, character: fixed, stash: { ...stash, inventory: [...parts, plain] } }).stats;
  const two = computeBattleStats({ ...input, character: fixed, stash: { ...stash,
    inventory: [...parts.slice(0, 2), { ...parts[2]!, baseProgress: undefined }, plain] } }).stats;
  const noSet = computeBattleStats({ ...input, character: fixed, stash: { ...stash,
    inventory: [...parts.map(part => ({ ...part, baseProgress: undefined })), { ...plain, cards: [4142] }] } }).stats;
  expect(noSet.flatAspd).toBeUndefined();
  expect(two.flatAspd).toBeUndefined();
  expect(two.haste).toBe(noSet.haste);
  expect(two.luckDiscoveryBonus - noSet.luckDiscoveryBonus).toBeCloseTo(0.05);
  expect(two.zenyMult).toBe(noSet.zenyMult);
  expect(sets.zenyMult - two.zenyMult).toBeCloseTo(0.1);
  expect(sets.luckDiscoveryBonus).toBe(two.luckDiscoveryBonus);
});

it('角色資訊保留道具與逐級乘算的實際倍率，局內一級沒有成長', () => {
  const input = { ...makeCharacter(), runLevel: 3, passives: {}, runItems: RUN_ITEMS,
    agiDexBuff: 0, easyMode: false, expandedContent: false };
  const initial = computeBattleStats({ ...input, runLevel: 1 });
  const current = computeBattleStats(input);
  expect(initial.loadout.damageSources.levelFactor).toBe(1);
  const source = current.loadout.damageSources;
  expect(source.levelSteps).toBe(2);
  expect(source.levelFactor).toBeCloseTo(1.0609);
  expect(source.items).toBeCloseTo(0.18);
  const additive = 1 + source.gear + source.cards + source.talents + source.items + source.passives;
  expect(additive * (1 + source.refine) * source.levelFactor).toBeCloseTo(current.stats.damageMult, 10);
  expect(source.beforeTower).toBe(current.stats.damageMult);
});
