import { withBossHp } from './testing/snapshot-fixture';
import { TestBed } from '@angular/core/testing';
import { ACCOUNT_STASH_STORAGE_KEY } from '@entities/account-stash';
import { CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { getMonster } from '@entities/monster';
import { SETTINGS_KEY } from '@entities/player-settings';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';
import { evaluateStageUnlockById, getStageById, listStages, STAGES } from '@entities/stage';
import { RunProgress } from '@features/run-progress';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@shared/lib/storage';
import { describe, expect, it } from 'vitest';
import { stageBgmId } from './battle-audio';
import { battleConfig, battleRewards } from './battle-entry';
import { createBattleSimulator } from './simulation/battle-simulator';
import type { BattleEvent, BattleInitConfig, BattleSimulator } from './battle-state';
import { createRuntimeMonster, resolveStageScript } from './spawning/wave-spawner';

/** 新局 mixPool 下可能出現的怪物聯集；沒有 mixPool 時退回所有波次池。 */
function scriptMixPool(stageId: string): ReadonlySet<string> {
  const script = resolveStageScript(stageId, true);
  return new Set(script.mixPool ?? script.waves.flatMap((wave) => wave.pool));
}


const stageId = 'pyramid';
const idle = { moveX: 0, moveY: 0 };

function setup() {
  const hero = createCharacter(
    { name: 'Pyramid test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'pyramid-test', createdAt: 1, characters: [] },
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
    ...hero, equipped: Object.fromEntries(Object.keys(equipment).map((slot) => [slot, 'test-' + slot])),
    mvpsDefeated: ['goblin_king_t'],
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

describe('原生夢羅克金字塔', () => {
  it('擴充開關不影響原生入口，王座 MVP 和 GS 370 均達標才可出發', () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: false }));
    const stage = getStageById(stageId)!;
    expect(listStages(false)).toBe(STAGES);
    expect(getStageById(stageId, true)).toBe(stage);
    expect(stage).toMatchObject({ map: 'pyramid', runLength: 720, levels: '41–44', spawnCell: [102, 163] });
    expect(configure(stageId)).toMatchObject({ stageId, expandedContent: false });
    expect(configure(stageId, { ...character, mvpsDefeated: ['goblin_king'] })).toBeNull();
    expect(configure(stageId, { ...character, equipped: {} })).toBeNull();
    expect(evaluateStageUnlockById({ ...character, gearScore: 369 }, stageId)?.unlocked).toBe(false);
    expect(evaluateStageUnlockById({ ...character, gearScore: 370 }, stageId)?.unlocked).toBe(true);
    expect(stageBgmId(stageId)).toBe('glast');
  });

  it('普通怪以 Lv 41 計算經驗，共用影響限於金字塔', () => {
    const stage = getStageById(stageId)!;
    expect(stage.waves).toHaveLength(6);
    expect(stage.waves?.[0]).toEqual({ from: 0, to: 90, pool: ['mummy', 'skeleton', 'familiar'], perSecond: 1.2, maxAlive: 55 });
    expect(stage.waves?.at(-1)).toMatchObject({ from: 600, to: 720, perSecond: 5.6, maxAlive: 300 });
    const script = resolveStageScript(stageId);
    const firstWaveExp = (getMonster('mummy')!.exp + getMonster('skeleton')!.exp + getMonster('familiar')!.exp) / 3;
    for (const id of stage.monsters) {
      const monster = createRuntimeMonster({
        id: 1, defId: id, x: 0, y: 0, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
        stageTier: 3, gemExpMult: 1.1, elite: false, script,
      })!;
      expect(monster.def.level).toBe(41);
      expect(monster.exp).toBe(getMonster(id)?.exp);
      expect(monster.exp * monster.gemMult).toBeCloseTo(firstWaveExp * 0.275);
    }
    expect(getMonster('ancient_mummy')).toMatchObject({ level: 27, tier: 'normal', undead: true });
    expect(getMonster('matyr')).toMatchObject({ level: 7, hp: 150, speed: 118 });
    expect(getMonster('mimic')).toMatchObject({ level: 27, hp: 2640, deathSound: 'pyramid_mimic_die2' });
    expect(getMonster('osiris')?.level).toBe(1);
  });

  it('俄塞里斯在原生金字塔召喚四隻木乃伊', () => {
    const { configure } = setup();
    const config = { ...configure(stageId)!, seed: 150 };
    const sim = createBattleSimulator();
    const { player } = sim.init(config);
    const saved = sim.toSnapshot(0);
    sim.fromSnapshot({ ...saved, time: 540, nextBoss: 3, mvpUntil: 720, expNext: 1e12,
      bosses: [{ id: 'osiris', hp: 2_600_000, maxHp: 2_600_000, x: player.x + 240, y: player.y }],
    }, config);
    const events = advance(sim, 42_000);
    expect(events.some((event) => event.type === 'boss_cast' && event.nameKey === '¡Levantaos, momias!')).toBe(true);
    const summons = events.filter((event) => event.type === 'monster_spawn' && event.defId === 'mummy');
    expect(summons.length).toBeGreaterThanOrEqual(4);
    expect(summons.length % 4).toBe(0);
    expect(events.some((event) => event.type === 'monster_spawn' && event.defId === 'zombie')).toBe(false);
  });

  it('依時程生成波次、精英和頭目，勝利時清場並發放結算', () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: false }));
    const config = {
      ...configure(stageId)!,
      seed: 150,
      mapBounds: { width: 6528, height: 6528, spawnX: 3280, spawnY: 5232 },
    } satisfies BattleInitConfig;
    const sim = createBattleSimulator();
    expect(sim.init(config).wave).toMatchObject({ stageId, mapId: 'pyramid', runLengthMs: 720_000 });
    const start = { ...sim.toSnapshot(0), expNext: 1e12 };
    sim.fromSnapshot({ ...start, time: 44.95 }, config);
    advance(sim, 3500);
    const early = sim.getState().monsters;
    expect(early.length).toBeGreaterThan(0);
    // 新局使用原作 mixPool：整關怪物池聯集都會出現，仍只能是本關的怪物。
    const pyramidPool = scriptMixPool(stageId);
    expect(early.every(({ defId }) => pyramidPool.has(defId))).toBe(true);
    expect(early.some(({ elite }) => elite)).toBe(true);

    for (const [index, [time, id, maxHp]] of [[180, 'ghostring', 950_000], [360, 'deviling', 1_200_000]].entries()) {
      sim.fromSnapshot({ ...start, time: Number(time) - 0.05, nextBoss: index }, config);
      expect(advance(sim, 50)).toContainEqual(expect.objectContaining({ type: 'boss_announce', defId: id, tier: 'mini' }));
      expect(sim.getState().monsters).toContainEqual(expect.objectContaining({ defId: id, maxHp, damage: 54 }));
    }
    sim.fromSnapshot({ ...start, time: 539.95, nextBoss: 2 }, config);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({
      type: 'boss_announce', defId: 'osiris', tier: 'mvp',
    }));
    expect(sim.getState().wave.mvpEnrageAtMs).toBe(720_000);

    const boss = sim.getState().monsters.find(({ defId }) => defId === 'osiris')!;
    expect(boss.maxHp).toBe(2_600_000);
    expect(advance(sim, 2500)).toContainEqual(expect.objectContaining({
      type: 'boss_cast', nameKey: expect.stringMatching(/Maldición|Arenas|Teletransporte|Levantaos/u),
    }));
    const survivingBoss = sim.getState().monsters.find(({ defId }) => defId === 'osiris')!;
    const snapshot = sim.toSnapshot(0);
    const saved = decodeRunSnapshot(encodeRunSnapshot({
      ...withBossHp(snapshot, 1),
      player: { x: survivingBoss.x - 32, y: survivingBoss.y },
    }))!;
    const resumed = createBattleSimulator();
    expect(resumed.fromSnapshot(saved, config).monsters).toContainEqual(expect.objectContaining({
      defId: 'osiris', hp: 1, maxHp: 2_600_000, damage: 75,
    }));
    resumed.spawnTestMonster({ defId: 'mummy', x: survivingBoss.x + 160, y: survivingBoss.y, hp: 9_999_999 });
    for (let elapsed = 0; elapsed < 6000 && resumed.getState().wave.lootUntilMs === null; elapsed += 50) {
      advance(resumed, 50);
    }
    const grace = resumed.getState();
    expect(grace.wave.lootUntilMs).not.toBeNull();
    expect(grace.wave.lootUntilMs! - grace.wave.elapsedMs).toBe(15_000);
    expect(grace.monsters).toHaveLength(0);
    expect(grace.wave.killsByMonster['mummy']).toBeUndefined();
    resumed.spawnTestMonster({ defId: 'mummy', x: grace.player.x, y: grace.player.y, hp: 9_999_999 });
    const residual = advance(resumed, 1000);
    expect(residual).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'pyramid_mummy_attack' }));
    expect(residual.some((event) => event.type === 'damage' && event.isPlayerTarget)).toBe(false);
    expect(advance(resumed, 15_000)).toContainEqual({ type: 'battle_end', victory: true });
    const summary = resumed.getState().summary!;
    expect(summary).toMatchObject({ stageId, victory: true, mvpsDefeated: ['osiris'] });

    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    const runs = TestBed.inject(RunProgress);
    runs.suspend(character.id, saved);
    expect(runs.read(character.id)?.stage).toBe(stageId);
    runs.settle(character.id, battleRewards(summary));
    expect(JSON.parse(storage.read(CHARACTER_STORAGE_KEY) ?? '[]')[0]).toMatchObject({
      mvpsDefeated: ['goblin_king_t', 'osiris'], stagesCleared: [stageId],
    });
    expect(runs.read(character.id)).toBeNull();
  });
});
