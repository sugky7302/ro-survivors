import type { SkillTargetRef } from '../skills/skill-execution-host';
import type { WizardTalentStrike } from '../talents/wizard-trial-state';
import { dealWizardTalentHit, type WizardTalentHost } from './wizard-talent-hit';

const REACH = 278;
const WIDTH = 56;
const MAX_TARGETS = 5;

/** 從冰箭落點沿詠唱方向尋找活敵。呈現依傷害順序使用實際的敵人座標。 */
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
  const points = [anchor, ...targets.map(entry => entry.target)].map(({ x, y }) => ({ x, y }));
  const end = points.length > 1 ? points.at(-1) : undefined;
  host.events.push(
    { type: 'fx', x: anchor.x, y: anchor.y, radius: WIDTH, fx: 'fx_trial_thunder_ice_needle', durationMs: 710, points,
      ...(end && { targetX: end.x, targetY: end.y }) },
    { type: 'sfx', sound: 'ef_lightbolt', volume: 0.66, limit: 1 },
  );
  dealWizardTalentHit(host, anchor, 'lightning', 'thunderIceNeedle', 'wind', strike.rawDamage * (end ? 0.59 : 1), anchor);
  for (const { target } of targets) {
    dealWizardTalentHit(host, target, 'lightning', 'thunderIceNeedle', 'wind', strike.rawDamage * 0.41 / targets.length, anchor);
  }
}
