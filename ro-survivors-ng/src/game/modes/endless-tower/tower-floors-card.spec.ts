import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../../characters/character.rules';
import { initialStats } from '../../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { createTowerProgress } from './progress.rules';
import { TOWER_RULES } from './floors.rules';

import { createBattleSimulator } from '../../runtime/battle-simulator';
import type { BattleSimulator } from '../../runtime/simulator';
import type { MutableEndlessState } from './endless-tower';

const STEP_MS = 50;

/** 將已開始的樓層快轉至達標的最後一步，讓正式步進結算與發卡。 */
function reachFloorDeadline(sim: BattleSimulator): void {
  const { endless } = sim as BattleSimulator & { endless: MutableEndlessState };
  endless.floorScore = endless.quota;
  endless.bossesSpawned = endless.spec.bosses.length;
  endless.leftMs = STEP_MS;
}

/** 使一般模式的戰鬥亂數可重現，以和樓層種子結果比較。 */
function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 建立騎士選卡情境使用的初始角色。 */
function createKnight() {
  return createCharacter(
    { name: 'TowerKnight', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'tower-floors-card', createdAt: 1, characters: [] },
  );
}

const TOWER_BLADE = {
  uid: 'tower-blade',
  itemId: 1104,
  quality: 4,
  refine: 10,
  tier: 3,
  ilvl: 60,
  affixes: [{ stat: 'str', value: 80 }],
  cards: [],
};

/** 逐層結算並選第一張卡，讓下一層沿用前次選擇。 */
function collectPicks(
  opts: { baseSeed: number; startFloor: number; floorsMode: boolean; normalRngSeed: number },
  pickCount: number,
): string[][] {
  const knight = {
    ...createKnight(),
    promotion: 'knight' as const,
    level: 60,
    jobLevel: 50,
    stats: { str: 999, agi: 99, vit: 200, int: 10, dex: 99, luk: 99 },
    equipped: { weapon: 'tower-blade' },
  };
  const sim = createBattleSimulator();
  let state = sim.init({
    character: knight,
    stash: normalizeAccountStash({ inventory: [TOWER_BLADE] }),
    stageId: 'endless',
    difficulty: DEFAULT_DIFFICULTY,
    towerStartFloor: opts.startFloor,
    towerMaxFloor: 60,
    towerFloorsMode: opts.floorsMode,
    seed: opts.baseSeed,
    towerProgress: {
      ...createTowerProgress(),
      earned: 9999,
      ups: { damage: 999, boss: 999, crit: 99, critDmg: 200, haste: 100, hp: 100, guard: 40 },
      skills: ['bash', 'magnum_break'],
    },
    rng: createSeededRng(opts.normalRngSeed),
  });

  const picks: string[][] = [];
  const clearedFloors: number[] = [];
  const waitMs = (TOWER_RULES.introSeconds + (pickCount - 1) * TOWER_RULES.restSeconds) * 1000;
  const limitMs = waitMs + (pickCount + 1) * STEP_MS;
  for (let elapsedMs = 0; elapsedMs < limitMs && picks.length < pickCount; elapsedMs += STEP_MS) {
    if (state.endless?.state === 'fight') reachFloorDeadline(sim);
    state = sim.step(STEP_MS, { moveX: 0, moveY: 0 });
    for (const event of sim.drainEvents()) {
      if (event.type === 'tower_floor_clear') clearedFloors.push(event.floor);
    }
    if (state.phase === 'picker') {
      picks.push(state.pendingPicker!.choices.map((choice) => choice.id));
      state = sim.choosePickerOption(0);
    }
    if (state.phase === 'victory' || state.phase === 'defeat') break;
  }
  expect(picks).toHaveLength(pickCount);
  expect(clearedFloors).toEqual(Array.from({ length: pickCount }, (_, index) => opts.startFloor + index));
  return picks;
}

describe('樓層模式固定種子抽卡（原作 offerCard sw）', { timeout: 20_000 }, () => {
  it('同一樓層種子下，即使一般 RNG 改變，前三次選卡仍相同', () => {
    const a = collectPicks({ baseSeed: 42, startFloor: 1, floorsMode: true, normalRngSeed: 2026 }, 3);
    const b = collectPicks({ baseSeed: 42, startFloor: 1, floorsMode: true, normalRngSeed: 999 }, 3);
    expect(a).toEqual([
      ['new:bowling_bash', 'new:provoke', 'new:auto_counter'],
      ['new:brandish_spear', 'up:atk_sword:dmg:0', 'up:bowling_bash:dmg:0'],
      ['new:spear_boomerang', 'up:atk_sword:dmg:1', 'up:brandish_spear:dmg:2'],
    ]);
    expect(a).toEqual(b);
  });

  it('不同樓層內容不同', () => {
    const floor1 = collectPicks({ baseSeed: 42, startFloor: 1, floorsMode: true, normalRngSeed: 2026 }, 1);
    const floor2 = collectPicks({ baseSeed: 42, startFloor: 2, floorsMode: true, normalRngSeed: 2026 }, 1);
    expect(floor1).not.toEqual(floor2);
  });

  it('一般模式不受固定種子影響（不同一般 RNG 種子給不同卡）', () => {
    const a = collectPicks({ baseSeed: 42, startFloor: 1, floorsMode: false, normalRngSeed: 100 }, 1);
    const b = collectPicks({ baseSeed: 42, startFloor: 1, floorsMode: false, normalRngSeed: 999 }, 1);
    expect(a).not.toEqual(b);
  });
});
