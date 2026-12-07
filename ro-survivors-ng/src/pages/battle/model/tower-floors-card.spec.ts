import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { createTowerProgress } from '@entities/tower';

import { createBattleSimulator } from './battle-simulator';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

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
  sim.init({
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
  for (let i = 0; i < 8000 && picks.length < pickCount; i++) {
    const cur = sim.getState();
    const target = cur.monsters[0];
    const st = sim.step(50, {
      moveX: target ? Math.sign(target.x - cur.player.x) : 0,
      moveY: target ? Math.sign(target.y - cur.player.y) : 0,
    });
    sim.drainEvents();
    if (st.phase === 'picker') {
      picks.push(st.pendingPicker!.choices.map((choice) => choice.id));
      sim.choosePickerOption(0);
    }
    if (st.phase === 'victory' || st.phase === 'defeat') break;
  }
  return picks;
}

// 每項測試都模擬完整的開局直到選卡，單獨執行時三項約 5 秒，平行執行時會超過預設的 5 秒。
describe('樓層模式固定種子抽卡（原作 offerCard sw）', { timeout: 20_000 }, () => {
  it('同一樓層、同一條件下兩次開局，前三次選卡內容相同', () => {
    const a = collectPicks({ baseSeed: 42, startFloor: 1, floorsMode: true, normalRngSeed: 2026 }, 3);
    const b = collectPicks({ baseSeed: 42, startFloor: 1, floorsMode: true, normalRngSeed: 2026 }, 3);
    expect(a.length).toBe(3);
    expect(a).toEqual(b);
  });

  it('不同樓層內容不同', () => {
    const floor1 = collectPicks({ baseSeed: 42, startFloor: 1, floorsMode: true, normalRngSeed: 2026 }, 1);
    const floor2 = collectPicks({ baseSeed: 42, startFloor: 2, floorsMode: true, normalRngSeed: 2026 }, 1);
    expect(floor1.length).toBe(1);
    expect(floor1).not.toEqual(floor2);
  });

  it('一般模式不受固定種子影響（不同一般 RNG 種子給不同卡）', () => {
    const a = collectPicks({ baseSeed: 42, startFloor: 1, floorsMode: false, normalRngSeed: 100 }, 1);
    const b = collectPicks({ baseSeed: 42, startFloor: 1, floorsMode: false, normalRngSeed: 999 }, 1);
    expect(a.length).toBe(1);
    expect(a).not.toEqual(b);
  });
});
