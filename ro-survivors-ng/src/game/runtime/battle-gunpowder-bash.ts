import { atMeleeContact, type MeleeContact } from '../events/melee-contact';
import { skillCastVolume } from '../skills/battle-skill-audio';
import { skillLevelValue } from '../skills/skill-level-curve.rules';
import { computeEffectiveSkillMod } from '../skills/skill-modifiers';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import type { RuntimeSkillSlot, SkillTargetRef } from '../skills/skill-execution-host';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 怒爆的分項名稱，供傷害統計與命中流程區分衍生火圈。 */
export const GUNPOWDER_BASH_PART = 'gunpowderBash';

const MAGNUM = ACTIVE_SKILL_SPECS['magnum']!;
const RADIUS_FACTOR = 0.70;
const DAMAGE_FACTOR = 0.25;
const FIRE_DELAY_MS = 65;

/** 範圍與傷害都借用局內怒爆修飾，讓集群選敵與火圈使用同一半徑。 */
function gunpowderBashPower(host: Pick<BattleSimulationContext, 'derived' | 'difficulty' | 'stats' | 'skills'>) {
  const magnum = host.skills.find(skill => !skill.isBasic && skill.id === 'magnum');
  if (!magnum) return;
  const mods = computeEffectiveSkillMod(magnum, MAGNUM, host.stats, host.derived, host.difficulty.easy === 1);
  const nativeRadius = skillLevelValue('magnum', 'radius', 1) ?? MAGNUM.radius!;
  return {
    radius: nativeRadius * host.stats.areaMult * mods.areaFactor * RADIUS_FACTOR,
    rawDamage: MAGNUM.dmgBase * mods.dmgFactor * DAMAGE_FACTOR,
  };
}

/** 先在狂擊射程內找火圈涵蓋敵人最多的位置，同數時用玩家距離與場上順序。 */
export function findGunpowderBashTargets(
  host: Pick<BattleSimulationContext, 'derived' | 'difficulty' | 'stats' | 'skills' | 'findEnemiesInRadius' |
    'findNearestEnemies' | 'playerX' | 'playerY'>,
  count: number, reach: number,
): SkillTargetRef[] {
  const power = gunpowderBashPower(host);
  if (!power) return host.findNearestEnemies(count, reach);
  const { playerX, playerY } = host;
  const neighbors = host.findEnemiesInRadius(playerX, playerY, reach + power.radius);
  const reachSq = reach * reach;
  const candidates: Array<{ enemy: SkillTargetRef; covered: number; distSq: number }> = [];
  for (const enemy of neighbors) {
    const distSq = (enemy.x - playerX) ** 2 + (enemy.y - playerY) ** 2;
    if (distSq > reachSq) continue;
    let covered = 0;
    for (const neighbor of neighbors) {
      if ((neighbor.x - enemy.x) ** 2 + (neighbor.y - enemy.y) ** 2 <= (power.radius + neighbor.radius) ** 2) covered++;
    }
    candidates.push({ enemy, covered, distSq });
  }
  candidates.sort((a, b) => b.covered - a.covered || a.distSq - b.distSq);
  return candidates.slice(0, count).map(({ enemy }) => enemy);
}

/** 只清除獨立冷卻。下一個戰鬥步仍須有目標，並走完尚未完成的動作與詠唱。 */
export function refreshGunpowderBashCooldown(slot: RuntimeSkillSlot): void {
  if (!slot.phases) {
    slot.cooldownMs = 0;
    slot.readyOnLearn = true;
    return;
  }
  slot.phases.cooldownMs = 0;
  slot.cooldownMs = slot.phases.actionMs + (slot.phases.retryMs ?? 0);
}

/** 只借用正式怒爆的範圍與傷害倍率。結算火圈無須施放怒爆或排入它的冷卻。 */
export function burstGunpowderBash(
  host: Pick<BattleSimulationContext, 'derived' | 'difficulty' | 'stats' | 'skills' | 'events' | 'findEnemiesInRadius' | 'dealSkillDamage'>,
  contact: MeleeContact, x: number, y: number,
): void {
  contact.gunpowderBash = 'spent';
  const power = gunpowderBashPower(host);
  if (!power) return;
  const { radius, rawDamage } = power;
  host.events.push(
    atMeleeContact({ type: 'fx', x, y, radius, fx: 'fx_gunpowder_bash', durationMs: 860 }, contact),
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
