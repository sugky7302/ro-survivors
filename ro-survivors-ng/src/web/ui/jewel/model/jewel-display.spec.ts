import { expect, it } from 'vitest';
import { formatJewelLabel, formatJewelValue } from '@web/ui/jewel';
import { JEWEL_UTILITY_LABELS } from '@game/items';

it('舊版寶石介面以技能語系鍵和單手倍率顯示遊戲資料', () => {
  expect(formatJewelLabel('r.basic-mage.3', key => key)).toBe('equipment.sockets.color.ruby · equipment.affix.basic');
  expect(formatJewelLabel('y.shield_bash.pierce.4', key => key))
    .toBe(`equipment.sockets.color.citrine · skill.shieldBash.name (${JEWEL_UTILITY_LABELS.pierce})`);
  expect(formatJewelValue('r.bash.2')).toBe('+6%');
  expect(formatJewelValue('r.bash.4')).toBe('+12%');
  expect(formatJewelLabel('unknown', key => key)).toBe('unknown');
  expect(formatJewelValue('unknown')).toBe('');
});
