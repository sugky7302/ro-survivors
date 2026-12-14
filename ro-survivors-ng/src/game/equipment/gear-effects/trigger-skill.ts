import { ACTIVE_SKILL_SPECS } from '../../skills/skill-specs.catalog';
import { skillLevelValue } from '../../skills/skill-level-curve.rules';
import type { GearTrigger } from './trigger-schema';

/** 依固定等級查詢基礎傷害、落點和控場，不受玩家已學技能或裝備加成影響。 */
export function triggerSkillValues({ skill, level }: GearTrigger) {
  const spec = ACTIVE_SKILL_SPECS[skill]!;
  const effect = spec.effects?.find(entry => entry.key === 'stun');
  const stunChance = effect
    ? Math.min(effect.max ?? 1, effect.base + (level - 1) * effect.step)
    : typeof spec.hit?.['stunChance'] === 'number' ? spec.hit['stunChance'] : 1;
  return {
    spec,
    damage: skillLevelValue(skill, 'dmg', level) ?? spec.dmgBase,
    hits: skillLevelValue(skill, 'ticks', level) ?? spec.ticks ?? 1,
    spread: skillLevelValue(skill, 'area', level),
    radius: spec.radius ?? 0,
    hit: { ...spec.hit, ...(spec.hit?.stun && { stunChance }) },
  };
}

/** 以中性威力估算一次施法的傷害、涵蓋範圍和至少一次暈眩的期望價值。 */
export function scoreTrigger(trigger: GearTrigger, weights: Readonly<Record<string, number>>): number {
  const { spec, damage, hits, spread, radius, hit } = triggerSkillValues(trigger);
  const power = damage * spec.dmgScale * hits;
  const reach = radius + (spread ?? 0) / 2;
  const stun = hit.stun ? (hit.stunChance ?? 1) : 0;
  const seconds = (1 - (1 - stun) ** hits) * (hit.stun ?? 0);
  const knock = hit.knock ?? 0;
  // 暈眩時不再擊退，且首領免疫控場。
  const displacement = (1 - stun) * 0.25 * knock / (100 + knock);
  return trigger.chance * (
    weights['damageMult']! * Math.log2(1 + power / 500) +
    weights['areaMult']! * reach / (100 + reach) +
    weights['stunChance']! * 0.5 * (seconds + displacement)
  );
}
