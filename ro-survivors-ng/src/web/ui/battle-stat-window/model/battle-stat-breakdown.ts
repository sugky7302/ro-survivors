export {
  STAT_BREAKDOWN_KEYS, type StatBreakdownKey, type StatBreakdownInput, buildBattleStatBreakdown,
  computeStatStages, type StatBreakdownSources, type BattleStatBreakdownRow,
} from '@game/stages';
import { overflowCriticalMultiplier, overflowOutcomes } from '@game/characters';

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
