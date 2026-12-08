import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';

import { createBattleSimulator } from './battle-simulator';

function initSim() {
  const sim = createBattleSimulator();
  const character = createCharacter(
    { name: 'FleeTester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'flee-test', createdAt: 1, characters: [] },
  );
  sim.init({
    character,
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
  });
  return sim;
}

function spawnFleeingKing(sim: ReturnType<typeof createBattleSimulator>): void {
  sim.spawnTestMonster({ defId: 'goblin_king', x: 1500, y: 1500, tier: 'mvp' });
  // spawnTestMonster 會把 maxHp 設成 hp；測試直接改內部怪物的 hp（maxHp 保持定義值 2475000）。
  const internal = sim as unknown as { monsters: Array<{ defId: string; hp: number }> };
  const king = internal.monsters.find((m) => m.defId === 'goblin_king');
  if (king) king.hp = 1;
}

describe('goblin_king 低血逃跑的公告與音效（原作 Co.killEnemy）', () => {
  it('公告包含怪物名稱與書名號格式（key 為 {name}: «{line}»，名稱與台詞各自為翻譯鍵）', () => {
    const sim = initSim();
    spawnFleeingKing(sim);
    sim.step(50, { moveX: 0, moveY: 0 });
    const announce = sim.drainEvents().find((e) => e.type === 'announce');
    expect(announce).toBeDefined();
    expect(announce).toMatchObject({
      key: 'battle.ui.nameLine',
      args: {
        name: 'Goblin King',
        line: '¡Bah! Quedaos con esa chatarra... ¡El rey de los goblins volverá, y entonces os arrepentiréis!',
      },
    });
  });

  it('逃跑時不播死亡音效（無 sfx）', () => {
    const sim = initSim();
    spawnFleeingKing(sim);
    sim.step(50, { moveX: 0, moveY: 0 });
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'sfx')).toBe(false);
  });
});

describe('怪物死亡音效（原作 dieSounds）', () => {
  it('一般怪物死亡發出對應音效（poring → poring_die）', () => {
    const sim = initSim();
    sim.spawnTestMonster({ defId: 'poring', x: 1250, y: 1200 });
    let heardDeathSound = false;
    for (let i = 0; i < 60 && !heardDeathSound; i++) {
      sim.step(50, { moveX: 0, moveY: 0 });
      heardDeathSound = sim.drainEvents().some((event) => event.type === 'sfx' && event.sound === 'poring_die');
    }
    expect(heardDeathSound).toBe(true);
  });
});
