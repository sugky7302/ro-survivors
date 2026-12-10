import type { BossAtom } from '@entities/monster';

import type { BossAtomHost, BossAtomTask } from './boss-atom-queue';
import { circle, goblinDirection, line, offset } from './goblin-attacks';
import type { WorkshopJob } from './workshop-encounter-queue';

const fireSprites = ['str_firehit1', 'str_firehit2', 'str_firehit3'] as const;
const turn = Math.PI * 2;

/** 建立玩具工廠、金字塔及蒸氣騎士招式的可保存工作。 */
export function startWorkshopAtom(atom: Extract<BossAtom, { type: 'WorkshopEncounter' }>, host: BossAtomHost): void {
  const { now, handle, source, target, lockedTarget, rng } = host;
  const origin = { x: source.x, y: source.y };

  /** 登記場地工作，交由首領排程器保存及推進。 */
  const queue = (delay: number, job: WorkshopJob) => host.enqueue({ type: 'workshop', at: now + delay, handle, job });
  /** 用預警順序決定同一時刻的命中與效果。 */
  const warn = (delay: number, data: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'at' | 'handle'>) =>
    host.enqueue({ ...data, type: 'warn', at: now + delay, handle });

  switch (atom.script) {
    case 'tombRings':
      host.pose(now);
      for (let index = 0; index < 3; index++) {
        warn(index * 1200, { area: { kind: 'ring', ...origin, innerRadius: index * 140, radius: (index + 1) * 140 },
          windupMs: 1500, multiplier: 0, trueDamage: 0.3, fx: 'pyramidRings', pose: false });
      }
      break;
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
        const angle = rng() * turn;
        const distance = index === 0 ? 0 : rng() * (storm ? 230 : 150);
        queue(index * (storm ? 220 : 240), {
          kind: atom.script, fallback: lockedTarget, dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance,
        });
      }
      break;
    }
    case 'frostDiver':
      host.warnNow({ area: circle(origin, 240), windupMs: 1300, multiplier: 2.3, fx: 'frostNova', pose: true,
        workshopCue: { kind: 'frostVortex' } });
      break;
    case 'glacialLeap': {
      const to = host.safe(target);
      host.face(to);
      host.move(to, 780, 420, 'jump');
      host.warnNow({ area: circle(to, 130), windupMs: 1200, multiplier: 2.4, fx: 'frostNova', pose: true,
        workshopCue: { kind: 'slow', factor: 0.4, durationMs: 2000 } });
      break;
    }
    case 'frostNova':
      queue(0, { kind: 'frostNova', origin, innerRadius: 0, radius: 180 });
      queue(450, { kind: 'frostNova', origin, innerRadius: 180, radius: 340 });
      break;
    case 'windCutter': {
      const angle = goblinDirection(origin, target);
      host.face(target);
      host.warnNow({ area: { kind: 'cone', ...origin, angle, radius: 290, halfAngle: 0.7 },
        windupMs: 900, multiplier: 2.6, fx: 'windCutter', pose: true, workshopCue: { kind: 'windPush', angle } });
      break;
    }
    case 'galeCharge': {
      const angle = goblinDirection(origin, target);
      host.face(target);
      host.warnNow({ area: line(origin, angle, 560, 110), windupMs: 950, multiplier: 2.5, fx: 'quiet', pose: true,
        workshopCue: { kind: 'galeDash', to: offset(origin, angle, 560) } });
      break;
    }
    case 'steamDrift': {
      const base = goblinDirection(target, origin);
      const sign = rng() < 0.5 ? -1 : 1;
      const points = Array.from({ length: 15 }, (_, index) => offset(target, base + sign * index * turn / 14, 230));
      host.move(points[0]!, 0, 1100, 'dash');
      for (let index = 0; index < 14; index++) {
        const showAt = index * 1100 / 14;
        const landAt = 1100 + (index + 1) * 110;
        const to = points[index + 1]!;
        queue(showAt, { kind: 'driftWarning', from: points[index]!, to, windupMs: landAt - showAt,
          fx: fireSprites[Math.floor(rng() * fireSprites.length)]!, first: index === 0 });
        queue(1100 + index * 110, { kind: 'driftDash', to });
      }
      break;
    }
    case 'steamBoard':
      host.pose(now);
      for (let wave = 0; wave < 4; wave++) queue(wave * 850, { kind: 'steamBoard', center: target, wave });
      break;
  }
}
