import { expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { DefaultBattleSimulator } from './battle-simulator';

/** 固定波利之王首招為三連跳，停用一般波次以隔離反擊來源。 */
function jumpingBoss(enabled: boolean) {
  const sim = new DefaultBattleSimulator();
  const character = createCharacter(
    { name: '測試', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'counter', createdAt: 1, characters: [] },
  );
  sim.init({
    character: { ...character, stats: { ...character.stats, vit: 50 } },
    stash: normalizeAccountStash({}), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200 },
    seed: 19, rng: () => 0.99, isStory: true, stageMixPoolRules: false, dodgeCounterRules: enabled,
  });
  const id = sim.spawnTestMonster({ defId: 'mastering', x: 1380, y: 1200, hp: 100000 })!;
  const boss = sim.monstersById.get(id)!;
  const slot = createRuntimeSkillSlot('counter_kick', false);
  sim.skills.push(slot);
  /** 按戰鬥核心容許的最大步長推進，不改變方向。 */
  function advance(ms: number) {
    for (let t = 0; t < ms; t += 50) sim.step(50, { moveX: 0, moveY: 0 });
  }
  advance(2500);
  expect(sim.bossAttacks.view(boss, sim.elapsedMs)?.bossTelegraphs?.[0]?.radius).toBe(92);
  return { sim, boss, slot, advance };
}

it('跳躍落點可續接，避開首段後共用冷卻，重載後後續命中不能再次反擊', () => {
  const { sim, boss, slot, advance } = jumpingBoss(true);
  const saved = sim.bossAttacks.captureTree(boss)!;
  expect(saved.queue).toContainEqual(expect.objectContaining({ counterOrigin: { x: 1200, y: 1200 } }));
  sim.bossAttacks.restoreTree(boss, saved, sim.elapsedMs);
  sim.moveStoryPlayer(1080, 1200);
  advance(1000);
  expect(slot.cooldownMs).toBeGreaterThan(0);
  const after = sim.bossAttacks.captureTree(boss)!;
  expect(after.counteredHandles).toHaveLength(1);
  sim.bossAttacks.restoreTree(boss, after, sim.elapsedMs);
  // 即使冷卻已結束，第二跳仍屬於原本的施法。
  slot.cooldownMs = 0;
  advance(1100);
  expect(slot.cooldownMs).toBe(0);
});

it('未啟用新規則的舊局閃避不反擊，第二跳受擊仍能反擊', () => {
  const { sim, slot, advance } = jumpingBoss(false);
  sim.moveStoryPlayer(1080, 1200);
  advance(1000);
  expect(slot.cooldownMs).toBe(0);
  advance(1100);
  expect(slot.cooldownMs).toBeGreaterThan(0);
});
