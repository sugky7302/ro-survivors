import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { expect, it } from 'vitest';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

it.each([true, false])('非演練角色只有進入訓練局才產生七乘區與命中來源，訓練模式 %s', training => {
  const { setup, first } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character: first, stageId: 'prontera', phasedSkills: true, ...(training && { training: true as const }) });
  const targetId = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 10, y: sim.playerY, hp: 100000 })!;
  const hit = { targetId, rawDamage: 100, skillId: 'bash', isBasic: false, element: 'neutral',
    fromX: sim.playerX, fromY: sim.playerY };
  sim.stats = { ...sim.stats, masteryBonus: 0.05, exaltedDamage: { melee: 0.12 } };
  sim.dealSkillDamage(hit);
  sim.dealSkillDamage({ ...hit, hitContext: { copy: true } });
  sim.dealSkillDamage({ ...hit, hitContext: { triggerOrigin: 'card', suppressEquipmentProcs: true } });
  sim.dealSkillDamage({ ...hit, hitContext: { triggerOrigin: 'talent', suppressEquipmentProcs: true } });
  const rows = sim.drainEvents().filter(event => event.type === 'training_hit');
  expect(rows.map(row => row.trigger)).toEqual(training ? ['normal', 'echo', 'card', 'talent'] : []);
  for (const row of rows) {
    expect(row.sources).toMatchObject({ mastery: 0.05, exalted: 1.12 });
    expect(row.skillId).toBe('bash');
    expect(Object.values(row.factors)).toHaveLength(7);
    expect(Object.values(row.factors).every(Number.isFinite)).toBe(true);
    expect(row.damage).toBeGreaterThan(0);
  }
});

it('訓練局實際發射的火箭術在延遲命中後仍能分辨原施放和複製', () => {
  const sim = new DefaultBattleSimulator();
  sim.init({ ...legacyExpedition().setup, training: true, stageId: 'prontera', phasedSkills: true,
    overflowRules: true, skillAtomsRules: 2, rng: () => 0.1 });
  sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 30, y: sim.playerY, hp: 1000000 });
  sim.stats = { ...sim.stats, dex: 100, int: 0, doubleChance: 1 };
  sim.skills.push(createRuntimeSkillSlot('firebolt', false));
  const hits = [];
  for (let step = 0; step < 100; step++) {
    sim.step(20, { moveX: 0, moveY: 0 });
    for (const event of sim.drainEvents()) {
      if (event.type === 'training_hit' && event.skillId === 'firebolt') hits.push(event.trigger);
    }
  }
  expect(hits).toContain('normal');
  expect(sim.stats.doubleChance).toBe(1);
  expect(hits).toContain('echo');
});
