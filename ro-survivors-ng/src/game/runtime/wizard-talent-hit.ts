import type { SkillPoint, SkillTargetRef } from '../skills/skill-execution-host';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 巫師天賦共用的選敵、結算與呈現命令。 */
export type WizardTalentHost = Pick<BattleSimulationContext,
  'config' | 'derived' | 'difficulty' | 'stats' | 'skills' | 'events' | 'elapsedMs' | 'playerX' | 'playerY' |
  'findEnemiesInRadius' | 'findSkillEnemyById' | 'dealSkillDamage' | 'monstersById'>;

/** 穩定地按離指定位置的距離排序，並可排除原招目標。 */
export function nearestWizardTarget(
  host: WizardTalentHost, point: SkillPoint, range: number, excludedId?: number,
): SkillTargetRef | undefined {
  return host.findEnemiesInRadius(point.x, point.y, range)
    .filter(target => target.id !== excludedId)
    .sort((a, b) => (a.x - point.x) ** 2 + (a.y - point.y) ** 2 -
      ((b.x - point.x) ** 2 + (b.y - point.y) ** 2) || a.id - b.id)[0];
}

/** 交給原技能對應的魔法傷害流程，禁止裝備與天賦追加施放。 */
export function dealWizardTalentHit(
  host: WizardTalentHost, target: SkillTargetRef, skillId: string, part: string,
  element: string, rawDamage: number, origin: SkillPoint,
): void {
  host.dealSkillDamage({
    targetId: target.id, skillId, part, element, rawDamage, fromX: origin.x, fromY: origin.y,
    isBasic: false, hitFlags: { knock: 0 },
    hitContext: {
      triggerOrigin: 'talent', suppressEquipmentProcs: true,
      wizardTalentRollSeed: (host.config.seed ?? 0) ^ Math.imul(target.id, 0x6d2b79f5) ^ Math.round(host.elapsedMs * 60),
    },
  });
}
