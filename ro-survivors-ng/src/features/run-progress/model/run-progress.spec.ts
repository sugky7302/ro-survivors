import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { ACCOUNT_STASH_STORAGE_KEY, readAccountStash } from '@entities/account-stash';
import { ACHIEVEMENT_STORAGE_KEY } from '@entities/achievement';
import { CHARACTER_STORAGE_KEY, CURRENT_LEVEL_RULES, CharacterRepository, type CharacterV1 } from '@entities/character';
import { type RunSnapshotV1 } from '@entities/run-session';
import { PET_STORAGE_KEY } from '@entities/pet';
import { readProgressValue } from '@entities/save-game';
import { RunProgress } from './run-progress';

const character: CharacterV1 = {
  id: 'wave10-hero', name: 'Hero', job: 'swordsman', slot: 0, level: 12, jobLevel: 10, levelRules: CURRENT_LEVEL_RULES,
  look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 }, record: {},
};

function setup(roster: readonly CharacterV1[] = [character]) {
  const storage = createBrowserStorage(() => sessionStorage);
  storage.write(CHARACTER_STORAGE_KEY, JSON.stringify(roster));
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
  return { storage, run: TestBed.inject(RunProgress), chars: TestBed.inject(CharacterRepository) };
}

const originalSnapshot: RunSnapshotV1 = {
  v: 1, time: 65.25, stage: 'louyang', level: 4, kills: 7,
  player: { x: 1000, y: 1200 }, charExp: { base: 42, job: 13 },
  weapons: [], slots: [], passives: [], passiveRank: [], runItems: [],
  runLoot: [{ id: 1110, quality: 2, tier: 1, ilvl: 10, affixes: [] }],
  runCards: [4001, 4001], runEggs: [9001], runBalls: [0],
  bosses: [], pickups: [], killsBy: [['poring', 7]],
};

afterEach(() => sessionStorage.clear());

describe('RunProgress', () => {
  it('以原作 v1 快照結算裝備、卡片、經驗與擊殺紀錄，重試不會重複領取', () => {
    const { storage, run, chars } = setup();
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 650, cards: { 4001: 1 } }));
    run.suspend(character.id, originalSnapshot);
    expect(run.read(character.id)).toMatchObject({ time: 65.25, player: { x: 1000, y: 1200 } });

    expect(run.discard(character.id)?.stage).toBe('louyang');
    expect(run.discard(character.id)).toBeNull();
    const [settled] = chars.read();
    expect(settled.record).toMatchObject({ runs: 1, wins: 0, totalKills: 7, totalTime: 65 });
    expect(settled.exp).toBeGreaterThan(0);
    expect(settled.jobExp).toBeGreaterThan(0);
    const stash = readAccountStash(storage, [settled]);
    expect(stash).toMatchObject({ kafra: 650, cards: { 4001: 3 }, materials: { 25761: 1 } });
    expect(stash.inventory).toMatchObject([{ itemId: 1110, quality: 2, isNew: true }]);
    expect(readProgressValue(storage, ACHIEVEMENT_STORAGE_KEY)).toMatchObject({ kills: { poring: 7 }, runs: 1 });
    expect(readProgressValue(storage, PET_STORAGE_KEY)).toBeDefined();
  });

  it('同帳號角色通關後可跳過城堡，保留本局暫存，發放徽章並套用二轉', () => {
    const veteran = { ...character, id: 'wave10-veteran', slot: 1, promotion: 'knight' as const };
    const { storage, run, chars } = setup([character, veteran]);
    run.suspend(character.id, originalSnapshot);
    run.skipStory(character.id, 'prt_castle', { promotion: 'knight' });
    run.skipStory(character.id, 'prt_castle', { promotion: 'knight' });

    const [updated] = chars.read();
    expect(updated).toMatchObject({
      promotion: 'knight', exp: 0, jobExp: 0, stagesCleared: ['prt_castle'], mvpsDefeated: ['high_orc'],
      record: { runs: 0, wins: 0 },
    });
    expect(readAccountStash(storage, chars.read()).inventory).toMatchObject([{ itemId: 22847 }]);
    expect(run.read(character.id)).toMatchObject({ time: originalSnapshot.time });
  });

  it('E1 跳過沉船只發放一次所選武器與故事解鎖，不增加經驗或場次', () => {
    const veteran = { ...character, id: 'sunken-veteran', slot: 1, stagesCleared: ['sunken_story'] };
    const { storage, run, chars } = setup([character, veteran]);
    run.skipStory(character.id, 'sunken_story', { weapon: 1110 });
    run.skipStory(character.id, 'sunken_story', { weapon: 1152 });
    const [updated] = chars.read();
    expect(updated).toMatchObject({ stagesCleared: ['sunken_story'], storyWeaponIds: [1110],
      level: character.level, jobLevel: character.jobLevel, exp: 0, jobExp: 0, record: { runs: 0 } });
    const stash = readAccountStash(storage, chars.read());
    expect(stash.unlocks).toContain('gunslinger');
    expect(stash.inventory).toMatchObject([{ itemId: 1110, quality: 2 }]);
  });
});
