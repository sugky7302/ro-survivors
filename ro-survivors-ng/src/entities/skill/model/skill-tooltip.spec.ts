import { describe, expect, it } from 'vitest';
import type { Translator } from '@shared/lib/i18n';
import { formatSkillTooltipStats } from './skill-tooltip';
import type { SkillTooltipStat } from './skill-tooltip-stats';

/** 以簡短樣式模擬會插入數值參數的技能語句。 */
const translate: Translator = (key, args) => key === 'skill.tooltip.cappedValue'
  ? `${args?.['value']}（已達上限）`
  : `${args?.['total']}（${args?.['bonus']}）`;

describe('技能提示數值格式', () => {
  it.each([
    ['skill.tooltip.targets', 3, 2],
    ['skill.tooltip.hitsPerTarget', 4, 3],
    ['skill.tooltip.projectiles', 5, 2],
  ] as const)('%s 只顯示實際數字', (labelKey, value, bonus) => {
    const stat: SkillTooltipStat = { labelKey, value, bonus, capped: true };
    expect(formatSkillTooltipStats([stat], 'zh-TW', translate)).toEqual([{ label: labelKey, value: String(value) }]);
    expect(stat.bonus).toBe(bonus);
  });

  it('保留持續時間增量、範圍上限與其他計數的格式', () => {
    const rows = formatSkillTooltipStats([
      { labelKey: 'skill.tooltip.duration', value: 2.5, bonus: 0.25, format: 'seconds' },
      { labelKey: 'skill.tooltip.area', value: 0.8, format: 'modifier', capped: true },
      { labelKey: 'skill.tooltip.orbs', value: 3, bonus: 1 },
    ], 'en', translate);
    expect(rows.map(({ value }) => value)).toEqual(['2.5 s（+25%）', '+80%（已達上限）', '3（+1）']);
  });
});
