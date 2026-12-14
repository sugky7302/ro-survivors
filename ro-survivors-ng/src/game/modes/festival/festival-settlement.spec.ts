import { expect, it, vi } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../../characters';
import { parseCosmeticCollection } from '../../cosmetics';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { parsePetCollection } from '../../pets';
import { planRunSettlement } from '../../progression/run-settlement';
import { RunMode } from '../../saves/run-session/checkpoint';
import { completedAchievements } from '../../achievements';

it('只在洛陽解鎖限定成就，碎片和造型同局入帳，重複擊殺不重複發放', () => {
  const character = createCharacter({
    name: 'Hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'hero', createdAt: 1, characters: [] });
  const rewards = {
    stage: 'louyang', win: true, level: 5, kills: 2, baseExp: 2, jobExp: 2, time: 133,
    gear: [], cards: [], eggs: [], balls: [0, 1, 2], mvps: ['bacsojin', 'dark_snake_lord'],
    killsBy: { bacsojin: 1, dark_snake_lord: 1 },
  };
  const input = {
    characterId: 'hero', roster: [character], stash: normalizeAccountStash(), pets: parsePetCollection({}),
    cosmetics: parseCosmeticCollection({}), settledIds: new Set<string>(), now: 0, makeUid: vi.fn(() => 'gear'),
    mode: RunMode.Expedition, rewards,
  };
  const result = planRunSettlement(input)!;
  expect(result.stash.materials).toMatchObject({ 22682: 1, 6481: 1, 11723: 1 });
  expect(result.cosmetics?.owned).toEqual(expect.arrayContaining([2206, 5312]));
  expect(completedAchievements(result.achievements!).map(a => a.id)).toEqual(
    expect.arrayContaining(['lantern_watch', 'lantern_snake']));
  const again = planRunSettlement({ ...input, achievements: result.achievements, cosmetics: result.cosmetics! })!;
  expect(again.cosmetics).toBeUndefined();
  const arena = planRunSettlement({ ...input, rewards: { ...rewards, stage: 'mvp_arena', balls: [] } })!;
  expect(arena.cosmetics?.owned ?? []).not.toContain(5312);
  expect(planRunSettlement({ ...input, mode: RunMode.Training })).toBeUndefined();
});
