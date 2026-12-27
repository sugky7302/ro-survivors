import type { Translator } from '@web/adapters/locale';
import type { QualityTooltipContent, StatDeltaRow } from '@web/ui/controls';

export const RunItemTooltipSlot = {
  Potion: 'potion',
  Elixir: 'elixir',
  Blessing: 'blessing',
  Dish: 'dish',
  Skill: 'skill',
} as const;

/** 局內道具的固定槽位，另包含技能。 */
export type RunItemTooltipSlot = (typeof RunItemTooltipSlot)[keyof typeof RunItemTooltipSlot];

/** 顯示既有道具或寶箱卡時使用的資料。 */
interface RunItemTooltipInput {
  readonly slot: RunItemTooltipSlot;
  readonly title: string;
  readonly icon?: string;
  readonly runItemId?: string;
  readonly quality: number;
  readonly lines: readonly string[];
  readonly effectRows?: readonly StatDeltaRow[];
  readonly stacks?: number;
  readonly cooldown?: { readonly currentMs: number; readonly totalMs: number };
}

/** 依原作顯示品質、類別和累積效果，並提供層數或技能冷卻。 */
export function runItemTooltip(item: RunItemTooltipInput, t: Translator): QualityTooltipContent {
  const category = t('hud.runTooltip.category.' + item.slot);
  const rows = [];
  if (item.stacks !== undefined) {
    rows.push({ label: t('hud.runTooltip.stacks'), value: String(item.stacks) });
  }
  if (item.cooldown && item.cooldown.totalMs > 0) {
    rows.push({
      label: t('hud.runTooltip.cooldown'),
      value: t('hud.runTooltip.cooldownValue', {
        remaining: Math.ceil(item.cooldown.currentMs / 100) / 10,
        total: Math.ceil(item.cooldown.totalMs / 100) / 10,
      }),
    });
  }
  return {
    title: item.title,
    quality: item.quality,
    body: {
      icon: item.icon,
      runItemId: item.runItemId,
      subtitle: t('hud.runTooltip.categoryForRun', { category }),
      ...(item.slot === RunItemTooltipSlot.Skill ? { maxViewportWidth: 360 } : {}),
      lines: item.lines,
      ...(item.effectRows?.length ? { effectRows: item.effectRows } : {}),
      rows,
    },
  };
}
