import { expect, it } from 'vitest';
import type { BattlePickerChoice } from './battle-state';
import { pickerSkillEffects } from './picker-effect-rows';

/** 建立只含效果描述與目前加成的火箭術升級卡。 */
function upgradeChoice(lines: BattlePickerChoice['lines']): BattlePickerChoice {
  return { id: 'up:firebolt:targets:2', kind: 'upgrade_skill', targetId: 'firebolt', rarity: 2,
    titleKey: 'Fire Bolt', descriptionKey: 'skill.picker.level', icon: 'mg_firebolt', lines };
}

it('多效果強化分別格式化目標數和傷害，目前為零仍保留數字', () => {
  const choice = upgradeChoice([
    { part: { aspect: 'targets', amount: 2 }, current: 0, base: 0 },
    { part: { aspect: 'dmg', amount: 0.25 }, current: 0.18, base: 0 },
  ]);
  expect(pickerSkillEffects(choice, undefined, (key) => key, 'zh-TW')).toEqual({
    effectRows: [
      { label: 'skill.tooltip.targets', amount: '+2', current: '+0', after: '+2' },
      { label: 'global.runItemEffect.damage.label', amount: '+25%', current: '+18%', after: '+43%' },
    ],
    lines: [],
  });
});

it('舊快照若缺少數值行，從升級欄位恢復，複合片段分列', () => {
  const persisted = { ...upgradeChoice(undefined), aspect: 'count', amount: 1 } as const;
  expect(pickerSkillEffects(persisted, undefined, (key) => key, 'en').effectRows).toEqual([
    { label: 'skill.tooltip.targets', amount: '+1', current: '+0', after: '+1' },
  ]);
  const composite = upgradeChoice([{
    part: { aspect: 'targets', amount: 0, parts: [
      { aspect: 'targets', amount: 1 },
      { aspect: 'dmg', amount: 0.18 },
      { aspect: 'effect', amount: 0, text: 'Efecto más fuerte' },
    ] },
    current: 2, base: 0,
  }]);
  expect(pickerSkillEffects(composite, undefined, (key) => key, 'en')).toEqual({
    effectRows: [
      { label: 'skill.tooltip.targets', amount: '+1', current: '+2', after: '+3' },
      { label: 'global.runItemEffect.damage.label', amount: '+18%', current: '+0%', after: '+18%' },
    ],
    lines: ['Efecto más fuerte'],
  });
});
