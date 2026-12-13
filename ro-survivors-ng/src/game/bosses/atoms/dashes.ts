import type { BossAtomHost } from '../boss-atom-queue';
import { fieldAngle, fieldCircle, fieldOffset } from '../geometry';
import type { BossAtomHandlers } from './handlers';

/** 移動招式只在施放時決定路徑。後續工作共用同一個施放識別碼。 */
type DashHost = Pick<BossAtomHost, 'handle' | 'lockedTarget' | 'now' | 'source' | 'target' | 'face' | 'safe' | 'move' |
  'warnNow' | 'rng' | 'enqueue'>;

export const dashAtoms = {
  /** 以目標位置建立可移動的預警。追蹤失去目標時退回施放時鎖定的位置。 */
  TrackingDive(atom, host) {
    host.enqueue({ type: 'warn', at: host.now, handle: host.handle, area: fieldCircle(host.target, atom.radius),
      windupMs: atom.windupMs, multiplier: atom.multiplier, fx: 'flyShadow', pose: false,
      dive: { flight: atom.flight, fallback: host.lockedTarget }, impactShake: atom.shake });
  },

  /** 先找可通行的落點。延遲起跳與落地預警必須使用同一座標。 */
  Leap(atom, host) {
    const to = host.safe(host.target);
    host.face(to);
    host.move(to, atom.delayMs, atom.durationMs, 'jump');
    host.warnNow({ area: fieldCircle(to, atom.radius), windupMs: atom.windupMs, multiplier: atom.multiplier,
      fx: atom.style, pose: true, onHit: atom.onHit });
  },

  /** 預警結算時開始直線衝刺。沿途演出依實際移動位置取樣。 */
  LineDash(atom, host) {
    const { source, target } = host;
    const angle = fieldAngle(source, target);
    host.face(target);
    host.warnNow({ area: { kind: 'line', x: source.x, y: source.y, angle, radius: atom.length, width: atom.width },
      windupMs: atom.windupMs, multiplier: atom.multiplier, fx: 'quiet', pose: true, onHit: atom.onHit,
      dash: { to: fieldOffset(source, angle, atom.length), durationMs: atom.durationMs, trail: atom.trail } });
  },

  /** 先衝到環形路徑的起點。每段預警都在進場期間展開，並於該段抵達時結算。 */
  OrbitDash(atom, host) {
    const { now, handle, target, source } = host;
    const { count, approachMs, stepMs, effects } = atom;
    const base = fieldAngle(target, source);
    const sign = host.rng() < 0.5 ? -1 : 1;
    let from = fieldOffset(target, base, atom.radius);
    host.move(from, 0, approachMs, 'dash');
    for (let index = 0; index < count; index++) {
      const to = fieldOffset(target, base + sign * (index + 1) * (Math.PI * 2) / count, atom.radius);
      const showAt = index * approachMs / count;
      const landAt = approachMs + (index + 1) * stepMs;
      const fx = effects[Math.floor(host.rng() * effects.length)]!;
      host.enqueue({ type: 'warn', at: now + showAt, handle, pose: false, fx: 'quiet',
        area: { kind: 'line', x: from.x, y: from.y, angle: fieldAngle(from, to),
          radius: Math.hypot(to.x - from.x, to.y - from.y), width: atom.width },
        windupMs: landAt - showAt, multiplier: atom.multiplier, endpoint: to, zone: atom.zone,
        endpointEffect: { fx, radius: atom.effectRadius, sound: index === 0 ? atom.leadSound : undefined } });
      host.enqueue({ type: 'dashStep', at: now + (approachMs + index * stepMs), handle, to, durationMs: stepMs });
      from = to;
    }
  },
} satisfies Partial<BossAtomHandlers<DashHost>>;
