import type { DpsEntryView, DpsView } from './dps-meter.view';

/**
 * 即時 DPS 面板純規則，對齊原作 `main-B5fPZH1M.js`：
 * - `Ha(a)`：簡短數值格式（M / k / 整數）
 * - `pC(u, h)`：依傷害占比計算進度條明度
 * - `Dw` / `fC` / `SR`：DPS、最高單擊、相對百分比與首次傷害時間計算
 */

export interface DpsBarStyle {
  readonly light: number;
  readonly dark: boolean;
  readonly full: boolean;
  readonly background: string;
}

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

/** 沿用傷害占比配色。深藍滿列維持白字，填色明度至多 54%，確保文字達到 4.5:1。 */
export function computeDpsBarStyle(ratio: number, fillPct: number): DpsBarStyle {
  const sharePct = Number.isFinite(ratio) ? Math.max(0, Math.min(100, ratio * 100)) : 0;
  const light = Math.round(82 - 46 * Math.min(1, sharePct / 60));
  const dark = light < 60;
  const full = dark && fillPct >= 100;
  return {
    light,
    dark,
    full,
    background: `hsl(222, 62%, ${full ? Math.min(light, 54) : light}%)`,
  };
}

/**
 * 依原作 `Dw` / `fC` / `SR` 規則，由各來源傷害紀錄組裝即時 `DpsView`：
 * - 過濾 `< 1` 的項目並依總傷害由高至低排序
 * - 計算相對百分比 `ratio = damage / totalDamage`
 * - 計算單項 DPS `damage / Math.max(1, elapsedSec - sinceSec)` 與總 DPS `totalDamage / Math.max(1, elapsedSec)`
 * - 保留 `maxHit` 與 `sinceSec` 供詳情顯示
 */
export function buildDpsViewFromEntries(
  sources: readonly DpsSourceInput[],
  elapsedSec: number,
): DpsView {
  const safeElapsed = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const active = sources
    .filter((entry) => Number.isFinite(entry.damage) && entry.damage >= 1)
    .sort((a, b) => b.damage - a.damage);
  const totalDamage = active.reduce((sum, entry) => sum + entry.damage, 0);
  const totalDuration = Math.max(1, safeElapsed);
  const entries: DpsEntryView[] = active.map((entry) => {
    const since = Number.isFinite(entry.sinceSec) ? Math.max(0, entry.sinceSec!) : 0;
    const duration = Math.max(1, safeElapsed - since);
    const maxHit = Number.isFinite(entry.maxHit) ? Math.max(0, entry.maxHit!) : undefined;
    return {
      key: entry.key ?? (entry.part ? `${entry.skillKey}|${entry.part}` : entry.skillKey),
      skillKey: entry.skillKey,
      ...(entry.part ? { part: entry.part } : {}),
      ...(entry.isBasic ? { isBasic: true } : {}),
      damage: entry.damage,
      dps: entry.damage / duration,
      ...(maxHit !== undefined ? { maxHit } : {}),
      sinceSec: since,
      ratio: totalDamage > 0 ? entry.damage / totalDamage : 0,
    };
  });
  return {
    entries,
    totalDamage,
    totalDps: totalDamage > 0 ? totalDamage / totalDuration : 0,
    elapsedSec: safeElapsed,
  };
}
