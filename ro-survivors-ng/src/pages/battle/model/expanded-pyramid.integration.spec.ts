import { TestBed } from '@angular/core/testing';
import { ACCOUNT_STASH_STORAGE_KEY } from '@entities/account-stash';
import { CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { getMonster, getMonsterAttributes, getOriginalMonsterAttributes } from '@entities/monster';
import { SETTINGS_KEY } from '@entities/player-settings';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';
import { evaluateStageUnlockById, getStageById, listStages, STAGES } from '@entities/stage';
import { RunProgress } from '@features/run-progress';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@shared/lib/storage';
import { describe, expect, it } from 'vitest';
import { stageBgmId } from './battle-audio';
import { battleConfig, battleRewards } from './battle-entry';
import { createBattleSimulator } from './battle-simulator';
import type { BattleEvent, BattleInitConfig, BattleSimulator } from './battle-state';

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

describe('E6-1 金字塔遠征', () => {
  it('關閉擴充內容時保留原作清單和預告，正式入口拒絕金字塔', () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: false }));
    expect(listStages(false)).toBe(STAGES);
    expect(getStageById(stageId)?.map).toBeUndefined();
    expect(configure(stageId)).toBeNull();
    expect(configure(stageId, character, true)).toBeNull();
    expect(configure('prontera')?.expandedContent).toBe(false);
  });

  it('同時要求裝備分數 1200 與王座 MVP，擴充怪物沿用 RO 屬性', () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: true }));
    expect(configure(stageId)).toMatchObject({ stageId, expandedContent: true });
    expect(configure(stageId, { ...character, mvpsDefeated: ['goblin_king'] })).toBeNull();
    expect(configure(stageId, { ...character, equipped: {} })).toBeNull();
    expect(evaluateStageUnlockById({ ...character, gearScore: 1199 }, stageId, true)?.unlocked).toBe(false);
    expect(evaluateStageUnlockById({ ...character, gearScore: 1200 }, stageId, true)?.unlocked).toBe(true);
    const stage = getStageById(stageId, true)!;
    for (const id of [...stage.monsters, ...stage.minis.map((mini) => mini.id)]) {
      expect(getMonster(id)?.level).toBeGreaterThan(40);
      expect(getMonsterAttributes(id)).toMatchObject({ source: 'RO Renewal' });
      expect(getOriginalMonsterAttributes(id)).toBeUndefined();
    }
    expect(stageBgmId(stageId)).toBe('glast');
  });

  it('經正式入口生成波次、精英與頭目，快照續玩後結算擊倒 MVP', () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: true }));
    const config = {
      ...configure(stageId)!,
      seed: 150,
      mapBounds: { width: 6400, height: 6400, spawnX: 4208, spawnY: 3472 },
    } satisfies BattleInitConfig;
    const sim = createBattleSimulator();
    expect(sim.init(config).wave).toMatchObject({ stageId, mapId: 'moc_pryd04', runLengthMs: 600_000 });
    const start = { ...sim.toSnapshot(0), expNext: 1e12 };
    sim.fromSnapshot({ ...start, time: 44.95 }, config);
    advance(sim, 3500);
    const early = sim.getState().monsters;
    expect(early.length).toBeGreaterThan(0);
    expect(early.every(({ defId }) => defId === 'verit' || defId === 'mummy')).toBe(true);
    expect(early.some(({ elite }) => elite)).toBe(true);

    sim.fromSnapshot({ ...start, time: 299.95 }, config);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({
      type: 'boss_announce', defId: 'ancient_mummy', tier: 'mini',
    }));
    expect(sim.getState().wave.waveIndex).toBe(2);
    sim.fromSnapshot({ ...start, time: 599.95, nextBoss: 1 }, config);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({
      type: 'boss_announce', defId: 'osiris', tier: 'mvp',
    }));
    expect(sim.getState().wave.mvpEnrageAtMs).toBe(720_000);

    const boss = sim.getState().monsters.find(({ defId }) => defId === 'osiris')!;
    expect(boss.maxHp).toBe(2_945_000);
    expect(advance(sim, 2500)).toContainEqual(expect.objectContaining({
      type: 'boss_cast', nameKey: expect.stringMatching(/Maldición|Arenas|Teletransporte/u),
    }));
    const snapshot = sim.toSnapshot(0);
    const saved = decodeRunSnapshot(encodeRunSnapshot({
      ...snapshot,
      player: { x: boss.x - 32, y: boss.y },
      bosses: snapshot.bosses.map((entry) => ({ ...entry, hp: 1 })),
    }))!;
    const resumed = createBattleSimulator();
    expect(resumed.fromSnapshot(saved, config).monsters).toContainEqual(expect.objectContaining({
      defId: 'osiris', hp: 1, maxHp: 2_945_000, damage: 108,
    }));
    expect(advance(resumed, 20_000)).toContainEqual({ type: 'battle_end', victory: true });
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
