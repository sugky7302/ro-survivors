import { expect, it } from 'vitest';
import { ACHIEVEMENT_CATALOG, achievementPoints, buyRoomSlot, normalizeAchievements, roomSlotAccess } from './index';

it('試玩逐格購買剛好花 78 點，不能重複扣款，也不改動正式成就餘額', () => {
  let progress = normalizeAchievements({ perks: { banish: 2 }, totalKills: 1200 });
  const original = achievementPoints(progress);
  for (const kind of ['designated', 'banished'] as const) {
    const prices = kind === 'designated' ? [5, 10, 20] : [3, 5, 8, 12, 15];
    for (const [rank, price] of prices.entries()) {
      expect(roomSlotAccess(progress, 'trial').next[kind]).toBe(price);
      progress = normalizeAchievements(buyRoomSlot(progress, 'trial', kind, rank));
      expect(buyRoomSlot(progress, 'trial', kind, rank)).toBe(progress);
    }
    expect(buyRoomSlot(progress, 'trial', kind, prices.length)).toBe(progress);
  }
  expect(roomSlotAccess(progress, 'trial')).toMatchObject({ designated: 3, banished: 5, available: 0 });
  expect(roomSlotAccess(progress, 'account')).toMatchObject({ designated: 0, banished: 1 });
  expect(achievementPoints(progress)).toEqual(original);
  expect(progress.perks.banish).toBe(2);
});

it('正式帳號扣成就點數，首格放逐沿用既有特權，不重複收費', () => {
  const empty = normalizeAchievements();
  expect(buyRoomSlot(empty, 'account', 'designated', 0)).toBe(empty);
  const ids = ACHIEVEMENT_CATALOG.flatMap(({ measure }) => 'ids' in measure ? measure.ids ?? [] : []);
  let progress = normalizeAchievements({
    kills: Object.fromEntries(ids.map(id => [id, 1000000])),
    totalKills: 1000000, wins: 1000, runs: 1000, maxLevel: 100, maxJobLevel: 100, jobs: ids, stages: ids, promotions: ids,
  });
  const before = achievementPoints(progress);
  progress = buyRoomSlot(progress, 'account', 'banished', 0);
  expect(progress.perks.banish).toBe(1);
  expect(achievementPoints(progress).spent).toBe(3);
  expect(roomSlotAccess(progress, 'account').next.banished).toBe(5);
  for (let rank = 1; rank < 5; rank++) progress = buyRoomSlot(progress, 'account', 'banished', rank);
  for (let rank = 0; rank < 3; rank++) progress = buyRoomSlot(progress, 'account', 'designated', rank);
  expect(achievementPoints(progress)).toEqual({ ...before, spent: 78, available: before.available - 78 });
});
