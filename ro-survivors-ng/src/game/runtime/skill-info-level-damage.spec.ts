import { expect, it } from 'vitest';
import { RUN_LEVEL_DAMAGE_PER_LEVEL } from '../combat/combat.constants';
import { computePlayerDamageMultiplier } from '../combat/damage-pipeline';
import { getActiveSkillSpec } from '../stages';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

/** 局內等級 → 技能資訊。帳號角色等級不得影響這個成長。 */
function infoAt(runLevel: number, accountLevel = 1) {
  const { setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, stageId: 'prontera', seed: 42, character: { ...setup.character, level: accountLevel } });
  const internal = sim as unknown as { level: number; recomputeStats(full: boolean): void };
  internal.level = runLevel;
  internal.recomputeStats(false);
  const slot = sim.skills[0];
  return { sim, slot, info: sim.getSkillTooltipStats(slot.id)! };
}

it('技能資訊傷害隨局內等級每級 ×1.03，且與戰鬥全域倍率一致', () => {
  const low = infoAt(1);
  const high = infoAt(41);
  const spec = getActiveSkillSpec(high.slot.id)!;
  const growth = high.sim.stats.damageMult / low.sim.stats.damageMult;
  expect(growth).toBeCloseTo((1 + RUN_LEVEL_DAMAGE_PER_LEVEL) ** 40, 9);
  expect(high.info.damagePerHit / low.info.damagePerHit).toBeGreaterThanOrEqual(growth);
  const noBuff = { damage: 0, morale: 0, blessing: 0, dodgeDmg: 0, ambush: 0 } as never;
  expect(computePlayerDamageMultiplier(high.sim.stats, noBuff, false)).toBeCloseTo(high.sim.stats.damageMult, 9);
  const factor = high.info.damagePerHit / (spec.dmgBase * high.sim.stats.damageMult);
  expect(1 + high.info.damageBonus).toBeCloseTo(high.sim.stats.damageMult * factor, 9);
});

it('帳號角色等級不影響 ×1.03 成長', () => {
  expect(infoAt(1, 80).sim.stats.damageMult).toBeCloseTo(infoAt(1, 1).sim.stats.damageMult, 9);
});
