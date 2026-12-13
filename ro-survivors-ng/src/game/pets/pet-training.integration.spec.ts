import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { readPetTraining } from './pet-training.rules';
import type { PetTraining } from './pet-training.types';
import { describe, expect, it } from 'vitest';

import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleInitConfig } from '../runtime/battle-init';
import type { BattleSimulator } from '../runtime/simulator';

const CENTER = 2400;
const IDLE = { moveX: 0, moveY: 0 };
const FRAME = 1000 / 60;

/** 以正式續玩入口載入指定的掉落物及帳號訓練。 */
function setup(shared: PetTraining['shared'] = {}, pickups: {kind: string; x: number; y: number; value: number}[] = [], owned = true) {
  const hero = createCharacter(
    { name: 'Marina', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'pet-tests', createdAt: 1, characters: [] },
  );
  const config: BattleInitConfig = {
    character: { ...hero, pet: 'poring' }, stash: normalizeAccountStash(),
    pets: { pets: owned ? { poring: { intimacy: 250 } } : {}, training: readPetTraining({ shared }) },
    difficulty: DEFAULT_DIFFICULTY, stageId: 'prontera', isStory: true, seed: 7,
    mapBounds: { width: 4800, height: 4800, spawnX: CENTER, spawnY: CENTER, isWalkable: () => true },
    rng: () => 0.99,
  };
  const sim = createBattleSimulator();
  sim.init(config);
  const snap = { ...sim.toSnapshot(0), pickups, expNext: 1e9 };
  return { sim, config, snap, state: sim.fromSnapshot(snap, config) };
}

/** 跑固定數量的模擬步後回傳狀態。 */
function step(sim: BattleSimulator, count: number) {
  for (let i = 0; i < count; i++) sim.step(FRAME, IDLE);
  return sim.getState();
}

/** 建立玩家右側的固定資源。 */
function drop(kind: string, distance: number, value = 10) {
  return { kind, x: CENTER + distance, y: CENTER - 20, value };
}

describe('戰鬥寵物訓練', () => {
  it('解鎖後搬回範圍外結晶，返抵才得到經驗，休息兩秒且不搬寶箱', () => {
    const { sim, state } = setup({ gather: 1 }, [drop('gem_blue', -200), drop('gem_yellow', 210), drop('chest', 225)]);
    expect(state.player.stats.pickupRadius).toBeLessThan(200);
    expect(step(sim, 1).pet?.action).toBe('seek');
    for (let i = 0; i < 100 && sim.getState().pet?.action !== 'return'; i++) step(sim, 1);
    const carrying = sim.getState();
    expect(carrying.pet?.action).toBe('return');
    expect(carrying.player.exp).toBe(0);
    const carried = carrying.pickups.find((pickup) => pickup.petCarried);
    expect(carried).toMatchObject({ kind: 'gem', x: carrying.pet!.x, y: carrying.pet!.y });

    for (let i = 0; i < 130 && sim.getState().player.exp === 0; i++) step(sim, 1);
    expect(sim.getState().player.exp).toBe(10 * state.player.stats.expMult);
    const rested = step(sim, 119);
    expect(rested.pet?.action).toBe('follow');
    expect(rested.pickups).toHaveLength(2);
    expect(step(sim, 2).pet?.action).toBe('seek');
    const finished = step(sim, 340);
    expect(finished.player.exp).toBe(20 * state.player.stats.expMult);
    expect(finished.pickups.map(({ kind }) => kind)).toEqual(['chest']);
    expect(finished.loot.chestsOpened).toBe(0);
  });

  it('尋金者優先搬金幣並加 10%，結晶牧者放大結晶搜尋半徑', () => {
    const gold = setup({ gather: 1, gold: 1 }, [drop('gem_red', -180), drop('zeny', 220, 100)]);
    for (let i = 0; i < 220 && gold.sim.getState().loot.zeny === 0; i++) step(gold.sim, 1);
    expect(gold.sim.getState().loot.zeny).toBeCloseTo(110);
    expect(gold.sim.getState().player.exp).toBe(0);
    const crystal = setup({ gather: 1, crystal: 1, leash: 3 }, [drop('gem_blue', 560), drop('zeny', 200, 100)]);
    for (let i = 0; i < 550 && crystal.sim.getState().player.exp === 0; i++) step(crystal.sim, 1);
    expect(crystal.sim.getState().player.exp).toBeCloseTo(10 * crystal.state.player.stats.expMult);
    expect(crystal.sim.getState().loot.zeny).toBe(0);
  });

  it('未解鎖時維持 80 單位跟隨，未擁有的寵物不會進場', () => {
    const locked = setup({}, [drop('gem_red', 180)]);
    expect(step(locked.sim, 300).pickups).toHaveLength(1);
    const pet = locked.sim.getState().pet!;
    expect(Math.hypot(pet.x - CENTER, pet.y - CENTER)).toBe(80);
    expect(setup({ gather: 1 }, [], false).state.pet).toBeUndefined();
  });

  it('開啟寵物本能後，波利等到二十秒才治療', () => {
    const { sim, config, snap, state } = setup({ instinct: 1 });
    sim.fromSnapshot({ ...snap, hp: Math.ceil(state.player.maxHp * 0.5) }, config);
    step(sim, 1198);
    expect(sim.drainEvents().filter((event) => event.type === 'fx' && event.fx === 'str_holyhit')).toHaveLength(0);
    const hp = sim.getState().player.hp;
    step(sim, 4);
    const events = sim.drainEvents();
    expect(events).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'str_holyhit' }));
    expect(sim.getState().player.hp).toBeGreaterThan(hp);
  });
});
