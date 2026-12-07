import type { DpsEntryView, DpsView } from './dps-meter.view';

/**
 * 即時 DPS 面板純規則，對齊原作 `main-B5fPZH1M.js`：
 * - `Ha(a)`：簡短數值格式（M / k / 整數）
 * - `pC(u, h)`：進度條明度與 `.dark` / `.full` 文字配色切換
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

/** 對齊原作 `Ha(a)`：`>=1e6` 取 1 位小數 `M`、`>=1e4` 取整數 `k`、`>=1e3` 取 1 位小數 `k`、其餘四捨五入。 */
export function formatCompactDamage(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (safe >= 1e6) return `${(safe / 1e6).toFixed(1)}M`;
  if (safe >= 1e4) return `${Math.round(safe / 1e3)}k`;
  if (safe >= 1e3) return `${(safe / 1e3).toFixed(1)}k`;
  return String(Math.round(safe));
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

/** 對齊原作 `pC(u, h)`：依占總傷害百分比決定明度（36..82%），深底時反白文字。 */
export function computeDpsBarStyle(ratio: number, fillPct: number): DpsBarStyle {
  const sharePct = Number.isFinite(ratio) ? Math.max(0, Math.min(100, ratio * 100)) : 0;
  const light = Math.round(82 - 46 * Math.min(1, sharePct / 60));
  const dark = light < 60;
  const full = dark && fillPct > 80;
  return {
    light,
    dark,
    full,
    background: `hsl(222, 62%, ${light}%)`,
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
