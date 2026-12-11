import { withBossHp } from './testing/snapshot-fixture';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';
import { resolveStageScript } from './spawning/wave-spawner';
import { TestBed } from '@angular/core/testing';
import { ACCOUNT_STASH_STORAGE_KEY } from '@entities/account-stash';
import { CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { getMonster, getMonsterAttributes, getOriginalMonsterAttributes } from '@entities/monster';
import { SETTINGS_KEY } from '@entities/player-settings';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';
import { evaluateStageUnlockById, getStageById, listStages, STAGES } from '@entities/stage';
import { RunProgress } from '@features/run-progress';
import { resolveManifestMapUrl, resolveManifestSpritePath, resolveStageBannerUrl } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@shared/lib/storage';
import { describe, expect, it } from 'vitest';
import { stageBgmId } from './battle-audio';
import { battleConfig, battleRewards } from './battle-entry';
import { createBattleSimulator } from './simulation/battle-simulator';
import type { BattleEvent, BattleInitConfig, BattleSimulator } from './battle-state';

/** 新局 mixPool 下可能出現的怪物聯集；沒有 mixPool 時退回所有波次池。 */
function scriptMixPool(stageId: string): ReadonlySet<string> {
  // 新局預設啟用 1.4 原作遭遇。
  const script = resolveStageScript(stageId, true, true, true, true, false, true);
  return new Set(script.mixPool ?? script.waves.flatMap((wave) => wave.pool));
}


useLocaleFixtures();

const stageId = 'maze';
const idle = { moveX: 0, moveY: 0 };

function setup() {
  const hero = createCharacter(
    { name: 'Maze test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'maze-test', createdAt: 1, characters: [] },
  );
  const equipment = {
    head_top: 2256, head_mid: 2296, head_low: 2265, armor: 2311, weapon: 1104,
    shield: 2115, garment: 2507, shoes: 2418, acc1: 22847, acc2: 22847,
  };
  const inventory = Object.entries(equipment).map(([slot, itemId]) => ({
    uid: 'test-' + slot, itemId, quality: 5, tier: 3, refine: 20, cards: [],
    jewels: ['g.str.4', 'g.str.4', 'g.str.4'],
    affixes: [{ stat: 'armor', value: 30 }],
  }));
  const character = {
    ...hero,
    equipped: Object.fromEntries(Object.keys(equipment).map((slot) => [slot, 'test-' + slot])),
    mvpsDefeated: ['goblin_king_t', 'osiris'],
    stats: { ...hero.stats, vit: 2500 },
  };
  const entries = new Map([
    [CHARACTER_STORAGE_KEY, JSON.stringify([character])],
    [ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ inventory })],
  ]);
  const storage: StoragePort = {
    keys: () => [...entries.keys()],
    read: (key) => entries.get(key) ?? null,
    write: (key, value) => { entries.set(key, value); },
    remove: (key) => { entries.delete(key); },
  };
  const configure = (id: string, saved = character, resume = false) =>
    battleConfig(storage, [saved], saved, id, DEFAULT_DIFFICULTY, false, resume);
  return { character, configure, storage };
}

function advance(sim: BattleSimulator, ms: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    sim.step(Math.min(ms - elapsed, 50), idle);
    events.push(...sim.drainEvents());
  }
  return events;
}

describe('E6-2 普隆德拉迷宮與巴風特遠征', () => {
  it('關閉擴充內容時保留原作關卡清單（不含迷宮），正式入口拒絕迷宮', () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: false }));
    expect(listStages(false)).toBe(STAGES);
    expect(getStageById(stageId, false)).toBeUndefined();
    expect(configure(stageId)).toBeNull();
    expect(configure(stageId, character, true)).toBeNull();
    expect(configure('prontera')?.expandedContent).toBe(false);
  });

  it('排在金字塔之後，要求擊敗俄塞里斯與 GS 1400，且擴充怪物、素材與四語系齊全', async () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: true }));

    const stages = listStages(true).map(({ id }) => id);
    expect(stages.indexOf('pyramid')).toBeGreaterThan(-1);
    expect(stages.indexOf('maze')).toBeGreaterThan(stages.indexOf('pyramid'));
    expect(getStageById('maze', true)?.prerequisiteStageId).toBe('pyramid');

    expect(configure(stageId)).toMatchObject({ stageId, expandedContent: true });
    // 未擊敗俄塞里斯不可進入（即使已擊敗王座哥布林王）
    expect(configure(stageId, { ...character, mvpsDefeated: ['goblin_king_t'] })).toBeNull();
    expect(configure(stageId, { ...character, equipped: {} })).toBeNull();
    expect(evaluateStageUnlockById({ ...character, gearScore: 1399 }, stageId, true)?.unlocked).toBe(false);
    expect(evaluateStageUnlockById({ ...character, gearScore: 1400 }, stageId, true)?.unlocked).toBe(true);

    const stage = getStageById(stageId, true)!;
    expect(stage.levels).toBe('51–60');
    expect(stage.map).toBe('prt_maze02');
    expect(stage.spawnCell).toEqual([85, 127]);
    expect(stageBgmId(stageId)).toBe('labyrinth');

    // 新增迷宮怪物的 RO 屬性與擴充精靈路徑
    for (const id of ['hunter_fly', 'killer_mantis', 'baphomet_jr'] as const) {
      expect(getMonster(id)?.level).toBeGreaterThan(50);
      expect(getMonsterAttributes(id)).toMatchObject({ source: 'RO Renewal' });
      expect(getOriginalMonsterAttributes(id)).toBeUndefined();
      expect(resolveManifestSpritePath({ sprites: {} } as never, id)).toBe(`../expansion/sprites/${id}.json`);
    }
    expect(resolveManifestMapUrl({ maps: {} } as never, 'prt_maze02')).toBe('assets/../expansion/maps/prt_maze02/map.json');
    expect(resolveStageBannerUrl('maze')).toBe('assets/stages/labyrinth.jpg');

    // 四種語系（zh-TW / en / es / ja）皆完整顯示關卡與新怪物名稱
    TestBed.resetTestingModule();
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['stage', 'map', 'monster', 'battle']);
    for (const locale of ['zh-TW', 'en', 'es', 'ja'] as const) {
      await i18n.setLocale(locale);
      const name = i18n.translate('stage.maze.name');
      const desc = i18n.translate('stage.maze.description');
      if (locale !== 'es') {
        expect(name).not.toBe('Bosque Laberinto');
        expect(desc).not.toBe('Adéntrate en el bosque laberinto y derrota a Baphomet.');
      }
      if (locale === 'zh-TW') {
        expect(name).toBe('普隆德拉迷宮');
        expect(i18n.translate('monster.baphometJr.name')).toBe('小巴風特');
        expect(i18n.translate('monster.hunterFly.name')).toBe('獵蠅');
        expect(i18n.translate('monster.killerMantis.name')).toBe('殺手螳螂');
      }
    }
  });

  it('經正式入口生成波次、精英、兩隻 Mini 與 MVP 巴風特，施放原作四招、快照續玩並結算勝利', () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: true }));
    const config = {
      ...configure(stageId)!,
      seed: 156,
      mapBounds: { width: 6400, height: 6400, spawnX: 2736, spawnY: 4080 },
    } satisfies BattleInitConfig;
    const sim = createBattleSimulator();
    expect(sim.init(config).wave).toMatchObject({ stageId, mapId: 'prt_maze02', runLengthMs: 600_000 });
    const start = { ...sim.toSnapshot(0), expNext: 1e12 };

    // 第一波怪物與精英生成
    sim.fromSnapshot({ ...start, time: 44.95 }, config);
    advance(sim, 3500);
    const early = sim.getState().monsters;
    expect(early.length).toBeGreaterThan(0);
    // 新局使用原作 mixPool：整關怪物池聯集都會出現，仍只能是本關的怪物。
    const mazePool = scriptMixPool(stageId);
    expect(early.every(({ defId }) => mazePool.has(defId))).toBe(true);
    expect(early.some(({ elite }) => elite)).toBe(true);

    // 4:00 流浪之狼 Mini、7:00 龍蠅 Mini、10:00 巴風特 MVP
    sim.fromSnapshot({ ...start, time: 239.95 }, config);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({
      type: 'boss_announce', defId: 'vagabond_wolf', tier: 'mini',
    }));
    const wolf = sim.getState().monsters.find(({ defId }) => defId === 'vagabond_wolf')!;
    expect(wolf.maxHp).toBe(513_000);

    sim.fromSnapshot({ ...start, time: 419.95, nextBoss: 1 }, config);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({
      type: 'boss_announce', defId: 'dragon_fly', tier: 'mini',
    }));
    const dragonfly = sim.getState().monsters.find(({ defId }) => defId === 'dragon_fly')!;
    expect(dragonfly.maxHp).toBe(589_000);

    sim.fromSnapshot({ ...start, time: 599.95, nextBoss: 2 }, config);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({
      type: 'boss_announce', defId: 'baphomet', tier: 'mvp',
    }));
    expect(sim.getState().wave.mvpEnrageAtMs).toBe(720_000);

    // 驗證巴風特 HP（3,850,000 × 0.95 = 3,657,500）與原作四招施法（main @396550）
    const boss = sim.getState().monsters.find(({ defId }) => defId === 'baphomet')!;
    expect(boss.maxHp).toBe(3_657_500);
    // 將玩家移近巴風特以便所有近／遠程招式皆在射程內
    const nearBossSnap = decodeRunSnapshot(encodeRunSnapshot({
      ...sim.toSnapshot(0),
      player: { x: boss.x - 120, y: boss.y },
    }))!;
    sim.fromSnapshot(nearBossSnap, config);
    const castEvents = advance(sim, 6000).filter((e) => e.type === 'boss_cast');
    expect(castEvents.length).toBeGreaterThan(0);
    expect(castEvents).toContainEqual(expect.objectContaining({
      type: 'boss_cast',
      nameKey: expect.stringMatching(/Tormenta oscura|Guadaña|Embestida|Terremoto/u),
    }));

    // 快照序列化 → 續玩還原巴風特殘血並擊殺結算
    const snapshot = sim.toSnapshot(0);
    const saved = decodeRunSnapshot(encodeRunSnapshot({
      ...withBossHp(snapshot, 1),
      player: { x: boss.x - 32, y: boss.y },
    }))!;
    const resumed = createBattleSimulator();
    expect(resumed.fromSnapshot(saved, config).monsters).toContainEqual(expect.objectContaining({
      defId: 'baphomet', hp: 1, maxHp: 3_657_500, damage: 122,
    }));
    expect(advance(resumed, 20_000)).toContainEqual({ type: 'battle_end', victory: true });
    const summary = resumed.getState().summary!;
    expect(summary).toMatchObject({ stageId, victory: true, mvpsDefeated: ['baphomet'] });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    const runs = TestBed.inject(RunProgress);
    runs.suspend(character.id, saved);
    expect(runs.read(character.id)?.stage).toBe(stageId);
    runs.settle(character.id, battleRewards(summary));
    expect(JSON.parse(storage.read(CHARACTER_STORAGE_KEY) ?? '[]')[0]).toMatchObject({
      mvpsDefeated: ['goblin_king_t', 'osiris', 'baphomet'],
      stagesCleared: [stageId],
    });
    expect(runs.read(character.id)).toBeNull();
  });
});
