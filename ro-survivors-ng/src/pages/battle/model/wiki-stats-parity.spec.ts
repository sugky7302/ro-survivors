/**
 * D8 wiki 素質計算機（evaluateWikiCalculator）與戰鬥核心屬性終算（computeBattleStats / MJ）一致性比對測試。
 * 涵蓋多組素質（含超過 50 點 P0 軟上限）、多套精煉武器／防具／盾牌裝備與一轉／二轉職階。
 * 證據：build/main-B5fPZH1M.js `jv()` @1011610、`wk-calc-out` @1023638；build/soul_linker-JI7_ZzFw.js `MJ` / `P0` / `xr` / `xJ` / `VP` @2488481。
 */

import { describe, expect, it } from 'vitest';

import type { GearInstance } from '@entities/account-stash';
import { normalizeAccountStash } from '@entities/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';
import type { CharacterStats } from '@entities/character';
import { computeRefinedBaseStats, defToDamageReduction, getGearStatEffects } from '@entities/item';
import { evaluateWikiCalculator } from '@widgets/wiki';

import { castTimeSeconds } from './battle-constants';
import { computeBattleStats } from './player/player-init';

interface ParityScenario {
  readonly label: string;
  readonly job: 'swordsman' | 'archer' | 'mage';
  readonly promotion?: 'knight' | 'hunter' | 'wizard';
  readonly stats: CharacterStats;
  readonly gear: readonly { readonly slot: 'weapon' | 'armor' | 'shield'; readonly inst: GearInstance }[];
}

const SCENARIOS: readonly ParityScenario[] = [
  {
    label: '一轉劍士・低等無裝備',
    job: 'swordsman',
    stats: { str: 15, agi: 12, vit: 10, int: 5, dex: 10, luk: 8 },
    gear: [],
  },
  {
    label: '一轉劍士・高 STR (>50 軟上限 P0) ＋ 精煉雙手劍與鎧甲',
    job: 'swordsman',
    stats: { str: 80, agi: 35, vit: 45, int: 10, dex: 25, luk: 20 },
    gear: [
      {
        slot: 'weapon',
        inst: { uid: 'w-claymore', itemId: 1163, quality: 1, refine: 6, tier: 2, ilvl: 40, affixes: [], cards: [] },
      },
      {
        slot: 'armor',
        inst: { uid: 'a-plate', itemId: 2316, quality: 1, refine: 4, tier: 2, ilvl: 40, affixes: [], cards: [] },
      },
    ],
  },
  {
    label: '一轉弓手・高 DEX (>50 軟上限 P0) ＋ 精煉弓',
    job: 'archer',
    stats: { str: 20, agi: 70, vit: 20, int: 10, dex: 90, luk: 40 },
    gear: [
      {
        slot: 'weapon',
        inst: { uid: 'w-bow', itemId: 1714, quality: 1, refine: 7, tier: 2, ilvl: 45, affixes: [], cards: [] },
      },
    ],
  },
  {
    label: '一轉法師・高 INT (>50 軟上限 P0) ＋ 精煉法杖與盾牌',
    job: 'mage',
    stats: { str: 5, agi: 20, vit: 25, int: 95, dex: 65, luk: 15 },
    gear: [
      {
        slot: 'weapon',
        inst: { uid: 'w-rod', itemId: 1615, quality: 1, refine: 5, tier: 2, ilvl: 45, affixes: [], cards: [] },
      },
      {
        slot: 'shield',
        inst: { uid: 's-buckler', itemId: 2104, quality: 1, refine: 5, tier: 2, ilvl: 45, affixes: [], cards: [] },
      },
    ],
  },
  {
    label: '二轉騎士・多件高精煉裝備（驗證 rank=2 1.25x 跳階與防禦減傷）',
    job: 'swordsman',
    promotion: 'knight',
    stats: { str: 65, agi: 55, vit: 60, int: 15, dex: 40, luk: 30 },
    gear: [
      {
        slot: 'weapon',
        inst: { uid: 'w-kn', itemId: 1163, quality: 1, refine: 9, tier: 3, ilvl: 70, affixes: [], cards: [] },
      },
      {
        slot: 'armor',
        inst: { uid: 'a-kn', itemId: 2316, quality: 1, refine: 7, tier: 3, ilvl: 70, affixes: [], cards: [] },
      },
    ],
  },
  {
    label: '二轉巫師・極限雙攻與高迴避／高暴擊',
    job: 'mage',
    promotion: 'wizard',
    stats: { str: 10, agi: 99, vit: 30, int: 99, dex: 99, luk: 99 },
    gear: [
      {
        slot: 'weapon',
        inst: { uid: 'w-wz', itemId: 1615, quality: 1, refine: 8, tier: 3, ilvl: 70, affixes: [], cards: [] },
      },
    ],
  },
];

describe('D8 wiki 素質計算機與戰鬥核心 computeBattleStats 一致性比對', () => {
  for (const sc of SCENARIOS) {
    it(`完全一致：${sc.label}`, () => {
      const baseChar = createCharacter(
        { name: 'ParityHero', job: sc.job, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
        { id: `parity-${sc.job}`, createdAt: 1, characters: [] },
      );
      const equipped: Record<string, string> = {};
      for (const g of sc.gear) equipped[g.slot] = g.inst.uid;

      const battle = computeBattleStats({
        character: {
          ...baseChar,
          stats: sc.stats,
          equipped,
          ...(sc.promotion ? { promotion: sc.promotion } : {}),
        },
        stash: normalizeAccountStash({ inventory: sc.gear.map((g) => g.inst) }),
        runLevel: 1,
        passives: {},
        runItems: {},
      });

      // 由實際穿戴裝備算出傳給 wiki 計算機的 gearAtk / gearMatk / gearDef 與六維加成
      let gearAtk = 0;
      let gearMatk = 0;
      let gearDef = 0;
      const gearPrimary = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
      for (const g of sc.gear) {
        const refined = computeRefinedBaseStats(g.inst);
        gearAtk += refined.atk;
        gearMatk += refined.matk;
        gearDef += refined.def;
        for (const eff of getGearStatEffects(g.inst)) {
          if (eff.stat === 'atk') gearAtk += eff.value;
          else if (eff.stat === 'matk') gearMatk += eff.value;
          else if (eff.stat === 'def') gearDef += eff.value;
          else if (eff.stat in gearPrimary) gearPrimary[eff.stat as keyof typeof gearPrimary] += eff.value;
        }
      }

      const wiki = evaluateWikiCalculator({
        str: sc.stats.str + gearPrimary.str,
        agi: sc.stats.agi + gearPrimary.agi,
        vit: sc.stats.vit + gearPrimary.vit,
        int: sc.stats.int + gearPrimary.int,
        dex: sc.stats.dex + gearPrimary.dex,
        luk: sc.stats.luk + gearPrimary.luk,
        gearAtk,
        gearMatk,
        gearDef,
        jobRank: sc.promotion ? 2 : 1,
      });

      expect(wiki.meleeAtk).toBe(Math.round(battle.stats.atk));
      expect(wiki.rangedAtk).toBe(Math.round(battle.stats.atkRanged));
      expect(wiki.matk).toBe(Math.round(battle.stats.matk));
      expect(wiki.powerMelee).toBeCloseTo(battle.derived.powerMelee, 3);
      expect(wiki.powerRanged).toBeCloseTo(battle.derived.powerRanged, 3);
      expect(wiki.powerMagic).toBeCloseTo(battle.derived.powerMagic, 3);
      expect(wiki.regen).toBeCloseTo(battle.stats.regen, 2);
      expect(wiki.potionMult).toBeCloseTo(battle.stats.potionMult, 4);
      expect(wiki.critPct).toBeCloseTo(battle.stats.critChance * 100, 1);
      expect(wiki.fleePct).toBeCloseTo(battle.stats.flee * 100, 1);
      expect(wiki.doubleCastPct).toBeCloseTo(battle.stats.doubleChance * 100, 2);
      expect(wiki.haste).toBeCloseTo(battle.stats.haste * 100, 1);
      expect(wiki.drPct).toBeCloseTo(defToDamageReduction(battle.stats.def) * 100, 1);
      expect(wiki.singleCastSec).toBeCloseTo(castTimeSeconds(2, 'single', battle.stats.dex, battle.stats.castHaste), 2);
      expect(wiki.areaCastSec).toBeCloseTo(castTimeSeconds(5, 'area', battle.stats.dex, battle.stats.castHaste), 2);
    });
  }
});
