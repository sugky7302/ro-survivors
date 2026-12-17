import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { CURSED_CHEST_GUARDS } from '../combat/battle-constants';
import { rollChestChoices } from '../progression/picker-system';
import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import { getMonster } from '../monsters/monsters.rules';
import { createBattleSimulator } from './battle-simulator';
import type { BattleInitConfig } from './battle-init';
import type { BattleSimulator } from './simulator';

const center = 1200;
const idle = { moveX: 0, moveY: 0 };

function config(): BattleInitConfig {
  return {
    character: createCharacter(
      { name: 'Cursed', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'cursed', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: center, spawnY: center },
    rng: () => 0.95,
  };
}

function restore(changes: Partial<RunSnapshotV1>): BattleSimulator {
  const settings = config();
  const sim = createBattleSimulator();
  sim.init(settings);
  sim.fromSnapshot({ ...sim.toSnapshot(0), expNext: 1_000_000, zeny: 100_000, ...changes }, settings);
  sim.drainEvents();
  return sim;
}

describe('詛咒寶箱', () => {
  it('第一次碰到先召喚守衛精英，寶箱留在原地且不開箱', () => {
    const sim = restore({ pickups: [{ kind: 'chest', x: center, y: center, value: 0, cursed: 1 }] });
    sim.step(50, idle);
    const events = sim.drainEvents();
    const spawns = events.filter(event => event.type === 'monster_spawn');
    expect(spawns).toHaveLength(CURSED_CHEST_GUARDS);
    expect(spawns.every(event => event.type === 'monster_spawn' && event.elite)).toBe(true);
    expect(events.some(event => event.type === 'chest_open')).toBe(false);
    expect(sim.getState().phase).toBe('running');
    const [chest] = sim.getState().pickups;
    expect(chest).toMatchObject({ kind: 'chest', cursed: true });
    // 存檔保留詛咒與守衛 ID，續玩後仍要先打倒守衛。
    const saved = sim.toSnapshot(1).pickups.find(pickup => pickup['kind'] === 'chest');
    expect(saved).toMatchObject({ cursed: 1 });
    expect(saved?.['guards']).toHaveLength(CURSED_CHEST_GUARDS);
  });

  it('守衛還活著時不能開，守衛都倒下後才開箱', () => {
    const sim = restore({ pickups: [{ kind: 'chest', x: center, y: center, value: 0, cursed: 1 }] });
    sim.step(50, idle);
    sim.drainEvents();
    sim.step(50, idle);
    expect(sim.drainEvents().some(event => event.type === 'chest_open')).toBe(false);
    expect(sim.getState().pickups.some(pickup => pickup.kind === 'chest')).toBe(true);

    // 守衛 ID 指向已不存在的怪物，等同全部被擊倒。
    const snapshot = sim.toSnapshot(2);
    const defeated = restore({
      pickups: snapshot.pickups.map(pickup => pickup['kind'] === 'chest' ? { ...pickup, guards: [999_001, 999_002, 999_003] } : pickup),
    });
    defeated.step(50, idle);
    expect(defeated.drainEvents().some(event => event.type === 'chest_open')).toBe(true);
    expect(defeated.getState().phase).toBe('picker');
  });

  it('場上只有蛹或蛋時，守衛仍用會移動且有傷害的怪物', () => {
    const sim = restore({ pickups: [{ kind: 'chest', x: center, y: center, value: 0, cursed: 1 }] });
    sim.spawnTestMonster({ defId: 'pupa', x: center + 400, y: center } as never);
    sim.step(50, idle);
    const guards = sim.getState().monsters.filter(monster => monster.elite);
    expect(guards).toHaveLength(CURSED_CHEST_GUARDS);
    expect(guards.every(monster => monster.defId !== 'pupa' && (getMonster(monster.defId)?.speed ?? 0) > 0)).toBe(true);
  });

  it('一般寶箱不受影響，直接開箱', () => {
    const sim = restore({ pickups: [{ kind: 'chest', x: center, y: center, value: 0 }] });
    sim.step(50, idle);
    expect(sim.drainEvents().some(event => event.type === 'chest_open')).toBe(true);
  });

  it('品質加成提高道具品質一級，最高為傳說', () => {
    const roll = (qualityBoost: number) => rollChestChoices({
      freeSlots: true, discovery: 0, easyMode: false, banishedIds: new Set(), focusedIds: new Set(),
      qualityBoost, rng: (() => { let seed = 7; return () => (seed = (seed * 16807) % 2147483647) / 2147483647; })(),
    }).map(choice => choice.rarity);
    const plain = roll(0);
    const boosted = roll(1);
    expect(boosted).toEqual(plain.map(rarity => Math.min(4, (rarity ?? 0) + 1)));
  });
});

describe('詛咒寶箱守衛死亡', () => {
  it('擊殺守衛不會再掉出寶箱', () => {
    const sim = restore({ pickups: [{ kind: 'chest', x: center, y: center, value: 0, cursed: 1 }] });
    sim.step(50, idle);
    const guards = sim.toSnapshot(1).pickups.find(p => p['kind'] === 'chest')?.['guards'] as number[];
    expect(guards).toHaveLength(CURSED_CHEST_GUARDS);
    const internal = sim as unknown as {
      monstersById: Map<number, unknown>;
      killMonster(monster: unknown): void;
    };
    for (const id of guards) internal.killMonster(internal.monstersById.get(id));
    const chests = sim.getState().pickups.filter(p => p.kind === 'chest');
    expect(chests).toHaveLength(1);
    expect(chests[0]).toMatchObject({ cursed: true });
  });
});
