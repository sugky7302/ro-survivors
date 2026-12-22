import { describe, expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../characters';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { normalizeAccountStash } from '../inventory/account-stash';
import { huntPool } from '../loot/hunt-drops';
import { restoreHunt } from '../modes/expedition/hunt';
import { resolveStageScript } from '../spawning/wave-spawner';
import { prepareExpedition } from '../modes/expedition/entry';
import { resolveStageStory } from './registry';
import { evaluateStageUnlockById } from './stage.rules';
import { EXPANDED_STAGES, SPECIAL_STAGES, STAGES } from './stages.catalog';
import { canonicalWorldStageId, getWorldEntry, getWorldEntryForStage, listWorldEntries } from './world-map.catalog';
import { EntryLock, JobMilestone, WorldEntryMode } from './world-map.constants';
import { evaluateEntryRequirements, evaluateWorldEntry } from './world-map.rules';
import schema, { worldMapIssues } from './world-map.schema';
import data from './data/world-map.data.json';

const allStages = [...STAGES, ...EXPANDED_STAGES];
const hero = createCharacter({
  name: 'Hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'hero', createdAt: 1, characters: [] });
const start = {
  character: hero, stash: normalizeAccountStash(), difficulty: DEFAULT_DIFFICULTY,
  gearScore: 0, expandedContent: true, resuming: false,
};
const locations = schema.parse(data).locations;

describe('世界地圖入口與靜態參照', () => {
  it('收錄全部入口，停用擴充時不會經由別名或地圖 ID 取得資格', () => {
    expect(listWorldEntries(true)).toHaveLength(27);
    expect(listWorldEntries()).toHaveLength(23);
    expect(listWorldEntries(true).filter(entry => entry.mode === WorldEntryMode.Hunt)).toHaveLength(20);
    for (const entry of listWorldEntries(true)) {
      expect(getWorldEntry(entry.entryId, true)).toBe(entry);
      expect(getWorldEntryForStage(entry.stageId, true)).toBe(entry);
      expect(entry.mode === WorldEntryMode.Story).toBe(!!resolveStageStory(entry.stageId));
    }
    expect(canonicalWorldStageId('labyrinth')).toBe('maze');
    expect(canonicalWorldStageId('maze')).toBe('maze');
    expect(canonicalWorldStageId('unknown')).toBeUndefined();
    expect(getWorldEntry('hunt_maze')).toBeUndefined();
    expect(prepareExpedition({ ...start, stageId: 'maze', expandedContent: false, resuming: true })).toBeNull();
    for (const stageId of ['labyrinth', 'hunt_maze', 'prt_maze02', 'constructor', '__proto__']) {
      expect(prepareExpedition({ ...start, stageId, resuming: true })).toBeNull();
    }
  });

  it('拒絕重複入口、別名碰撞、錯誤模式、越界座標及無效最低等級', () => {
    const [first, ...other] = locations;
    const [entry] = first.entries;
    for (const patch of [
      { entryId: 'hunt_sewer' }, { aliases: ['sewer'] }, { mode: 'story' }, { stageId: 'unknown' },
      { baseLevelMin: 100 }, { anyMilestone: [] }, { anyMilestone: [JobMilestone.Fourth] },
    ]) {
      expect(schema.safeParse({ ...data, locations: [
        { ...first, entries: [{ ...entry, ...patch }] }, ...other,
      ] }).success).toBe(false);
    }
    expect(schema.safeParse({ ...data, locations: [{ ...first, position: [0, 1.1] }, ...other] }).success).toBe(false);
  });

  it('調換清單不改變前置，循環、遺失或必須先啟用擴充的前置無法通過驗證', () => {
    expect(worldMapIssues([...locations].reverse(), [...allStages].reverse(), SPECIAL_STAGES)).toEqual([]);
    for (const [previous, message] of [['sewer', '循環'], ['missing', '無法到達'], ['maze', '無法到達']]) {
      const stages = allStages.map(stage => stage.id === 'prontera' ? { ...stage, prerequisiteStageId: previous } : stage);
      expect(worldMapIssues(locations, stages, SPECIAL_STAGES).join()).toContain(message);
    }
    const futureCap = allStages.map(stage => stage.id === 'prt_castle' ? { ...stage, jobLvMin: 51 } : stage);
    expect(worldMapIssues(locations, futureCap, SPECIAL_STAGES).join()).toContain('超出 Job 上限');
    const impossible = allStages.map(stage => stage.id === 'prt_castle' ? { ...stage, requiresPromotion: true as const } : stage);
    expect(worldMapIssues(locations, impossible, SPECIAL_STAGES).join()).toContain('轉職後關閉');
  });
});

describe('地圖、選關與正式入場', () => {
  it('逐一比對所有入口的未達標與達標角色，包含劇情、塔樓和活動', () => {
    const veteran = {
      ...hero, job: 'knight' as const, jobLevel: 50, level: 99,
      mvpsDefeated: allStages.map(stage => stage.mvp.id),
      stagesCleared: ['sunken_story', 'toy_factory'],
    };
    for (const entry of listWorldEntries(true)) {
      const { stageId } = entry;
      for (const character of [hero, veteran]) {
        const gearScore = character === hero ? 0 : 999;
        const progress = { ...character, gearScore };
        const result = evaluateWorldEntry(progress, entry);
        expect(evaluateStageUnlockById(progress, stageId, true)).toEqual(result);
        const config = prepareExpedition({ ...start, character, gearScore, stageId });
        expect(!!config, stageId).toBe(result.canEnter);
        if (config) expect(config.isStory).toBe(entry.mode === WorldEntryMode.Story);
      }
    }
  });

  it('失事輪的劇情仍受父關卡 GS 限制，狩獵只看角色最低等級，不必先完成劇情', () => {
    const character = { ...hero, mvpsDefeated: ['golden_thief_bug'] };
    const input = { ...start, character, gearScore: 55, stageId: 'sunken_story' };
    expect(prepareExpedition({ ...input, gearScore: 54 })).toBeNull();
    expect(prepareExpedition(input)?.isStory).toBe(true);
    expect(prepareExpedition({ ...input, stageId: 'sunken' })).toBeNull();
    expect(evaluateStageUnlockById({ ...character, gearScore: 55 }, 'sunken')?.missing).toEqual([EntryLock.BaseLevel]);
    expect(prepareExpedition({ ...input, stageId: 'sunken', character: { ...character, level: 13 } })?.isStory).toBe(false);
  });

  it('城堡 Job 49、50 及已完成的結果不同，建議等級不作 Base 限制', () => {
    const progress = { ...hero, level: 1, jobLevel: 49, gearScore: 230, mvpsDefeated: ['moonlight'] };
    const castle = getWorldEntryForStage('prt_castle')!;
    expect(evaluateWorldEntry(progress, castle).missing).toEqual([EntryLock.JobLevel]);
    expect(evaluateWorldEntry({ ...progress, jobLevel: 50 }, castle).canEnter).toBe(true);
    expect(evaluateWorldEntry({ ...progress, jobLevel: 50, promotion: 'knight' }, castle).missing).toEqual([EntryLock.Closed]);
  });

  it('狩獵地圖沒有 GS 門檻，只看最低等級。續玩不受等級限制', () => {
    const progress = { ...hero, gearScore: 0, level: 9 };
    expect(prepareExpedition({ ...start, character: { ...progress, level: 8 }, stageId: 'sewer' })).toBeNull();
    expect(prepareExpedition({ ...start, character: progress, stageId: 'sewer' })).not.toBeNull();
    expect(prepareExpedition({ ...start, character: { ...progress, level: 1 }, stageId: 'sewer', resuming: true })).not.toBeNull();
    expect(evaluateStageUnlockById({ ...progress, level: 1 }, 'deep_tide_rift', true)?.missing).toEqual([EntryLock.BaseLevel]);
    expect(evaluateStageUnlockById({ ...progress, level: 8 }, 'sewer', true)).toMatchObject({ levelMin: 9, levelOk: false });
    expect(evaluateStageUnlockById({ ...progress, level: 9 }, 'sewer', true)).toMatchObject({ levelMin: 9, levelOk: true });
    expect(evaluateStageUnlockById({ ...progress, level: 99 }, 'deep_tide_rift', true)?.canEnter).toBe(true);
  });

  it('共用戰場和樓層時按入口的最低等級驗證，職業里程碑不再擋入場', () => {
    const base = getWorldEntryForStage('prontera')!;
    const deep = { ...base, entryId: 'deep', floorId: 'lower', baseLevelMin: 80, anyMilestone: [JobMilestone.Third] };
    const ready = { ...hero, gearScore: 0, jobLevel: 1, level: 80 };
    expect(evaluateEntryRequirements({ ...ready, level: 79 }, deep, []).missing).toEqual([EntryLock.BaseLevel]);
    expect(evaluateEntryRequirements(ready, deep, []).canEnter).toBe(true);
    expect(evaluateEntryRequirements(ready, base, []).canEnter).toBe(true);
  });
});

it('兩區依識別碼入場，交換選單次序不影響魔物、首領、掉落或舊局還原', () => {
  const character = { ...hero, job: 'knight' as const, jobLevel: 50, level: 99,
    mvpsDefeated: allStages.map(stage => stage.mvp.id) };
  const entries = listWorldEntries(true).filter(entry => entry.gate?.huntEncounter);
  expect(entries).toHaveLength(2);
  const results = entries.map(({ stageId, entryId, gate }) => {
    const hunt = prepareExpedition({ ...start, stageId, character, gearScore: 999 })!.hunt!;
    expect(hunt.selection).toMatchObject({ stageId, entryId, version: 2 });
    const script = resolveStageScript(stageId, true, true, true, true, true, true, hunt.selection.version);
    expect(script.runLengthSec).toBe(720);
    expect(script.waves).toHaveLength(6);
    expect(script.mixPool?.slice().sort()).toEqual([...gate!.monsters].sort());
    expect(script.bosses.map(b => b.t)).toEqual([180, 360, 540]);
    expect(script.bosses.map(b => b.id)).toEqual(stageId === 'maze'
      ? ['vagabond_wolf', 'ghostring', 'baphomet'] : ['high_orc', 'goblin_leader', 'orc_hero']);
    const saved = { selection: { ...hunt.selection, version: 1 }, seed: 1, rng: { mode: 'lcg', state: 2 } };
    const old = restoreHunt(saved, stageId, true, DEFAULT_DIFFICULTY)!;
    expect(old.selection.version).toBe(1);
    expect(resolveStageScript(stageId, true, true, true, true, true, true, old.selection.version).runLengthSec).toBe(600);
    return { stageId, hunt, pools: gate!.monsters.map(id => huntPool(entryId, id, true)) };
  });
  for (const { stageId, entryId, gate } of entries.reverse()) {
    const hunt = prepareExpedition({ ...start, stageId, character, gearScore: 999 })!.hunt!;
    expect({ stageId, hunt, pools: gate!.monsters.map(id => huntPool(entryId, id, true)) })
      .toEqual(results.find(result => result.stageId === stageId));
  }
});
