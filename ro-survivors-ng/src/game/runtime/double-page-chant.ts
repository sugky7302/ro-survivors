import type { SkillTargetRef } from '../skills/skill-execution-host';
import type { WizardTalentStrike } from '../talents/wizard-trial-state';
import { dealWizardTalentHit, nearestWizardTarget, type WizardTalentHost } from './wizard-talent-hit';

export const DOUBLE_PAGE_FLIGHT_MS = 200;

/** 完成詠唱時鎖定離角色最近的第二個威脅。單敵時，兩頁共用原招的瞄點。 */
export function planDoublePageChant(
  host: WizardTalentHost, main: SkillTargetRef, rawDamage: number,
): WizardTalentStrike {
  const origin = { x: host.playerX, y: host.playerY };
  const second = nearestWizardTarget(host, origin, 380, main.id);
  const target = second ?? main;
  host.events.push({
    type: 'fx', ...origin, radius: second ? 25 : 35,
    durationMs: DOUBLE_PAGE_FLIGHT_MS + 370, fx: 'fx_trial_double_page_chant',
  });
  return { dueMs: host.elapsedMs + DOUBLE_PAGE_FLIGHT_MS, targetId: target.id, x: target.x, y: target.y,
    fromX: origin.x, fromY: origin.y, rawDamage, ...(!second && { combined: true }) };
}

/** 落地時以重查結果發出命中效果與數字。第二頁永遠只結算一發。 */
export function impactDoublePageChant(host: WizardTalentHost, strike: WizardTalentStrike, target: SkillTargetRef): void {
  host.events.push(
    { type: 'fx', x: target.x, y: target.y, targetX: strike.fromX, targetY: strike.fromY,
      radius: strike.combined ? 35 : 25, durationMs: 540, fx: 'fx_trial_page_contact' },
    { type: 'sfx', sound: 'ef_firehit', volume: 0.62, limit: 1 },
  );
  dealWizardTalentHit(host, target, 'firebolt', 'doublePageChant', 'fire', strike.rawDamage, { x: strike.fromX, y: strike.fromY });
}
