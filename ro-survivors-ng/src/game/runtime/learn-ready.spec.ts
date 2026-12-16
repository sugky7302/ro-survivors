import { expect, it } from 'vitest';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { BattlePickerChoiceKind } from '../progression/picker-state';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

it('局內剛選到的新技能立刻出手，出手後才進入冷卻', () => {
  const { first, setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character: { ...first, job: 'mage' as const }, stageId: 'prontera', phasedSkills: true,
    overflowRules: true, training: true, skillAtomsRules: 4, rng: () => 0.05 });
  sim.applyPickerChoice({ kind: BattlePickerChoiceKind.NewSkill, targetId: 'psi_mantle' } as never);
  const casts: number[] = [];
  for (let t = 20; t <= 1000; t += 20) {
    sim.step(20, { moveX: 0, moveY: 0 });
    for (const e of sim.drainEvents()) if (e.type === 'skill_cast' && e.skillId === 'psi_mantle') casts.push(t);
  }
  expect(casts.length).toBeGreaterThan(0);
  expect(casts[0]).toBeLessThanOrEqual(40);
  const slot = sim.skills.find(s => s.id === 'psi_mantle')!;
  expect(slot.cooldownMs).toBeGreaterThan(15000);
  expect(createRuntimeSkillSlot('psi_mantle', false).readyOnLearn).toBeUndefined();
});
