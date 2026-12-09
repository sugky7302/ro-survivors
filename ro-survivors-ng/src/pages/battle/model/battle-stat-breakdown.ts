/**
 * 戰鬥中的角色資訊分項（使用者 2026-12-08 的要求）。
 *
 * 視窗要把每一項數值拆成「角色自帶／裝備加成／局內加成／總計」四欄，
 * 而且總計必須就是戰鬥實際使用的那一份 `BattlePlayerStats`。做法是**重跑同一支**
 * `computeBattleStats()` 三次，而不是另外寫一套公式：
 *
 * 1. 角色自帶：拿掉裝備、局內等級成長、升級卡、局內道具與祝福後重算（只留素質、天賦、職業、寵物、成就）。
 * 2. 裝備加成：把裝備裝回去再算一次，兩者相減就是裝備（含精煉、卡片、寶石）的貢獻。
 * 3. 局內加成：以戰鬥實際值減去上一步，剩下的都算局內（升級卡、局內道具、料理、祝福、神祇、
 *    無盡之塔強化等）。因此三欄相加**必然**等於戰鬥實際值。
 *
 * 顯示時四捨五入成整數，並把進位差額補在局內欄，讓畫面上的三個分項相加剛好等於總計。
 */

import type { AccountStash } from '@entities/account-stash';
import type { AchievementProgress, PerkId } from '@entities/achievement';
import { OVERFLOW_CRIT_BASE, overflowCriticalMultiplier, overflowOutcomes, type Character } from '@entities/character';
import type { PetCollection } from '@entities/pet';

import type { BattlePlayerStats, BattleStatBreakdownRow } from './battle-state';
import { computeBattleStats, type ComputeStatsInput } from './player-init';
import type { PassiveProgress } from './passive-upgrade';

export type { BattleStatBreakdownRow };

/** 屬性分項可用的列。順序即畫面順序：六項素質、再來是衍生數值。 */
export const STAT_BREAKDOWN_KEYS = [
  'str', 'agi', 'vit', 'int', 'dex', 'luk',
  'maxHp', 'atk', 'matk', 'armor',
  'critChance', 'critMult', 'damageMult', 'damageReduction',
  'haste', 'castHaste', 'speedMult', 'pickupRadius', 'flee', 'doubleChance',
] as const;

/** 屬性分項的列鍵。 */
export type StatBreakdownKey = (typeof STAT_BREAKDOWN_KEYS)[number];

/** 建立分項所需的輸入（與 `computeBattleStats()` 相同，另外加上戰鬥實際值）。 */
export interface StatBreakdownInput extends ComputeStatsInput {
  /** 戰鬥實際使用、已含塔強化與神祇修正的數值。 */
  readonly battleStats: BattlePlayerStats;
}

interface RowSpec {
  readonly key: StatBreakdownKey;
  readonly unit: 'flat' | 'percent';
  /**
   * 顯示前先減去的基準值。傷害加成與移動速度以 100% 為不增不減，
   * 減去 1 後顯示為相對加成：無加成為 0%，低於原本時為負值。
   */
  readonly baseline?: number;
}

/**
 * 每一列的來源欄位與單位。百分比欄位在結算裡是 0.xx 的小數（例如 `critChance = 0.15`），
 * 顯示時乘 100；`critMult` 是倍率（1.5 倍＝150%），同樣乘 100。
 */
const ROW_SPECS: readonly RowSpec[] = [
  { key: 'str', unit: 'flat' },
  { key: 'agi', unit: 'flat' },
  { key: 'vit', unit: 'flat' },
  { key: 'int', unit: 'flat' },
  { key: 'dex', unit: 'flat' },
  { key: 'luk', unit: 'flat' },
  { key: 'maxHp', unit: 'flat' },
  { key: 'atk', unit: 'flat' },
  { key: 'matk', unit: 'flat' },
  { key: 'armor', unit: 'flat' },
  { key: 'critChance', unit: 'percent' },
  { key: 'critMult', unit: 'percent', baseline: OVERFLOW_CRIT_BASE },
  { key: 'damageMult', unit: 'percent', baseline: 1 },
  { key: 'damageReduction', unit: 'percent' },
  { key: 'haste', unit: 'percent' },
  { key: 'castHaste', unit: 'percent' },
  { key: 'speedMult', unit: 'percent', baseline: 1 },
  { key: 'pickupRadius', unit: 'flat' },
  { key: 'flee', unit: 'percent' },
  { key: 'doubleChance', unit: 'percent' },
];

/** 取得角色資訊與升級卡共用的顯示基準。 */
export function battleStatDisplayBaseline(key: keyof BattlePlayerStats): number {
  return ROW_SPECS.find((row) => row.key === key)?.baseline ?? 0;
}

/** 把統計值換成顯示用的整數（先減去基準值，百分比再乘 100）。 */
function toDisplay(
  stats: BattlePlayerStats,
  key: StatBreakdownKey,
  unit: 'flat' | 'percent',
  baseline = 0,
): number {
  const raw = stats[key] - baseline;
  return Math.round(unit === 'percent' ? raw * 100 : raw);
}

/**
 * 產生四欄分項。
 *
 * 三欄相加必定等於總計，總計必定等於 `battleStats`（戰鬥實際值）；
 * 進位造成的 ±1 差額會補在局內欄，畫面上不會出現「分項加起來和總計不一樣」。
 */
export function buildBattleStatBreakdown(input: StatBreakdownInput): readonly BattleStatBreakdownRow[] {
  const { battleStats, ...computeInput } = input;
  const { baseOnly, withGear } = computeStatStages(computeInput);

  return ROW_SPECS.map(({ key, unit, baseline }) => {
    const base = toDisplay(baseOnly, key, unit, baseline);
    const gear = toDisplay(withGear, key, unit, baseline) - base;
    const total = toDisplay(battleStats, key, unit, baseline);
    return { key, base, gear, run: total - base - gear, total, unit };
  });
}

/**
 * 重跑 `computeBattleStats()` 取得「角色自帶」與「裝備加成」兩個階段的數值。
 *
 * 角色資訊的四欄分項與攻擊速度都共用這份算法，避免兩邊算出不同的基準。
 */
export function computeStatStages(input: ComputeStatsInput): {
  readonly baseOnly: BattlePlayerStats;
  readonly withGear: BattlePlayerStats;
} {
  // 角色自帶：清空裝備與所有局內來源。
  const baseOnly = computeBattleStats({
    ...input,
    character: withoutEquipment(input.character),
    activePerks: [],
    runLevel: 1,
    passives: {},
    runItems: {},
    agiDexBuff: 0,
  }).stats;

  // 裝備加成：把裝備裝回去，其餘局內來源仍然清空。
  const withGear = computeBattleStats({
    ...input,
    activePerks: [],
    runLevel: 1,
    passives: {},
    runItems: {},
    agiDexBuff: 0,
  }).stats;

  return { baseOnly, withGear };
}

/** 回傳沒有任何裝備的角色（其他欄位保持不變）。 */
function withoutEquipment(character: Character): Character {
  return { ...character, equipped: {} };
}

/** 依語系格式化效益的機率：最多一位小數並去掉多餘的 0。 */
function yieldPercent(locale: string, chance: number): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(chance * 100) + '%';
}

/** 格式化暴擊效益：只列機率大於 0 的暴擊階，以「倍率x．機率%」由低階到高階排列，與雙重詠唱效益一致。
 * 倍率沿用戰鬥實際使用的公式，最多三位小數（暴擊傷害 +15% 時為 1.65x／2.75x）。 */
export function formatCriticalYield(critChance: number, critMultiplier: number, locale: string): string {
  const multFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format;
  return overflowOutcomes(critChance)
    .filter(({ count, chance }) => count > 0 && chance > 0)
    .map(({ count, chance }) =>
      `${multFormat(overflowCriticalMultiplier(count, critMultiplier))}x．${yieldPercent(locale, chance)}`)
    .join(' | ');
}

/** 格式化雙重詠唱效益：只列機率大於 0 的 2x／3x／4x，全部為 0 顯示「—」。 */
export function formatDoubleCastYield(doubleChance: number, locale: string): string {
  const parts = overflowOutcomes(doubleChance, 3)
    .filter(({ count, chance }) => count >= 1 && chance > 0)
    .map(({ count, chance }) => `${1 + count}x．${yieldPercent(locale, chance)}`);
  return parts.length ? parts.join(' | ') : '—';
}

/** 提供給測試與呼叫端的輸入別名，避免直接相依 `ComputeStatsInput` 的欄位順序。 */
export type StatBreakdownSources = {
  readonly character: Character;
  readonly stash: AccountStash;
  readonly pets?: PetCollection;
  readonly achievementProgress?: AchievementProgress;
  readonly activePerks?: readonly PerkId[];
  readonly runLevel: number;
  readonly passives: Readonly<Record<string, PassiveProgress>>;
  readonly runItems: Readonly<Record<string, { readonly stacks: number; readonly vals: readonly number[] }>>;
  readonly agiDexBuff?: number;
  readonly easyMode?: boolean;
  readonly expandedContent?: boolean;
};
