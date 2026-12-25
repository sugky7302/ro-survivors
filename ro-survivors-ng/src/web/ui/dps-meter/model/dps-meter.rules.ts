import type { DpsEntryView, DpsView } from './dps-meter.view';

/** 保留傷害來源及其開始計時的時間。 */
export interface DpsSourceInput {
  readonly key?: string;
  readonly skillKey: string;
  readonly part?: string;
  readonly isBasic?: boolean;
  readonly damage: number;
  readonly maxHit?: number;
  readonly sinceSec?: number;
}

/** 對齊原作 `fC` / `SR` 百分比格式：列表 `<10%` 顯示 1 位小數否則取整數；詳情固定 1 位小數。 */
export function formatDpsPercent(ratio: number, detailed = false): string {
  const pct = Number.isFinite(ratio) ? Math.max(0, Math.min(100, ratio * 100)) : 0;
  const digits = detailed || pct < 10 ? 1 : 0;
  return `${pct.toFixed(digits)}%`;
}

/** 對齊原作 `SR` 的 `min m:ss` 時間格式化。 */
export function formatDamageSince(sinceSec: number): string {
  const safe = Number.isFinite(sinceSec) ? Math.max(0, Math.floor(sinceSec)) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/** 使用全局經過時間計算顯示用 DPS。開場尚未計時時顯示零。 */
export function displayBattleDps(damage: number, elapsedSec: number): number {
  return Number.isFinite(elapsedSec) && elapsedSec > 0 ? damage / elapsedSec : 0;
}

/** 依總傷害排序。各來源與總計共用整場時間，首次命中時間供詳情使用。 */
export function buildDpsViewFromEntries(
  sources: readonly DpsSourceInput[],
  elapsedSec: number,
): DpsView {
  const safeElapsed = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const active = sources
    .filter((entry) => Number.isFinite(entry.damage) && entry.damage > 0)
    .sort((a, b) => b.damage - a.damage);
  const totalDamage = active.reduce((sum, entry) => sum + entry.damage, 0);
  const entries: DpsEntryView[] = active.map((entry) => {
    const since = Number.isFinite(entry.sinceSec) ? Math.max(0, entry.sinceSec!) : 0;
    const maxHit = Number.isFinite(entry.maxHit) ? Math.max(0, entry.maxHit!) : undefined;
    return {
      key: entry.key ?? (entry.part ? `${entry.skillKey}|${entry.part}` : entry.skillKey),
      skillKey: entry.skillKey,
      ...(entry.part ? { part: entry.part } : {}),
      ...(entry.isBasic ? { isBasic: true } : {}),
      damage: entry.damage,
      dps: displayBattleDps(entry.damage, safeElapsed),
      ...(maxHit !== undefined ? { maxHit } : {}),
      sinceSec: since,
      ratio: totalDamage > 0 ? entry.damage / totalDamage : 0,
    };
  });
  return {
    entries,
    totalDamage,
    totalDps: displayBattleDps(totalDamage, safeElapsed),
    elapsedSec: safeElapsed,
  };
}
