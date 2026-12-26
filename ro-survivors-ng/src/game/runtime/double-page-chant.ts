import type { SkillTargetRef } from '../skills/skill-execution-host';
import type { WizardTalentStrike } from '../talents/wizard-trial-state';
import { dealWizardTalentHit, nearestWizardTarget, type WizardTalentHost } from './wizard-talent-hit';

export const DOUBLE_PAGE_FLIGHT_MS = 300;

/** 左書指向原目標，右書攔截最近的其他威脅。只有一名敵人時兩書指向同處。 */
export function planDoublePageChant(host: WizardTalentHost, main: SkillTargetRef, rawDamage: number): WizardTalentStrike {
  const origin = { x: host.playerX, y: host.playerY };
  const second = nearestWizardTarget(host, origin, 380, main.id);
  const target = second ?? main;
  host.events.push({
    type: 'fx', ...origin, radius: second ? 25 : 35, durationMs: 730, fx: 'fx_trial_double_page_chant',
    points: [{ x: main.x, y: main.y }, { x: target.x, y: target.y }],
  });
  return {
    dueMs: host.elapsedMs + DOUBLE_PAGE_FLIGHT_MS, targetId: target.id, x: target.x, y: target.y,
    fromX: origin.x, fromY: origin.y, rawDamage, primary: { id: main.id, x: main.x, y: main.y },
  };
}

/** 雙書共用一次傷害預算。若備援後合擊同一敵人，只結算一次總額。 */
export function impactDoublePageChant(host: WizardTalentHost, strike: WizardTalentStrike, target: SkillTargetRef): void {
  const origin = { x: strike.fromX, y: strike.fromY };
  const saved = strike.primary;
  const main = saved
    ? host.findSkillEnemyById(saved.id) ?? nearestWizardTarget(host, saved, 132) ?? target
    : target;
  const first = target.id === main.id || !saved ? 1 : 0.34;
  dealWizardTalentHit(host, main, 'firebolt', 'doublePageChant', 'fire', strike.rawDamage * first, origin);
  if (first !== 1) {
    dealWizardTalentHit(host, target, 'firebolt', 'doublePageChant', 'fire', strike.rawDamage * (1 - first), origin);
  }
  host.events.push(
    { type: 'fx', x: target.x, y: target.y, targetX: strike.fromX, targetY: strike.fromY,
      points: [{ x: main.x, y: main.y }, { x: target.x, y: target.y }],
      radius: first === 1 ? 35 : 25, durationMs: 580, fx: 'fx_trial_page_contact' },
    { type: 'sfx', sound: 'ef_firehit', volume: 0.62, limit: 1 },
  );
}
