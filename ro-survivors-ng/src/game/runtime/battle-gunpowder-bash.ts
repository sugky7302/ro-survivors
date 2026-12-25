import { atMeleeContact, type MeleeContact } from '../events/melee-contact';
import { skillCastVolume } from '../skills/battle-skill-audio';
import { skillLevelValue } from '../skills/skill-level-curve.rules';
import { computeEffectiveSkillMod } from '../skills/skill-modifiers';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 怒爆的分項名稱，供傷害統計與命中流程區分衍生火圈。 */
export const GUNPOWDER_BASH_PART = 'gunpowderBash';

const MAGNUM = ACTIVE_SKILL_SPECS['magnum']!;
const RADIUS_FACTOR = 0.70;
const DAMAGE_FACTOR = 0.35;
const FIRE_DELAY_MS = 65;

/** 只借用正式怒爆的範圍與傷害倍率。結算火圈無須施放怒爆或排入它的冷卻。 */
export function burstGunpowderBash(
  host: Pick<BattleSimulationContext, 'derived' | 'difficulty' | 'stats' | 'skills' | 'events' | 'findEnemiesInRadius' | 'dealSkillDamage'>,
  contact: MeleeContact, x: number, y: number,
): void {
  contact.gunpowderBash = 'spent';
  const magnum = host.skills.find(skill => !skill.isBasic && skill.id === 'magnum');
  if (!magnum) return;
  const mods = computeEffectiveSkillMod(magnum, MAGNUM, host.stats, host.derived, host.difficulty.easy === 1);
  const nativeRadius = skillLevelValue('magnum', 'radius', 1) ?? MAGNUM.radius!;
  const radius = nativeRadius * host.stats.areaMult * mods.areaFactor * RADIUS_FACTOR;
  const rawDamage = MAGNUM.dmgBase * mods.dmgFactor * DAMAGE_FACTOR;
  host.events.push(
    atMeleeContact({ type: 'fx', x, y, radius, fx: 'fx_gunpowder_bash', durationMs: 520 }, contact),
    atMeleeContact({ type: 'sfx', sound: 'ef_magnumbreak', volume: skillCastVolume('ef_magnumbreak', 0.58),
      limit: 1, afterContactMs: FIRE_DELAY_MS }, contact),
  );
  // 凍結本次範圍的候選。擊殺引發的生成物不會加入同一火圈。
  const targets = host.findEnemiesInRadius(x, y, radius);
  for (const target of targets) {
    host.dealSkillDamage({
      targetId: target.id, rawDamage, skillId: MAGNUM.id, part: GUNPOWDER_BASH_PART,
      isBasic: false, element: MAGNUM.element, fromX: x, fromY: y, hitFlags: { knock: 0 },
      hitContext: { suppressEquipmentProcs: true, triggerOrigin: 'talent' }, meleeContact: contact,
    });
  }
}
