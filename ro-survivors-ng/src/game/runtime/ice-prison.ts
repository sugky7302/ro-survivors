import { MonsterTier } from '../monsters/monster.constants';
import type { SkillTargetRef } from '../skills/skill-execution-host';
import type { WizardTalentStrike } from '../talents/wizard-trial-state';
import { dealWizardTalentHit, type WizardTalentHost } from './wizard-talent-hit';

export const ICE_PRISON_RADIUS = 92;
export const ICE_PRISON_WINDUP_MS = 140;
const ROOT_MS = 820;
const ROOT_GAP_MS = 6_500;
const MAX_TARGETS = 5;

/** 夾擊在合攏時取樣。頭目照常受傷，只有一般敵人會被限制走位。 */
export function impactIcePrison(host: WizardTalentHost, strike: WizardTalentStrike, center: SkillTargetRef): void {
  const candidates = host.findEnemiesInRadius(center.x, center.y, ICE_PRISON_RADIUS)
    .sort((a, b) => (a.x - center.x) ** 2 + (a.y - center.y) ** 2 -
      ((b.x - center.x) ** 2 + (b.y - center.y) ** 2) || a.id - b.id)
    .slice(0, MAX_TARGETS);
  host.events.push(
    { type: 'fx', x: center.x, y: center.y, radius: ICE_PRISON_RADIUS, fx: 'fx_trial_ice_prison', durationMs: 630 },
    { type: 'sfx', sound: 'ef_frostdiver2', volume: 0.59, limit: 1 },
  );
  // 首敵權重較高。額外目標均分餘額，使滿圈也不會隨怪量放大傷害上限。
  for (const target of candidates) {
    const monster = host.monstersById.get(target.id);
    if (monster?.tier === MonsterTier.Normal &&
        (monster.statuses.icePrisonUntilMs ?? -Infinity) + ROOT_GAP_MS - ROOT_MS <= host.elapsedMs) {
      monster.statuses.icePrisonUntilMs = host.elapsedMs + ROOT_MS;
    }
    const share = candidates.length === 1 ? 1 : target.id === center.id ? 0.58 : 0.42 / (candidates.length - 1);
    dealWizardTalentHit(host, target, 'coldbolt', 'icePrison', 'water', strike.rawDamage * share, center);
  }
}
