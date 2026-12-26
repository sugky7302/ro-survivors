import { MonsterTier } from '../monsters/monster.constants';
import type { SkillPoint, SkillTargetRef } from '../skills/skill-execution-host';
import type { WizardTalentStrike } from '../talents/wizard-trial-state';
import { dealWizardTalentHit, type WizardTalentHost } from './wizard-talent-hit';

export const ICE_PRISON_RADIUS = 148;
export const ICE_PRISON_WINDUP_MS = 218;
const ROOT_MS = 820;
const ROOT_GAP_MS = 6_500;
const MAX_TARGETS = 6;
const CENTER_TARGET_WEIGHT = 3;

/** 用冰箭附近最密的一群決定中心。在數量相同時優先選角色外側的敵群。 */
export function aimIcePrison(host: WizardTalentHost, anchor: SkillTargetRef): SkillTargetRef {
  const nearby = host.findEnemiesInRadius(anchor.x, anchor.y, ICE_PRISON_RADIUS * 1.55);
  const radiusSq = ICE_PRISON_RADIUS ** 2;
  const candidates = nearby.filter(enemy => (enemy.x - anchor.x) ** 2 + (enemy.y - anchor.y) ** 2 <= radiusSq);
  let center = anchor;
  let bestCount = 0;
  let bestDistance = -1;
  for (const candidate of candidates) {
    const count = nearby.filter(enemy => (enemy.x - candidate.x) ** 2 + (enemy.y - candidate.y) ** 2 <= radiusSq).length;
    const distance = (candidate.x - host.playerX) ** 2 + (candidate.y - host.playerY) ** 2;
    if (count > bestCount || (count === bestCount && distance > bestDistance)) {
      center = candidate;
      bestCount = count;
      bestDistance = distance;
    }
  }
  return center;
}

/** 依據冰柱升起時的中心夾擊，並回報真正受到定身的個別落點。 */
export function impactIcePrison(host: WizardTalentHost, strike: WizardTalentStrike, fallback: SkillTargetRef): void {
  const planned = host.findEnemiesInRadius(strike.x, strike.y, ICE_PRISON_RADIUS);
  const center: SkillPoint = planned.length > 0 ? strike : fallback;
  const candidates = (planned.length > 0 ? planned : host.findEnemiesInRadius(center.x, center.y, ICE_PRISON_RADIUS))
    .sort((a, b) => (a.x - center.x) ** 2 + (a.y - center.y) ** 2 -
      ((b.x - center.x) ** 2 + (b.y - center.y) ** 2) || a.id - b.id)
    .slice(0, MAX_TARGETS);
  host.events.push(
    { type: 'fx', x: center.x, y: center.y, radius: ICE_PRISON_RADIUS, fx: 'fx_trial_ice_prison', durationMs: 770 },
    { type: 'sfx', sound: 'talentIcePrisonImpact', volume: 0.9, limit: 1 },
  );
  // 集中傷害在最靠圈心的敵人，使冰柱夾擊能收掉中心目標。
  // 依權重分配同一份施放預算，避免目標數增加時提高傷害上限。
  const totalWeight = CENTER_TARGET_WEIGHT + candidates.length - 1;
  for (const [index, target] of candidates.entries()) {
    const monster = host.monstersById.get(target.id);
    if (monster?.tier === MonsterTier.Normal &&
        (monster.statuses.icePrisonUntilMs ?? -Infinity) + ROOT_GAP_MS - ROOT_MS <= host.elapsedMs) {
      monster.statuses.icePrisonUntilMs = host.elapsedMs + ROOT_MS;
      host.events.push({ type: 'fx', x: target.x, y: target.y, radius: target.radius,
        fx: 'fx_trial_ice_prison_enemy', durationMs: ROOT_MS });
    }
    const share = (index === 0 ? CENTER_TARGET_WEIGHT : 1) / totalWeight;
    dealWizardTalentHit(host, target, 'coldbolt', 'icePrison', 'water', strike.rawDamage * share, center);
  }
}
