import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';

import { createBattleSimulator } from './battle-simulator';

function initSim() {
  const sim = createBattleSimulator();
  const character = createCharacter(
    { name: 'SfxTester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'sfx-test', createdAt: 1, characters: [] },
  );
  sim.init({
    character,
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
  });
  return sim;
}

describe('戰鬥 sfx 事件（照原作 H.play）', () => {
  it('升級發 levelup（音量 0.6）', () => {
    const sim = initSim();
    const internal = sim as unknown as { gainRunExp: (exp: number) => void };
    internal.gainRunExp(1_000_000);
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'sfx' && e.sound === 'levelup' && e.volume === 0.6)).toBe(true);
  });

  it('拾取 zeny 發 ef_coin（音量 0.25、上限 2）', () => {
    const sim = initSim();
    const internal = sim as unknown as {
      pickups: Array<{ id: number; kind: string; x: number; y: number; value: number; magnetizing: boolean; vacuum: boolean; dead: boolean }>;
      collectPickup: (p: unknown) => void;
    };
    internal.pickups.push({ id: 1, kind: 'zeny', x: 1200, y: 1200, value: 10, magnetizing: false, vacuum: false, dead: false });
    internal.collectPickup(internal.pickups[0]);
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'sfx' && e.sound === 'ef_coin' && e.volume === 0.25 && e.limit === 2)).toBe(true);
  });

  it('拾取卡片發 ef_angelus（音量 0.35、上限 2）', () => {
    const sim = initSim();
    const internal = sim as unknown as {
      pickups: Array<{ id: number; kind: string; x: number; y: number; value: number; itemId?: number; quality?: number; magnetizing: boolean; vacuum: boolean; dead: boolean }>;
      collectPickup: (p: unknown) => void;
    };
    internal.pickups.push({ id: 2, kind: 'card', x: 1200, y: 1200, value: 0, itemId: 4001, magnetizing: false, vacuum: false, dead: false });
    internal.collectPickup(internal.pickups[0]);
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'sfx' && e.sound === 'ef_angelus' && e.volume === 0.35 && e.limit === 2)).toBe(true);
  });
});

describe('其餘戰鬥音效（照原作 H.play）', () => {
  it('開寶箱發 ef_coin（音量 0.5）', () => {
    const sim = initSim();
    const internal = sim as unknown as { zeny: number; tryOpenChest: () => boolean };
    internal.zeny = 99999;
    internal.tryOpenChest();
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'sfx' && e.sound === 'ef_coin' && e.volume === 0.5)).toBe(true);
  });

  it('HP 未滿時吃肉發 heal（音量 0.4）', () => {
    const sim = initSim();
    const internal = sim as unknown as {
      hp: number,
      pickups: Array<{ id: number; kind: string; x: number; y: number; value: number; magnetizing: boolean; vacuum: boolean; dead: boolean }>;
      collectPickup: (p: unknown) => void;
    };
    internal.hp -= 10;
    internal.pickups.push({ id: 3, kind: 'meat', x: 1200, y: 1200, value: 10, magnetizing: false, vacuum: false, dead: false });
    internal.collectPickup(internal.pickups[0]);
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'sfx' && e.sound === 'heal' && e.volume === 0.4)).toBe(true);
  });
});
