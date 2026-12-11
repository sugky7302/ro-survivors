import { getGearEffect } from '@entities/item';

import type { GearEffectState } from '@widgets/battle-arena';

/** HUD 顯示用的裝備效果計數。 */
export interface GearEffectBadge {
  readonly id: string;
  /** 效果名稱的語言 key（`equipEffect.<id>.name`）。 */
  readonly nameKey: string;
  /** 本局累計觸發次數。 */
  readonly triggered: number;
  /** 可觸發計數的累積值（例如囤積 3/5）；沒有累積制的效果為 undefined。 */
  readonly progress?: { readonly current: number; readonly target: number };
}

/** 需要顯示累積進度的效果與其目標值。 */
const PROGRESS_EFFECTS: Readonly<Record<string, { readonly counter: string; readonly param: string }>> = {
  hoard: { counter: 'hoard', param: 'everyGems' },
  artisan_strike: { counter: 'artisan_strike', param: 'everyHits' },
};

/**
 * 由效果狀態產生 HUD 徽章。只列出已觸發過的效果，以及有累積進度可顯示的效果，
 * 讓畫面保持精簡。
 */
export function buildGearEffectBadges(
  ids: readonly string[], state: GearEffectState | undefined,
): readonly GearEffectBadge[] {
  if (!state || ids.length === 0) return [];
  const badges: GearEffectBadge[] = [];
  for (const id of ids) {
    const effect = getGearEffect(id);
    if (!effect) continue;
    const triggered = state.totals[id] ?? 0;
    const progressSpec = PROGRESS_EFFECTS[id];
    const current = progressSpec ? state.counters[progressSpec.counter] ?? 0 : undefined;
    const target = progressSpec ? Math.round(effect.params[progressSpec.param] ?? 0) : undefined;
    const hasProgress = current !== undefined && target !== undefined && target > 0;
    if (triggered === 0 && !hasProgress) continue;
    badges.push({
      id,
      nameKey: effect.name,
      triggered,
      ...(hasProgress ? { progress: { current, target } } : {}),
    });
  }
  return badges;
}
