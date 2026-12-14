import { OVERFLOW_CRIT_BASE } from '../../combat/combat-overflow';
import type { Character } from '../character.types';
import type { BattlePlayerStats, BattleStatBreakdownRow } from './stats.types';
import { computeBattleStats, type ComputeStatsInput } from './compute-battle-stats';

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

/** 指定來源欄位、顯示單位及相對加成的基準值。 */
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
export function buildBattleStatBreakdown(input: StatBreakdownInput, stages?: ReturnType<typeof computeStatStages>): readonly BattleStatBreakdownRow[] {
  const { battleStats, ...computeInput } = input;
  const { baseOnly, withGear } = stages ?? computeStatStages(computeInput);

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

/** 供外部呼叫者傳入各項原始來源，不含已結算的戰鬥總值。 */
export type StatBreakdownSources = ComputeStatsInput;
