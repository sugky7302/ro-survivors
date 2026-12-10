import type { BossAtom } from '@entities/monster';

import type { BossAtomHost, BossAtomTask } from './boss-atom-queue';
import { fieldAngle, fieldCircle, fieldOffset } from './field-encounter-atoms';

/** 組合金幣落點、普通命中及真實傷害的預警。 */
type Warning = Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'handle' | 'at' | 'skillKey'>;

/** 維持金殼、棋盤與金字塔加招的相對時序。 */
export function startPyramidAtom(atom: Extract<BossAtom, { type: 'PyramidEncounter' }>, host: BossAtomHost): void {
  const { now, handle, source, target, rng } = host;
  const origin = { x: source.x, y: source.y };
  const direction = fieldAngle(origin, target);
  /** 為同一波保留警示的登記順序。 */
  const warn = (delay: number, warning: Warning) => host.enqueue({ type: 'warn', at: now + delay, handle, ...warning });
  switch (atom.script) {
    case 'goldShell': {
      const area = fieldCircle(origin, 230);
      host.guard(4500, 0.75);
      host.effect(area, area.radius, { sound: 'ef_coin2', volume: 0.5, limit: 2 });
      warn(0, { area, windupMs: 4500, multiplier: 2.6, fx: 'quiet', pose: true, pyramidCue: { kind: 'shell' } });
      return;
    }
    case 'greed': {
      const size = 95;
      host.pose(now);
      for (let wave = 0; wave < 3; wave++) {
        let firstTile = true;
        const delay = wave * 1050;
        for (let column = -2; column <= 2; column++) {
          for (let row = -2; row <= 2; row++) {
            if ((column + row + 4) % 2 !== wave % 2) continue;
            const center = { x: target.x + column * size, y: target.y + row * size };
            const area = { kind: 'line' as const, x: center.x - size / 2, y: center.y, radius: size, width: size, angle: 0 };
            host.enqueue({ type: 'goldDrop', at: (now + delay) + 480, handle, area });
            warn(delay, { area, windupMs: 1000, multiplier: 1.6, fx: 'gold', pose: false,
              pyramidCue: firstTile ? { kind: 'goldTile', point: center } : undefined });
            firstTile = false;
          }
        }
      }
      return;
    }
    case 'goldMandibles': {
      const radius = 235;
      const halfAngle = 0.65;
      const reach = radius * 0.6;
      host.face(target);
      warn(0, { area: { kind: 'cone', ...origin, angle: direction, radius, halfAngle },
        windupMs: 900, multiplier: 2.4, fx: 'gold', pose: true,
        pyramidCue: { kind: 'mandibles', point: fieldOffset(origin, direction, reach),
          radius: Math.max(radius * 0.2, Math.min(radius * 0.4, reach * Math.sin(halfAngle))) } });
      return;
    }
    case 'echo': {
      host.face(target);
      host.pose(now);
      const points = [target];
      const distance = 240;
      for (let index = 1; index < 3; index++) points.push(fieldOffset(points[index - 1]!, rng() * 2 * Math.PI, distance));
      for (const [index, aim] of points.entries()) {
        const shared = { windupMs: 1300, multiplier: 0, trueDamage: 0.3, fx: 'pyramid' as const, pose: false };
        warn(index * 450, { ...shared, area: fieldCircle(aim, 75), pyramidCue: { kind: 'native', points: [aim], radius: 75 } });
        const previous = points[index - 1];
        if (!previous) continue;
        const midpoint = { x: (previous.x + aim.x) / 2, y: (previous.y + aim.y) / 2 };
        warn(index * 450, { ...shared, area: { kind: 'line', ...previous, radius: distance, angle: fieldAngle(previous, aim), width: 42 },
          pyramidCue: { kind: 'native', points: [midpoint], radius: 42 } });
      }
      return;
    }
    case 'wings': {
      const gap = 42 * Math.PI / 180;
      const opening = direction + (rng() - 0.5) * (Math.PI - gap - 0.5);
      const radius = 540;
      host.face(target);
      host.pose(now);
      for (const [from, to] of [
        [direction - Math.PI / 2, opening - gap / 2], [opening + gap / 2, direction + Math.PI / 2],
      ] as const) {
        const halfAngle = (to - from) / 2;
        const points = Array.from({ length: 3 }, (_, index) => {
          const angle = from + (index + 0.5) * (to - from) / 3;
          return { x: origin.x + Math.cos(angle) * radius * 0.6, y: origin.y + Math.sin(angle) * radius * 0.6 };
        });
        warn(0, { area: { kind: 'cone', ...origin, angle: from + halfAngle, halfAngle, radius },
          windupMs: 1500, multiplier: 0, trueDamage: 0.3, fx: 'pyramid', pose: false,
          pyramidCue: { kind: 'native', points, radius: radius * 0.22 } });
      }
    }
  }
}
