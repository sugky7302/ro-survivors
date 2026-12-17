import { expect, it } from 'vitest';
import { supportedLocales } from '@web/adapters/locale';
import type { BattleViewContext } from '../battle-view-context';
import { buildSkillTooltipDetails } from './skill-tooltip';

it.each(supportedLocales)('%s 普攻只以冷卻呈現攻擊週期，保留溢出轉傷與暴擊收益', locale => {
  const context = {
    translate: { locale: () => locale },
    label: (key: string) => key,
    state: { player: { stats: { agi: 400 } } },
    simulator: {
      getSharedSkillUpgrades: () => undefined,
      getSkillTalents: () => [],
      getSkillTooltipStats: () => ({
        damagePerHit: 100, damageBonus: 0, cooldownMs: 140, baseCooldownMs: 140, detail: [], effects: [],
        overflow: { critChance: 0.1, critMultiplier: 2, doubleChance: 0, attack: { damageMultiplier: 2.08 } },
      }),
    },
  } as unknown as BattleViewContext;
  const { rows } = buildSkillTooltipDetails(context, {
    id: 'atk_rod', isBasic: true, level: 1, cooldownMs: 0, maxCooldownMs: 140, history: [],
    mods: { dmg: 0, cd: 0, area: 0, reach: 0, count: 0, targets: 0, pierce: 0, speed: 0, duration: 0, effect: 0 },
  });
  const labels = rows?.map(row => row.label);
  expect(labels).toContain('battle.ui.cooldown');
  expect(labels).toContain('battle.overflow.basicCritical');
  expect(rows).toContainEqual({ label: 'skill.timing.bonus', value: '+108%' });
  expect(labels).not.toContain('skill.timing.attack');
  expect(labels).not.toContain('skill.timing.speed');
  expect(labels).not.toContain('battle.stats.attackSpeed');
});
