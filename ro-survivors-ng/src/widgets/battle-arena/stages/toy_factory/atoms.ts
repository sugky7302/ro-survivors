import type { BossAtom } from '@entities/monster';
import type { BossAtomHost } from '../../model/boss-runtime/boss-atom-queue';
import { circle, goblinDirection, line, offset } from '../../model/boss-runtime/goblin-attacks';
import type { WorkshopJob } from '../../model/boss-runtime/workshop-encounter-queue';

/** 排程冰暴騎士與卡崙招式。在塔樓、競技場與測試召喚時沿用同一份規則。 */
export function startToyFactoryAtom(
  atom: Extract<BossAtom, { type: 'WorkshopEncounter' }>, host: BossAtomHost,
): boolean {
  const { now, handle, source, target, lockedTarget, rng } = host;
  const origin = { x: source.x, y: source.y };

  /** 將定時工作加入共用首領佇列，使續玩可恢復時間及次序。 */
  const queue = (delay: number, job: WorkshopJob) => host.enqueue({ type: 'workshop', at: now + delay, handle, job });

  switch (atom.script) {
    case 'coldBolt':
    case 'stormGust': {
      const storm = atom.script === 'stormGust';
      if (storm) host.face(target);
      host.pose(now);
      if (storm) {
        const area = circle(target, 270);
        host.warnNow({ area, windupMs: 1000, multiplier: 0, fx: 'stormVortex', pose: false });
        host.persist(area, 3600, { style: 'vortex', slow: 0.35,
          damage: { intervalMs: 600, delayMs: 400, multiplier: 0.55 } });
      }
      for (let index = 0; index < (storm ? 9 : 5); index++) {
        const angle = rng() * (Math.PI * 2);
        const distance = index === 0 ? 0 : rng() * (storm ? 230 : 150);
        queue(index * (storm ? 220 : 240), {
          kind: atom.script, fallback: lockedTarget, dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance,
        });
      }
      return true;
    }
    case 'frostDiver':
      host.warnNow({ area: circle(origin, 240), windupMs: 1300, multiplier: 2.3, fx: 'frostNova', pose: true,
        workshopCue: { kind: 'frostVortex' } });
      return true;
    case 'glacialLeap': {
      const to = host.safe(target);
      host.face(to);
      host.move(to, 780, 420, 'jump');
      host.warnNow({ area: circle(to, 130), windupMs: 1200, multiplier: 2.4, fx: 'frostNova', pose: true,
        workshopCue: { kind: 'slow', factor: 0.4, durationMs: 2000 } });
      return true;
    }
    case 'frostNova':
      queue(0, { kind: 'frostNova', origin, innerRadius: 0, radius: 180 });
      queue(450, { kind: 'frostNova', origin, innerRadius: 180, radius: 340 });
      return true;
    case 'windCutter': {
      const angle = goblinDirection(origin, target);
      host.face(target);
      host.warnNow({ area: { kind: 'cone', ...origin, angle, radius: 290, halfAngle: 0.7 },
        windupMs: 900, multiplier: 2.6, fx: 'windCutter', pose: true, workshopCue: { kind: 'windPush', angle } });
      return true;
    }
    case 'galeCharge': {
      const angle = goblinDirection(origin, target);
      host.face(target);
      host.warnNow({ area: line(origin, angle, 560, 110), windupMs: 950, multiplier: 2.5, fx: 'quiet', pose: true,
        workshopCue: { kind: 'galeDash', to: offset(origin, angle, 560) } });
      return true;
    }
    default:
      return false;
  }
}
