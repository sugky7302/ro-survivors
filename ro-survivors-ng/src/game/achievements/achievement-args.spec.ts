import { expect, it } from 'vitest';
import { ACHIEVEMENT_CATALOG, achievementArgs } from './achievement.rules';

it('成就通知使用已翻譯的地圖、怪物和數值參數', () => {
  const entry = { ...ACHIEVEMENT_CATALOG[0]!, vars: {
    s: 'stage.prontera.name', m: { monsterId: 'poring' }, n: 3, list: { monsterIds: ['poring'] },
  } };
  expect(achievementArgs(entry, () => '普隆德拉原野', () => '波利')).toEqual({
    s: '普隆德拉原野', m: '波利', n: 3, list: '波利',
  });
});
