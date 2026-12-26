import type { SkillTargetRef } from '../skills/skill-execution-host';
import type { WizardTalentStrike } from '../talents/wizard-trial-state';
import { dealWizardTalentHit, type WizardTalentHost } from './wizard-talent-hit';

const REACH = 218;
const WIDTH = 36;
const MAX_TARGETS = 4;

/** 從冰箭落點沿詠唱方向尋找同一帶內的活敵。段尾由最後一名受擊敵人決定。 */
export function impactThunderIceNeedle(host: WizardTalentHost, strike: WizardTalentStrike, anchor: SkillTargetRef): void {
  const dx = anchor.x - strike.fromX;
  const dy = anchor.y - strike.fromY;
  const length = Math.hypot(dx, dy);
  const ux = length > 0 ? dx / length : 1;
  const uy = length > 0 ? dy / length : 0;
  const targets = host.findEnemiesInRadius(anchor.x, anchor.y, REACH + WIDTH).flatMap(target => {
    if (target.id === anchor.id) return [];
    const tx = target.x - anchor.x;
    const ty = target.y - anchor.y;
    const along = tx * ux + ty * uy;
    const across = tx * uy - ty * ux;
    return along > 0 && along <= REACH && Math.abs(across) <= WIDTH + target.radius * 0.45
      ? [{ target, along }] : [];
  }).sort((a, b) => a.along - b.along || a.target.id - b.target.id).slice(0, MAX_TARGETS - 1);
  const end = targets.at(-1);
  host.events.push(
    { type: 'fx', x: anchor.x, y: anchor.y, radius: WIDTH, fx: 'fx_trial_thunder_ice_needle', durationMs: 650,
      ...(end && { targetX: anchor.x + end.along * ux, targetY: anchor.y + end.along * uy }) },
    { type: 'sfx', sound: 'ef_lightbolt', volume: 0.66, limit: 1 },
  );
  dealWizardTalentHit(host, anchor, 'lightning', 'thunderIceNeedle', 'wind', strike.rawDamage * (end ? 0.59 : 1), anchor);
  for (const { target } of targets) {
    host.events.push({ type: 'fx', x: target.x, y: target.y, radius: 22, fx: 'fx_trial_needle_contact', durationMs: 290 });
    dealWizardTalentHit(host, target, 'lightning', 'thunderIceNeedle', 'wind', strike.rawDamage * 0.41 / targets.length, anchor);
  }
}
