import type { BossAtom } from '../../monsters/boss-trees.schema';

import { deepTideAttackData as specs } from '../../stages/deep_tide_rift/deep-tide-attacks.catalog';
import type { BossAtomHost, BossAtomTask } from '../boss-atom-queue';
import { offsetTidePoint } from '../../stages/deep_tide_rift/deep-tide-attacks.rules';
import { TIDE_PILLAR_ID } from './encounter';

/** 依深潮招式的既有數值排程。預警保留施放當下的位置及朝向。 */
export function startDeepTideAtom(atom: Extract<BossAtom, { type: 'DeepTide' }>, context: BossAtomHost): void {
  const { now, handle, target, source } = context;
  const origin = { x: source.x, y: source.y };
  const angle = Math.atan2(target.y - origin.y, target.x - origin.x);
  const { windupMs, damage: multiplier, range } = specs[atom.attack];
  const warning = { type: 'warn', at: now, handle, windupMs, multiplier, pose: true } as const;
  context.face(target);
  switch (atom.attack) {
    case 'charge':
    case 'lance': {
      const reach = context.groundDistance(origin, angle, range);
      if (reach < 40) {
        context.lockFor(250);
        return;
      }
      const charge = atom.attack === 'charge';
      context.enqueue({ ...warning, fx: 'tideWater',
        area: { kind: 'line', ...origin, angle, width: charge ? 76 : 56, radius: reach },
        ...(charge && { dash: { to: offsetTidePoint(origin, angle, reach), durationMs: 260 } }) });
      return;
    }
    case 'sweep':
      context.enqueue({ ...warning, fx: 'tideSweep',
        area: { kind: 'cone', ...origin, angle, radius: range, halfAngle: 0.66 } });
      return;
    case 'rings':
    case 'doubleRing': {
      const spirit = atom.attack === 'rings';
      const gap = { angle: angle + 0.75, width: 0.9 };
      const fx = spirit ? 'tideSurge' : 'tideLordSurge';
      context.enqueue({ ...warning, fx,
        area: { kind: 'ring', ...origin, radius: 150, innerRadius: spirit ? 64 : 0, gap } });
      context.enqueue({ ...warning, at: now + 550, fx, pose: false,
        area: { kind: 'ring', ...origin, radius: 314, innerRadius: 150, gap } });
      return;
    }
    case 'lanes': {
      const safeLane = Math.floor(context.rng() * 4);
      for (let lane = 0; lane < 4; lane++) {
        if (lane === safeLane) continue;
        const point = offsetTidePoint(origin, angle, -140, (lane - 1.5) * 112);
        context.enqueue({ ...warning, oncePerHandle: true, fx: lane === (safeLane === 0 ? 1 : 0) ? 'tideLordSurge' : 'tideLordWave',
          area: { kind: 'line', ...point, angle, width: 90, radius: 770 } });
      }
      return;
    }
    case 'pillars': {
      for (const side of [-1, 1]) {
        const point = context.safe(offsetTidePoint(target, angle, 80, side * 138));
        const pillarId = context.spawnEncounterObject(TIDE_PILLAR_ID, point);
        if (pillarId === undefined) continue;
        const across = offsetTidePoint(origin, angle, 45, side * 127);
        const task: BossAtomTask = { ...warning, pillarId, fx: 'tidePillar',
          area: { kind: 'line', ...across, angle, width: 206, radius: 760 } };
        context.enqueue(task);
      }
    }
  }
}
