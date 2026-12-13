import type { BossAtomHost } from '../boss-atom-queue';
import { fieldAngle, fieldCircle, fieldOffset } from '../geometry';
import type { BossAtomHandlers } from './handlers';

const turn = 2 * Math.PI;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

/** 多段招式在施放時鎖定數量。後續工作不重新讀取受傷階段。 */
type VolleyHost = Pick<BossAtomHost, 'source' | 'target' | 'handle' | 'now' | 'rng' | 'enqueue' |
  'woundStages' | 'lockFor' | 'spawnEgg' | 'rememberRandom'>;

export const volleyAtoms = {
  /** 從扇面兩端交替向內出招。固定角度，但每擊都從當時的位置起手。 */
  AlternatingCones(atom, host) {
    const { source, target, now, handle } = host;
    const count = atom.count + host.woundStages() * atom.perWound;
    const facing = fieldAngle(source, target);
    const spread = atom.halfAngle * atom.spreadScale * Math.max(1, (count - 1) / atom.spreadSteps);
    const sign = host.rng() < 0.5 ? -1 : 1;
    host.lockFor(atom.windupMs + (count - 1) * atom.intervalMs + atom.recoveryMs);
    for (let i = 0; i < count; i++) {
      const step = i % 2 === 0 ? i / 2 : count - (i + 1) / 2;
      const angle = facing + sign * (step / (count - 1) - 0.5) * 2 * spread;
      host.enqueue({ type: 'fixedCone', handle, at: now + i * atom.intervalMs, angle,
        halfAngle: atom.halfAngle, radius: atom.radius, windupMs: atom.windupMs, multiplier: atom.multiplier,
        splash: atom.splash, impactSound: i === 0 ? atom.leadSound : undefined, onHit: atom.onHit });
    }
  },

  /** 橫列以目標為中心，扇形以施放者為中心。各落點同時預警，可依序結算。 */
  CircleVolley(atom, host) {
    const { source, target, now, handle } = host;
    const { layout } = atom;
    const count = atom.count + host.woundStages() * atom.perWound;
    const facing = fieldAngle(source, target);
    const reach = layout.kind === 'fan'
      ? Math.min(layout.maxReach, Math.hypot(target.x - source.x, target.y - source.y) + layout.extraReach) : 0;
    for (let i = 0; i < count; i++) {
      const offset = i - (count - 1) / 2;
      const point = layout.kind === 'row'
        ? fieldOffset(target, facing + Math.PI / 2, offset * layout.spacing)
        : fieldOffset(source, facing + offset * layout.angleStep, reach);
      host.enqueue({ type: 'warn', handle, at: now, area: fieldCircle(point, atom.radius),
        windupMs: atom.windupMs + i * atom.windupStepMs, multiplier: atom.multiplier,
        fx: 'quiet', pose: false, overlay: atom.overlay, zone: atom.zone });
    }
  },

  /** 只為生成成功的物件登記預警。孵化時才抽取每組召喚物的初始方向。 */
  Incubate(atom, host) {
    const { source, now, handle } = host;
    const direction = host.rng() * turn;
    const count = atom.count + host.woundStages() * atom.perWound;
    let pending = false;
    for (let i = 0; i < count; i++) {
      const point = fieldOffset(source, direction + i * turn / count, atom.distance);
      const egg = host.spawnEgg(point, atom.eggId, atom.hpRatio);
      if (!egg) continue;
      pending = true;
      host.enqueue({ type: 'warn', handle, at: now, area: fieldCircle({ x: egg.x, y: egg.y }, atom.radius),
        windupMs: atom.windupMs, multiplier: atom.multiplier, fx: 'eggPoison', pose: false,
        hatch: { ...atom.hatch, egg: egg.id } });
    }
    if (pending) host.rememberRandom();
  },

  /** 以黃金角和等面積半徑安排落點。每一波到期時才抽取落物的偏移與高度。 */
  SpiralRain(atom, host) {
    const rotation = host.rng() * Math.PI * 2;
    host.rememberRandom();
    for (let i = 0; i < atom.count; i++) {
      host.enqueue({ type: 'fallingShot', handle: host.handle, at: host.now + i * atom.intervalMs,
        point: fieldOffset(host.target, rotation + i * goldenAngle, atom.spread * Math.sqrt(i / (atom.count - 1))),
        projectile: atom.projectile, radius: atom.radius, windupMs: atom.windupMs, multiplier: atom.multiplier,
        trueDamage: atom.trueDamage, fx: i === 0 ? atom.leadStyle : atom.style, last: i === atom.count - 1 });
    }
  },
} satisfies Partial<BossAtomHandlers<VolleyHost>>;
