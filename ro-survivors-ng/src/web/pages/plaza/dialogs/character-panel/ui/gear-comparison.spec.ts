import { expect, it } from 'vitest';
import { compareGearStats } from './gear-comparison';

it('增益與損失都先列固定再列隨機，區內不按數值或翻譯文字排序', () => {
  const gear = {
    itemId: 1104, cards: [], qualityUpgrade: { version: 1 as const, fixedCount: 2, randomCount: 2, socketQuality: 2 },
  };
  const current = { ...gear, uid: 'current', affixes: [
    { stat: 'luk', value: 8 }, { stat: 'vit', value: 3 },
    { stat: 'agi', value: 5 }, { stat: 'str', value: 2 },
  ] };
  const other = { ...gear, uid: 'other', affixes: [] };
  const expected = ['+3 vit', '+8 luk', '+2 str', '+5 agi'];
  /** 省略語系鍵前綴，以便核對各項屬性的先後。 */
  const label = (key: string) => key.split('.').at(-1)!;
  expect(compareGearStats(other, current, label).gain).toEqual(expected);
  expect(compareGearStats(current, other, label).lose).toEqual(expected);
});
