import { TestBed } from '@angular/core/testing';
import { type RunSnapshotV1 } from '@game';
import {
  CHARACTER_STORAGE_KEY, CURRENT_LEVEL_RULES, jobExperienceToNext, normalizeCharacter, type CharacterV1,
} from '@game/characters';
import { canJobEquipItem, getEquipmentById } from '@game/equipment';
import { ACCOUNT_STASH_STORAGE_KEY, ACHIEVEMENT_STORAGE_KEY, PET_STORAGE_KEY } from '@game/inventory';
import { GearSlotKind, RarityIndex } from '@game/items';
import { getFirstJobs, getSecondJobs } from '@game/jobs';
import { allocateTalent, getJobTalents, getRemainingTalentPoints } from '@game/skills';
import { promotionTrialGear } from '@game/stages';
import { readAccountStash } from '@web/adapters/account-stash';
import { CharacterRepository } from '@web/adapters/character';
import { readProgressEntries, readProgressValue } from '@web/adapters/save-game';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunProgress } from './run-progress';

const character: CharacterV1 = {
  id: 'wave10-hero', name: 'Hero', job: 'swordsman', slot: 0, level: 12, jobLevel: 10, levelRules: CURRENT_LEVEL_RULES,
  look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 }, record: {},
};

// 固定目前裝備目錄下各職實際可領取的武器。
const expectedTrialWeapon: Readonly<Record<string, number>> = {
  knight: 1104, crusader: 1104, wizard: 1602, sage: 1602,
  hunter: 1702, bard: 1901, priest: 1502, monk: 1803,
  assassin: 1258, rogue: 1202, blacksmith: 1302, alchemist: 1302,
  star_gladiator: 1806, soul_linker: 1602,
};
const trialJobs = getFirstJobs().flatMap(({ id: base }) =>
  getSecondJobs(base).map(({ id }) => ({ base, id })));

/** 建立使用隔離儲存的結算服務。 */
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
  it('整批寫入失敗後保留快照，重試成功後同一結算只發一次獎勵', () => {
    const { run, storage } = setup();
    run.suspend(character.id, originalSnapshot);
    const saved = readProgressEntries(storage);
    const rewards = {
      settleId: 'retry', stage: 'prontera', win: true, time: 2, level: 1, kills: 0,
      baseExp: 0, jobExp: 0, gear: [], cards: [4001], eggs: [],
    };
    const write = storage.write.bind(storage);
    let failed = false;
    // 在角色資料已寫入後模擬倉庫寫入失敗，允許交易還原原值。
    const spy = vi.spyOn(storage, 'write').mockImplementation((key, value) => {
      if (key === ACCOUNT_STASH_STORAGE_KEY && !failed) {
        failed = true;
        throw new Error('儲存空間不足');
      }
      write(key, value);
    });
    expect(() => run.settle(character.id, rewards)).toThrow();
    spy.mockRestore();
    expect(readProgressEntries(storage)).toEqual(saved);
    run.settle(character.id, rewards);
    run.settle(character.id, rewards);
    expect(run.read(character.id)).toBeNull();
    expect(readAccountStash(storage).cards[4001]).toBe(1);
  });

  it('跨角色共用每週 T3 首通粉塵，敗北與較低階級不提前領取', () => {
    const other = { ...character, id: 'another-hero', slot: 1 };
    const { run, storage } = setup([character, other]);
    const reward = { time: 120, kills: 10, level: 5, baseExp: 0, jobExp: 0, gear: [], cards: [], eggs: [], zeny: 0 };
    run.settle(character.id, { ...reward, stage: 'prontera', win: true });
    run.settle(character.id, { ...reward, stage: 'geffen', win: false });
    expect(readAccountStash(storage).forgeDust).toBeUndefined();
    run.settle(character.id, { ...reward, stage: 'geffen', win: true });
    run.settle(other.id, { ...reward, stage: 'geffen', win: true });
    expect(readAccountStash(storage).forgeDust).toBe(2);
  });

  it('即時發放蛇王染色，並以原作名稱保存且避免重複發放', () => {
    const developer = { ...character, id: 'test-dev', slot: 1, dev: true };
    const { run, storage } = setup([character, developer]);
    expect(run.grantFestivalShadow(developer.id)).toBe(false);
    expect(run.grantFestivalShadow(character.id)).toBe(true);
    expect(run.grantFestivalShadow(character.id)).toBe(false);
    expect(readProgressValue(storage, ACHIEVEMENT_STORAGE_KEY)).toEqual({ dyes: ['Shadow'] });
  });

  it('通過第 30、50、60 層立即發放帳號染色，每項只發一次', () => {
    const { run, storage } = setup();
    expect(run.grantClearedTowerDyes(character.id, 29)).toEqual([]);
    expect(run.grantClearedTowerDyes(character.id, 30)).toEqual(['Bronze Sentry']);
    expect(run.grantClearedTowerDyes(character.id, 49)).toEqual([]);
    expect(run.grantClearedTowerDyes(character.id, 50)).toEqual(['Blood Savage']);
    expect(run.grantClearedTowerDyes(character.id, 59)).toEqual([]);
    expect(run.grantClearedTowerDyes(character.id, 60)).toEqual(['Black Guard']);
    expect(run.grantClearedTowerDyes(character.id, 60)).toEqual([]);
    expect(readProgressValue(storage, ACHIEVEMENT_STORAGE_KEY))
      .toEqual({ dyes: ['Bronze Sentry', 'Blood Savage', 'Black Guard'] });
  });

  it.each(['discard', 'settle'] as const)('作弊局可續玩，%s 後永久進度和備份完全不含本局成果', (mode) => {
    const { run, storage } = setup();
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ zeny: 42, cards: { 4001: 1 } }));
    storage.write(ACHIEVEMENT_STORAGE_KEY, JSON.stringify({ runs: 3, dyes: ['Shadow'] }));
    const before = [...readProgressEntries(storage)];
    run.suspend(character.id, { ...originalSnapshot, stage: 'endless', zeny: 5000,
      cheat: { commands: ['zeny', 'item', 'spawn'], towerFloor: 30 } });
    expect(run.read(character.id)?.cheat).toMatchObject({ commands: ['zeny', 'item', 'spawn'], towerFloor: 30 });
    expect([...readProgressEntries(storage)]).toEqual(before);
    if (mode === 'discard') run.discard(character.id);
    else run.settle(character.id, {
      gear: originalSnapshot.runLoot, cards: [4001], eggs: [], zeny: 5000,
      win: true, level: 30, time: 120, kills: 50, baseExp: 500, jobExp: 300,
      endless: { highestClearedFloor: 30, score: 3000, pointsEarned: 100 }, cheated: true,
    });
    expect(run.read(character.id)).toBeNull();
    expect([...readProgressEntries(storage)]).toEqual(before);
  });

  it('讓已二轉的舊角色用本局經驗提升二轉職業等級', () => {
    const { run, chars, storage } = setup([{ ...character, promotion: 'knight', jobLevel: 20, jobExp: 7 }]);
    run.settle(character.id, {
      gear: [], cards: [], eggs: [], win: true,
      time: 60, level: 4, kills: 5, baseExp: 0, jobExp: 11,
    });
    expect(chars.read()[0]).toMatchObject({
      job: 'knight', promotion: 'knight', jobLevel: 2, jobExp: 1,
      standalonePromotion: { version: 1, baseJob: 'swordsman', baseJobLevel: 20, baseJobExp: 7 },
    });
    expect(readProgressValue(storage, ACHIEVEMENT_STORAGE_KEY)).toMatchObject({ maxJobLevel: 20 });
  });

  it('放棄續玩只刪除快照，不結算也不發獎勵', () => {
    const { storage, run, chars } = setup();
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 650, cards: { 4001: 1 } }));
    const before = [...readProgressEntries(storage)];
    run.suspend(character.id, originalSnapshot);
    expect(run.read(character.id)).not.toBeNull();

    expect(run.abandon(character.id)?.stage).toBe('louyang');
    expect(run.abandon(character.id)).toBeNull();
    // 快照移除後不再有續玩，永久進度、倉庫與成就都維持擗置前的樣子。
    expect(run.read(character.id)).toBeNull();
    expect([...readProgressEntries(storage)]).toEqual(before);
    expect(chars.read()[0]).toMatchObject({ level: 12 });
    expect(readAccountStash(storage, [normalizeCharacter(character)])).toMatchObject({ kafra: 650, cards: { 4001: 1 } });
  });

  it('缺少 randomUUID 時仍可從原作 v1 快照結算，重試不會重複領取', () => {
    const { storage, run, chars } = setup();
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 650, cards: { 4001: 1 } }));
    run.suspend(character.id, originalSnapshot);
    expect(run.read(character.id)).toMatchObject({ time: 65.25, player: { x: 1000, y: 1200 } });

    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    try {
      expect(run.discard(character.id)?.stage).toBe('louyang');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(run.discard(character.id)).toBeNull();
    const [settled] = chars.read();
    expect(settled.record).toMatchObject({ runs: 1, wins: 0, totalKills: 7, totalTime: 65 });
    expect(settled.exp).toBeGreaterThan(0);
    expect(settled.jobExp).toBeGreaterThan(0);
    const stash = readAccountStash(storage, [settled]);
    expect(stash).toMatchObject({ kafra: 650, cards: { 4001: 3 }, materials: { 22682: 1 } });
    expect(stash.inventory).toMatchObject([{
      itemId: 1110, quality: 2, isNew: true,
      uid: expect.stringMatching(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/),
    }]);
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
      job: 'knight', promotion: 'knight', exp: 0, jobLevel: 1, jobExp: 0,
      standalonePromotion: { version: 1, baseJob: 'swordsman', baseJobLevel: 10, baseJobExp: 0 },
      stagesCleared: ['prt_castle'], mvpsDefeated: ['high_orc'],
      record: { runs: 0, wins: 0 },
    });
    expect(readAccountStash(storage, chars.read()).inventory).toMatchObject([{ itemId: 22847 }]);
    expect(updated.promotionTrialClaimed).toBeUndefined();
    expect(readAccountStash(storage, chars.read()).materials).toEqual({});
    expect(run.read(character.id)).toMatchObject({ time: originalSnapshot.time });
  });

  it.each(['material', 'gear'] as const)('完成試煉後只保存一次 %s 獎勵，重建結算服務後也無法再領', (trialReward) => {
    const { storage, run, chars } = setup();
    const result = {
      gear: [], cards: [], eggs: [], win: true, level: 12, time: 95, kills: 1,
      baseExp: 13, jobExp: 19, affixPoolRules: 2 as const, stage: 'prt_castle', completedStory: 'prt_castle',
      storyChoice: { promotion: 'knight' as const, trialReward },
    };
    run.settle(character.id, result, false);
    expect(chars.read()[0]).toMatchObject({ job: 'knight', exp: 13, jobLevel: 1, jobExp: 0, promotionTrialClaimed: true });
    const awarded = readAccountStash(storage, chars.read());
    expect(awarded.materials).toEqual(trialReward === 'material' ? { 1010: 1 } : {});
    expect(awarded.inventory.map(({ itemId }) => itemId)).toEqual(trialReward === 'gear' ? [22847, 1104] : [22847]);
    expect(awarded.inventory.every((gear) => gear.affixPoolRules === 2 && !gear.affixes?.length)).toBe(true);
    if (trialReward === 'gear') expect(awarded.inventory[1]).toMatchObject({ tier: 2, quality: 0 });
    const resumed = TestBed.runInInjectionContext(() => new RunProgress());
    resumed.settle(character.id, { ...result, storyChoice: { promotion: 'knight', trialReward: 'material' } }, false);
    resumed.settle(character.id, { ...result, storyChoice: { promotion: 'crusader', trialReward: 'gear' } }, false);
    expect(readAccountStash(storage, chars.read())).toEqual(awarded);
  });

  it.each(['soul_linker', 'star_gladiator'] as const)('跆拳轉為 %s 後原拳套的精煉與卡片保留', promotion => {
    const hero = { ...character, job: 'taekwon' as const, equipped: { weapon: 'kick' } };
    const { storage, run, chars } = setup([hero]);
    const fist = { uid: 'kick', itemId: 1806, refine: 2, cards: [4003, null, null] };
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ inventory: [fist] }));
    const reward = {
      gear: [], cards: [], eggs: [], win: true, level: 12, time: 95, kills: 1, baseExp: 0, jobExp: 0,
      stage: 'prt_castle', completedStory: 'prt_castle', mvps: ['high_orc'], storyChoice: { promotion },
    };
    run.settle(character.id, reward, false);
    const inventory = readAccountStash(storage, chars.read()).inventory;
    expect(inventory.find(item => item.uid === 'kick')).toMatchObject(fist);
    const rod = inventory.find(item => item.itemId === 1601 && item.owner === character.id);
    if (promotion === 'soul_linker') expect(rod).toBeDefined();
    else expect(rod).toBeUndefined();
    expect(chars.read()[0].equipped?.['weapon']).toBe(rod?.uid ?? 'kick');
    run.settle(character.id, reward, false);
    expect(readAccountStash(storage, chars.read()).inventory.filter(item => item.itemId === 1601))
      .toHaveLength(promotion === 'soul_linker' ? 1 : 0);
  });

  it.each(trialJobs)('二轉為 $id 時，預覽與結算使用同一件相容的普通武器底材', ({ base, id }) => {
    const veteran: CharacterV1 = { ...character, id: 'wave281-veteran', slot: 1, promotion: 'knight' };
    const { storage, run, chars } = setup([{ ...character, job: base }, veteran]);
    const itemId = expectedTrialWeapon[id];
    const weapon = getEquipmentById(itemId);
    expect(weapon).toMatchObject({ slot: GearSlotKind.Weapon });
    expect(canJobEquipItem(id, itemId)).toBe(true);
    expect(promotionTrialGear(id)).toMatchObject({
      nameKey: `equipment.${itemId}.name`, slotKey: 'equipment.slot.weapon',
      item: { id: itemId, tier: 2, quality: RarityIndex.Common },
    });

    run.skipStory(character.id, 'prt_castle', { promotion: id, trialReward: 'gear' });

    expect(chars.read()[0]).toMatchObject({ job: id, promotionTrialClaimed: true });
    const awarded = readAccountStash(storage, chars.read());
    expect(awarded.materials).toEqual({});
    expect(awarded.inventory).toMatchObject([
      ...(id === 'soul_linker' ? [{ itemId: 1601, owner: character.id }] : []),
      { itemId: 22847 }, { itemId, tier: 2, quality: RarityIndex.Common },
    ]);
  });

  it('已二轉的舊角色即使重播城堡結算也不會補發試煉獎勵', () => {
    const { storage, run, chars } = setup([{ ...character, promotion: 'knight' }]);
    run.settle(character.id, {
      gear: [], cards: [], eggs: [], win: true, level: 12, time: 95, kills: 1,
      baseExp: 0, jobExp: 0, stage: 'prt_castle', completedStory: 'prt_castle',
      storyChoice: { promotion: 'knight', trialReward: 'gear' },
    }, false);
    expect(chars.read()[0]?.promotionTrialClaimed).toBeUndefined();
    expect(readAccountStash(storage, chars.read()).inventory).toEqual([]);
  });

  it('完成城堡故事並二轉後，保留已配點的一轉天賦及獨立點數預算', () => {
    const firstJobTalent = getJobTalents('swordsman').find((node) => node.row === 0 && !node.req)!;
    const secondJobTalent = getJobTalents('knight').find((node) => node.branch === 0 && node.row === 0 && !node.req)!;
    const { run, chars } = setup([{
      ...character, jobLevel: 35, jobExp: 7, talents: { [firstJobTalent.id]: 2 },
    }]);

    run.settle(character.id, {
      stage: 'prt_castle', completedStory: 'prt_castle', storyChoice: { promotion: 'knight' },
      win: true, level: 20, time: 90, kills: 15, baseExp: 33, jobExp: 300,
      mvps: ['high_orc'], gear: [], cards: [], eggs: [],
    });

    const saved = normalizeCharacter(chars.read()[0]);
    expect(saved).toMatchObject({
      job: 'knight', promotion: 'knight', level: 12, exp: 33, jobLevel: 1, jobExp: 0,
      standalonePromotion: { version: 1, baseJob: 'swordsman', baseJobLevel: 35, baseJobExp: 7 },
      talents: { [firstJobTalent.id]: 1 },
    });
    const remainingFirstJobPoints = getRemainingTalentPoints('knight', saved.jobLevel, saved.talents, 'swordsman', saved);
    expect(remainingFirstJobPoints).toBe(34);
    expect(allocateTalent(secondJobTalent.id, 'knight', saved.jobLevel, saved.talents)).toEqual({
      changed: true,
      spec: undefined,
      talents: { [firstJobTalent.id]: 1, [secondJobTalent.id]: 1 },
    });
  });

  it('以二轉上限結算並清空溢出經驗，保留一轉歷史', () => {
    const original = { version: 1, baseJob: 'swordsman', baseJobLevel: 37, baseJobExp: 8 } as const;
    const { run, chars } = setup([{
      ...character, job: 'knight', promotion: 'knight', jobLevel: 49,
      jobExp: jobExperienceToNext(49) - 1, standalonePromotion: original,
    }]);
    run.settle(character.id, {
      gear: [], cards: [], eggs: [], win: true,
      time: 60, level: 4, kills: 5, baseExp: 0, jobExp: 20,
    });
    expect(chars.read()[0]).toMatchObject({ jobLevel: 50, jobExp: 0, standalonePromotion: original });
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
    expect(stash.inventory).toMatchObject([{ itemId: 1110, quality: 2, affixPoolRules: 2 }]);
  });

  it('不同角色的未完成快照各自隔離，且重複 settleId 不重複增加寵物親密度與成就計數', () => {
    const heroA: CharacterV1 = { ...character, id: 'iso-a', slot: 0, pet: 'poring' };
    const heroB: CharacterV1 = { ...character, id: 'iso-b', slot: 1, name: 'Second' };
    const { storage, run, chars } = setup([heroA, heroB]);
    storage.write(PET_STORAGE_KEY, JSON.stringify({ pets: { poring: { intimacy: 250, at: 1 } } }));

    // 暫存兩名角色各自的快照：捨棄角色 A 不得影響角色 B 的快照
    run.suspend(heroA.id, { ...originalSnapshot, stage: 'prontera', time: 50 });
    run.suspend(heroB.id, { ...originalSnapshot, stage: 'geffen', time: 120 });
    expect(run.discard(heroA.id)?.stage).toBe('prontera');
    expect(run.read(heroA.id)).toBeNull();
    expect(run.read(heroB.id)).toMatchObject({ stage: 'geffen', time: 120 });

    // 同場次重送相同 settleId：寵物親密度與成就場次／擊殺只增加一次
    const reward = {
      settleId: 'same-run-99',
      zeny: 120,
      stage: 'prontera',
      win: true,
      level: 8,
      time: 50,
      kills: 20,
      killsBy: { poring: 20 },
      baseExp: 100,
      jobExp: 50,
      mvps: [],
      gear: [],
      cards: [],
      eggs: [],
    };
    const petsBefore = readProgressValue(storage, PET_STORAGE_KEY) as { pets: { poring: { intimacy: number } } };
    const achBefore = readProgressValue(storage, ACHIEVEMENT_STORAGE_KEY) as { runs: number; totalKills: number };
    run.settle(heroA.id, reward, false);
    run.settle(heroA.id, reward, false);

    const petsAfter = readProgressValue(storage, PET_STORAGE_KEY) as { pets: { poring: { intimacy: number } } };
    const achAfter = readProgressValue(storage, ACHIEVEMENT_STORAGE_KEY) as { runs: number; totalKills: number };
    expect(petsAfter.pets.poring.intimacy).toBe(petsBefore.pets.poring.intimacy + 10);
    expect(achAfter.runs).toBe(achBefore.runs + 1);
    expect(achAfter.totalKills).toBe(achBefore.totalKills + 20);
    const stash = readAccountStash(storage, chars.read());
    expect(stash.kafra).toBe(15);
    expect(stash).not.toHaveProperty('zeny');
  });
});

describe('結算冪等', () => {
  it('同局重送到新服務實例時，永久進度只增加一次', () => {
    const { storage, run, chars } = setup();
    const result = {
      settleId: 'stable-run', stage: 'prontera', win: true, time: 300, level: 5, kills: 20,
      baseExp: 10, jobExp: 10, gear: [], cards: [], eggs: [],
    };
    run.settle(character.id, result);
    const account = storage.read(ACCOUNT_STASH_STORAGE_KEY);
    const roster = chars.read();
    expect(JSON.parse(account!)).toMatchObject({ settledRunIds: ['stable-run'] });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    const resumed = TestBed.inject(RunProgress);
    resumed.settle(character.id, result);
    expect(storage.read(ACCOUNT_STASH_STORAGE_KEY)).toBe(account);
    expect(TestBed.inject(CharacterRepository).read()).toEqual(roster);
    resumed.settle(character.id, { ...result, settleId: 'loss', win: false });
    resumed.settle(character.id, { ...result, settleId: 'cheat', cheated: true });
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!)).toMatchObject({ settledRunIds: ['stable-run'] });
    resumed.settle(character.id, { ...result, settleId: 'castle', stage: 'prt_castle', mvps: ['high_orc'] });
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!)).toMatchObject({
      settledRunIds: ['stable-run', 'castle'],
    });
  });
});

describe('續玩資料的讀取狀態', () => {
  it('沒有資料時回報 empty', () => {
    setup();
    const { run } = { run: TestBed.inject(RunProgress) };
    expect(run.inspect(character.id)).toEqual({ state: 'empty', snapshot: null });
  });

  it('舊版快照缺少新增規則旗標時仍可續玩', () => {
    const { run } = setup();
    const { damagePotionRules: _potion, ...legacy } = originalSnapshot;
    run.suspend(character.id, legacy);
    const read = run.inspect(character.id);
    expect(read.state).toBe('ok');
    expect(read.snapshot?.stage).toBe(legacy.stage);
    expect(run.read(character.id)).not.toBeNull();
  });

  it('無法驗證的資料回報 invalid，且不會静静當成沒有資料', () => {
    const { storage, run } = setup();
    storage.write(`ro-survivors.run.v1.${character.id}`, JSON.stringify({ v: 1, stage: 'prontera', time: 'bad' }));
    expect(run.read(character.id)).toBeNull();
    expect(run.inspect(character.id)).toEqual({ state: 'invalid', snapshot: null });
  });

  it('清除無法讀取的資料後回到 empty', () => {
    const { storage, run } = setup();
    storage.write(`ro-survivors.run.v1.${character.id}`, '{壞掉的資料');
    expect(run.inspect(character.id).state).toBe('invalid');
    run.clearUnreadable(character.id);
    expect(run.inspect(character.id).state).toBe('empty');
    expect(storage.read(`ro-survivors.run.v1.${character.id}`)).toBeNull();
  });
});

describe('遠征前區已入帳的精煉差異', () => {
  const first = {
    stage: 'prontera', settleId: 'field-once', win: true, time: 110, level: 3, kills: 5, baseExp: 0, jobExp: 0,
    gear: [{ uid: 'raw', itemId: 2102, refine: 4, cards: [4001] }], cards: [], eggs: [],
    fieldRewards: { materials: { 985: 2 }, baseStones: {}, affixShards: {}, salvaged: 0 },
  };
  const next = {
    ...first, stage: 'payon_cave', settleId: 'cave-once', win: false, gear: [{ uid: 'new', itemId: 2502, refine: 0, cards: [] }],
  };

  it('洞穴敗北時一併保存原野裝備保底與耗材，寫入失敗重試及重新載入都不重發', () => {
    const { run, storage } = setup();
    run.settle(character.id, first);
    const before = readAccountStash(storage).inventory[0]!;
    expect(before.uid).not.toBe('raw');
    const after = { ...before, refinement: { version: 1 as const, legacyAffixLevel: 4, failures: 1 } };
    const edits = { gear: [{ before, after }], materials: { 985: 1 } };
    const saved = readProgressEntries(storage);
    const write = storage.write.bind(storage);
    let failed = false;
    // 只拒絕第一次寫入，讓同一筆交易仍可回復角色及裝備。
    const spy = vi.spyOn(storage, 'write').mockImplementation((key, value) => {
      if (key === ACCOUNT_STASH_STORAGE_KEY && !failed) {
        failed = true;
        throw new Error('儲存空間不足');
      }
      write(key, value);
    });
    expect(() => run.settle(character.id, next, false, edits)).toThrow();
    spy.mockRestore();
    expect(readProgressEntries(storage)).toEqual(saved);
    run.settle(character.id, next, false, edits);
    const result = readAccountStash(storage);
    expect(result.inventory).toHaveLength(2);
    expect(result.inventory[0]).toEqual(after);
    expect(result.materials).toEqual({ 985: 3 });
    expect(result.settledRunIds).toEqual(['field-once', 'cave-once']);
    const reopened = TestBed.runInInjectionContext(() => new RunProgress());
    reopened.settle(character.id, next, false, edits);
    expect(readAccountStash(storage)).toEqual(result);
  });

  it('倉庫缺件、裝備衝突、重複編號或舊材料不足時，整筆結算不寫入', () => {
    const { run, storage } = setup();
    run.settle(character.id, first);
    const before = readAccountStash(storage).inventory[0]!;
    const after = { ...before, refine: 5 };
    const saved = readProgressEntries(storage);
    const changed = { ...before, uid: 'missing' };
    for (const gear of [
      [{ before: changed, after: { ...changed, refine: 5 } }],
      [{ before, after: { ...after, uid: 'other' } }],
      [{ before, after: { ...after, itemId: 2502 } }],
      [{ before: { ...before, refine: 3 }, after }],
      [{ before, after }, { before, after }],
    ]) {
      expect(() => run.settle(character.id, next, false, { gear, materials: { 985: 1 } })).toThrow();
      expect(readProgressEntries(storage)).toEqual(saved);
    }
    // 本區另有兩枚鋁，不能用它們替前區已不存在的第三枚鋁墊付。
    expect(() => run.settle(character.id, next, false, { gear: [], materials: { 985: 3 } })).toThrow();
    expect(readProgressEntries(storage)).toEqual(saved);
    run.settle(character.id, next, false, { gear: [{ before, after }], materials: { 985: 2 } });
    const settled = readAccountStash(storage);
    expect(settled.inventory[0]).toEqual(after);
    expect(settled.materials).toEqual({ 985: 2 });
  });
});
