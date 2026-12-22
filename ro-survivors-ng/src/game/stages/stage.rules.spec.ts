import { describe, expect, it } from 'vitest';

import {
  MVP_SUBSTITUTES,
  SPECIAL_STAGES,
  STAGES,
  STAGES_SEEN_KEY_PREFIX,
  evaluateStageUnlock,
  evaluateStageUnlockById,
  getSpecialStageById,
  getStageById,
  getStageDisplayName,
  getStageMaxLevel,
  getStageTier,
  getStagesSeenStorageKey,
  hasDefeatedMvp,
  normalizeSeenStages,
} from './index';

describe('關卡靜態資料完整性', () => {
  it('包含完整 18 個選單關卡與 5 個特殊模式關卡', () => {
    expect(STAGES).toHaveLength(18);
    expect(Object.keys(SPECIAL_STAGES).sort()).toEqual(['ant_nest', 'endless', 'glast_rescue', 'mvp_arena', 'sunken_story']);
    expect(getStageById('prontera')?.tier).toBe(1);
    expect(getStageById('louyang')?.season).toBe(true);
    expect(getSpecialStageById('endless')?.monsters.length).toBeGreaterThan(0);
    expect(MVP_SUBSTITUTES['mastering']).toEqual(['golden_thief_bug']);
  });
});

describe('替代 MVP 與解鎖條件規則', () => {
  it('hasDefeatedMvp 支援替代 MVP 認定（mastering / kraken）', () => {
    expect(hasDefeatedMvp(['mastering'], 'mastering')).toBe(true);
    expect(hasDefeatedMvp(['golden_thief_bug'], 'mastering')).toBe(true);
    expect(hasDefeatedMvp(['eddga'], 'kraken')).toBe(true);
    expect(hasDefeatedMvp(['moonlight'], 'kraken')).toBe(true);
    expect(hasDefeatedMvp(['poring'], 'kraken')).toBe(false);
  });

  it('evaluateStageUnlock 正確判定普隆德拉、水道、失事輪劇情與普隆德拉城轉職門檻', () => {
    // 第一關預設解鎖
    const p = evaluateStageUnlockById({ jobLevel: 1, gearScore: 0 }, 'prontera')!;
    expect(p.unlocked).toBe(true);
    expect(p.needMvpStage).toBeNull();

    // 地下水道需要擊敗波利之王（或黃金蟲）且 GS >= 20
    const sewerLocked = evaluateStageUnlockById({ jobLevel: 10, gearScore: 15, mvpsDefeated: ['mastering'] }, 'sewer')!;
    expect(sewerLocked.mvpOk).toBe(true);
    expect(sewerLocked.gsOk).toBe(false);
    // 自由選關：戰力只是建議，不擋入場。
    expect(sewerLocked.unlocked).toBe(true);

    const sewerOk = evaluateStageUnlockById({ jobLevel: 10, gearScore: 20, mvpsDefeated: ['golden_thief_bug'] }, 'sewer')!;
    expect(sewerOk.unlocked).toBe(true);

    // 失事輪帶有 story: 'sunken_story'
    const sunkenNoStory = evaluateStageUnlockById(
      { jobLevel: 20, gearScore: 55, mvpsDefeated: ['golden_thief_bug'] },
      'sunken',
    )!;
    expect(sunkenNoStory.unlocked).toBe(true);
    expect(sunkenNoStory.storyOk).toBe(true);

    const sunkenWithStory = evaluateStageUnlockById(
      { jobLevel: 20, gearScore: 55, mvpsDefeated: ['golden_thief_bug'], stagesCleared: ['sunken_story'] },
      'sunken',
    )!;
    expect(sunkenWithStory.storyOk).toBe(true);

    // 普隆德拉城要求 jobLvMin = 50、GS >= 230、前關 MVP (moonlight)
    const castleLowJob = evaluateStageUnlockById(
      { jobLevel: 49, gearScore: 230, mvpsDefeated: ['moonlight'] },
      'prt_castle',
    )!;
    expect(castleLowJob.jobOk).toBe(false);
    expect(castleLowJob.unlocked).toBe(false);

    const castleOk = evaluateStageUnlockById(
      { jobLevel: 50, gearScore: 230, mvpsDefeated: ['moonlight'] },
      'prt_castle',
    )!;
    expect(castleOk.unlocked).toBe(true);
  });

  it('洛陽燈籠節免前置 MVP，需要即時裝備分數達 470', () => {
    expect(evaluateStageUnlockById({ jobLevel: 1, gearScore: 469, forgeStageEligibility: ['louyang'] }, 'louyang'))
      .toMatchObject({ unlocked: false });
    const louyang = evaluateStageUnlockById({ jobLevel: 1, gearScore: 470 }, 'louyang')!;
    expect(louyang.needMvpStage).toBeNull();
    expect(louyang.unlocked).toBe(true);
  });

  it('關卡等級上限、階級、名稱與 stages-seen 工具函式正確', () => {
    expect(getStageMaxLevel('prontera')).toBe(8);
    expect(getStageMaxLevel('sunken_story')).toBe(15);
    expect(getStageTier('sunken_story')).toBe(1);
    expect(getStageTier('geffen')).toBe(3);
    expect(getStageDisplayName('endless')).toBe('stage.endless.name');
    expect(getStageDisplayName('sunken_story')).toBe('stage.sunkenStory.name');
    expect(getStagesSeenStorageKey('c1')).toBe(`${STAGES_SEEN_KEY_PREFIX}c1`);
    expect(normalizeSeenStages(['prontera', 'prontera', 'invalid', 123])).toEqual(['prontera']);
    expect(evaluateStageUnlock({ jobLevel: 1, gearScore: 0 }, 99)).toBeNull();
  });
});

it('保留轉換前的裝備分數記錄，狩獵地圖不再被前關 MVP 擋住，轉職關仍檢查職業門檻', () => {
  const progress = { jobLevel: 10, gearScore: 5, forgeStageEligibility: ['sewer', 'prt_castle'] };
  expect(evaluateStageUnlockById(progress, 'sewer')).toMatchObject({ gsOk: true, mvpOk: false, unlocked: true });
  expect(evaluateStageUnlockById({ ...progress, mvpsDefeated: ['mastering'] }, 'sewer'))
    .toMatchObject({ gsOk: true, unlocked: true });
  expect(evaluateStageUnlockById({ ...progress, mvpsDefeated: ['moonlight'] }, 'prt_castle'))
    .toMatchObject({ gsOk: true, jobOk: false, unlocked: false });
});

describe('resolveDynamicLevel', () => {
  it('通關且角色等級高於關卡建議上限才放大怪物', async () => {
    const { resolveDynamicLevel } = await import('./stage.rules');
    expect(resolveDynamicLevel('prontera', 30, undefined)).toBeUndefined();
    expect(resolveDynamicLevel('prontera', 30, ['sewer'])).toBeUndefined();
    expect(resolveDynamicLevel('prontera', 8, ['prontera'])).toBeUndefined();
    const scaled = resolveDynamicLevel('prontera', 18, ['prontera']);
    expect(scaled?.hp).toBeCloseTo(1.6);
    expect(scaled?.damage).toBeCloseTo(1.4);
    expect(scaled?.mobLevel).toBe(18);
    expect(resolveDynamicLevel('prontera', 99, ['prontera'])?.hp).toBeCloseTo(2.8);
  });
});

describe('resolveMonsterLevelScale（怪物等級規則）', () => {
  it('狩獵及節慶都有校準值，在建議上限只套用一次，不改變經驗', async () => {
    const { getStageLevelRange, resolveMonsterLevelScale } = await import('./stage.rules');
    const { listWorldEntries } = await import('./world-map.catalog');
    const { MONSTER_LEVEL_CALIBRATION } = await import('../monsters/monster-level.calibration');
    const stages = listWorldEntries(true)
      .filter(entry => entry.mode === 'hunt' || entry.mode === 'festival')
      .map(entry => entry.stageId);
    expect(Object.keys(MONSTER_LEVEL_CALIBRATION).sort()).toEqual(stages.sort());
    for (const stage of stages) {
      const { max } = getStageLevelRange(stage);
      const calibration = MONSTER_LEVEL_CALIBRATION[stage];
      expect(calibration.hp).toBeGreaterThan(0);
      expect(calibration.damage).toBeGreaterThan(0);
      expect(resolveMonsterLevelScale(stage, max)).toEqual({
        ...calibration, exp: 1, mobLevel: max, curveHp: true,
      });
    }
  });

  it('斐揚洞穴使用實測倍率，試算覆寫不改變後續正式場次', async () => {
    const { resolveMonsterLevelScale } = await import('./stage.rules');
    const current = resolveMonsterLevelScale('payon_cave', 30);
    expect(current.hp).toBeLessThan(1);
    expect(current.damage).toBeLessThan(1);
    const trial = { hp: 0.5, damage: 0.75 };
    expect(resolveMonsterLevelScale('payon_cave', 30, 'normal', trial)).toMatchObject(trial);
    expect(resolveMonsterLevelScale('payon_cave', 30)).toEqual(current);
  });

  it('不看是否通關，等級越高怪物與首領越強且沒有上限', async () => {
    const { resolveMonsterLevelScale } = await import('./stage.rules');
    const low = resolveMonsterLevelScale('prontera', 20, 'normal', { hp: 1, damage: 1 });
    const high = resolveMonsterLevelScale('prontera', 99, 'normal', { hp: 1, damage: 1 });
    expect(low.damage).toBeGreaterThan(1);
    expect(high.damage).toBeGreaterThan(low.damage);
    expect(high.mobLevel).toBe(99);
  });

  it('低於關卡最低等級時以最低等級計', async () => {
    const { resolveMonsterLevelScale, getStageLevelRange } = await import('./stage.rules');
    const { min } = getStageLevelRange('sewer');
    expect(resolveMonsterLevelScale('sewer', 1).mobLevel).toBe(min);
  });
});

describe('難度的怪物等級加成', () => {
  it('hell6 的怪物等級比普通高約 98%', async () => {
    const { resolveMonsterLevelScale } = await import('./stage.rules');
    const normal = resolveMonsterLevelScale('prontera', 40, 'normal');
    const hell = resolveMonsterLevelScale('prontera', 40, 'hell6');
    expect(normal.mobLevel).toBe(40);
    expect(hell.mobLevel).toBe(79);
    expect(hell.damage).toBeGreaterThan(normal.damage);
    const baseline = resolveMonsterLevelScale('prontera', 40, 'hell6', { hp: 1, damage: 1 });
    expect(hell.hp).toBe(normal.hp);
    expect(hell.damage).toBeCloseTo(baseline.damage * resolveMonsterLevelScale('prontera', 8).damage);
    expect(hell.exp).toBe(baseline.exp);
  });
});
