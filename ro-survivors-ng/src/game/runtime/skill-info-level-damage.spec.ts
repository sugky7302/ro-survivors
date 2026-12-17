import { expect, it } from 'vitest';
import { computePlayerDamageMultiplier } from '../combat/damage-pipeline';
import { RUN_LEVEL_DAMAGE_PER_LEVEL } from '../combat/combat.constants';
import { getActiveSkillSpec } from '../stages';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

/** 技能資訊的「傷害」必須含角色等級成長，且與戰鬥實際套用的全域倍率同源。 */
function infoAt(level: number) {
  const { setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, stageId: 'prontera', seed: 42, character: { ...setup.character, level } });
  const slot = sim.skills[0];
  return { sim, slot, info: sim.getSkillTooltipStats(slot.id)! };
}

it('技能資訊傷害隨角色等級每級 ×1.03，並等於戰鬥實際全域倍率乘基礎值', () => {
  const low = infoAt(1);
  const high = infoAt(41);
  const spec = getActiveSkillSpec(high.slot.id)!;
  // 全域倍率的等級成長恰為每級 ×1.03。
  const growth = high.sim.stats.damageMult / low.sim.stats.damageMult;
  expect(growth).toBeCloseTo((1 + RUN_LEVEL_DAMAGE_PER_LEVEL) ** 40, 9);
  // 面板傷害含這個成長（另有隨屬性成長的技能威力，故比例略高）。
  expect(high.info.damagePerHit / low.info.damagePerHit).toBeGreaterThanOrEqual(growth);
  // 面板用的倍率與戰鬥全域倍率（無增益）相同。
  const noBuff = { damage: 0, morale: 0, blessing: 0, dodgeDmg: 0, ambush: 0 } as never;
  expect(computePlayerDamageMultiplier(high.sim.stats, noBuff, false)).toBeCloseTo(high.sim.stats.damageMult, 9);
  const factor = high.info.damagePerHit / (spec.dmgBase * high.sim.stats.damageMult);
  expect(1 + high.info.damageBonus).toBeCloseTo(high.sim.stats.damageMult * factor, 9);
});
