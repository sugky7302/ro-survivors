import { describe, expect, it } from 'vitest';
import { normalizeAccountStash, type AccountStash } from '@entities/account-stash';
import {
  DEFAULT_CHARACTER_LOOK,
  createCharacter,
  initialStats,
  type Character,
} from '@entities/character';

import { buildBattleStatBreakdown, formatCriticalYield, formatDoubleCastYield, STAT_BREAKDOWN_KEYS } from './battle-stat-breakdown';
import { computeBattleStats } from './player/player-init';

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
  // 1104 是武器、2357 是護甲，兩件都穿上，並在武器上插一張卡片（4004 Drops）。
  const inventory = [
    { uid: 'wep-1', itemId: 1104, quality: 3, refine: 2, cards: [4004] },
    { uid: 'arm-1', itemId: 2357, quality: 2, cards: [] },
  ];
  return {
    character: {
      ...base,
      level: 30,
      stats: base.stats,
      equipped: { ...base.equipped, weapon: 'wep-1', armor: 'arm-1' },
    },
    stash: normalizeAccountStash({ inventory, cards: { 4004: 1 } }),
  };
}

const RUN_ITEMS = { p_dmg: { stacks: 1, vals: [0.18] } };
const PASSIVES = { sword_mastery: 2 };

describe('角色資訊分項（使用者 2026-12-08）', () => {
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
    // 局內等級成長（第 6 等 → +15% 傷害）也落在局內。
    expect(byKey.get('maxHp')?.run).toBeGreaterThan(0);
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

  it('暴擊效益只列機率大於 0 的階，以「倍率x．機率%」由低階到高階，倍率最多三位小數', () => {
    expect(formatCriticalYield(0.036, 1.5, 'zh-TW')).toBe('1.5x．3.6%');
    expect(formatCriticalYield(1.5, 1.5, 'zh-TW')).toBe('1.5x．50% | 2.5x．50%');
    // 暴擊傷害 +15%：沿用戰鬥公式 1.5×1.1=1.65、2.5×1.1=2.75。
    expect(formatCriticalYield(1.5, 1.65, 'zh-TW')).toBe('1.65x．50% | 2.75x．50%');
    // 暴擊傷害 +25%：1.75x 與 2.917x（2.5×1.1666…），尾端多餘的 0 會去除。
    expect(formatCriticalYield(1.5, 1.75, 'zh-TW')).toBe('1.75x．50% | 2.917x．50%');
  });

  it('雙重詠唱效益只列機率大於 0 的 2x／3x／4x，全部為 0 顯示「—」', () => {
    expect(formatDoubleCastYield(0.35, 'zh-TW')).toBe('2x．35%');
    expect(formatDoubleCastYield(2.5, 'zh-TW')).toBe('3x．50% | 4x．50%');
    expect(formatDoubleCastYield(0, 'zh-TW')).toBe('—');
    // 機率最多一位小數。
    expect(formatDoubleCastYield(0.333, 'zh-TW')).toBe('2x．33.3%');
  });
});
