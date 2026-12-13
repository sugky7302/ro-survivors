import type { BossAtomHost } from '../boss-atom-queue';
import type { BossAtomHandlers } from './handlers';

/** 位移在工作到期時生效，起手只讀取目標並登記排程。 */
type MovementHost = Pick<BossAtomHost, 'handle' | 'now' | 'target' | 'lockedTarget' | 'rememberRandom' | 'enqueue'>;

export const movementAtoms = {
  /** 將跳躍樣式換成落地效果，依序登記各次起跳。 */
  Jump(atom, context) {
    const { handle, now, target } = context;
    const fx = atom.style === 'blaze' ? 'moonHit' : atom.style === 'water' ? 'waterJump' : atom.style;
    for (let step = 0; step < (atom.count ?? 1); step++) {
      context.enqueue({ type: 'jumpWindup', handle, at: now + step * (atom.gapMs ?? 0), fallback: target,
        radius: atom.radius, windupMs: atom.windupMs, multiplier: atom.multiplier, fx });
    }
  },

  /** 第一段採用目前目標，後續各段沿用鎖定位置。 */
  DustCharge(atom, context) {
    const { handle, now, target } = context;
    for (let index = 0; index < (atom.count ?? 1); index++) {
      context.enqueue({ type: 'dustCharge', handle, at: now + index * (atom.gapMs ?? 0),
        fallback: index === 0 ? target : context.lockedTarget, length: atom.length, width: atom.width, windupMs: atom.windupMs,
        multiplier: atom.multiplier, ...(atom.streak && { streak: atom.streak }) });
    }
  },

  /** 依序登記地面衝鋒。只有火焰軌跡需要保留後續亂數。 */
  GroundCharge(atom, context) {
    const { handle, now, target } = context;
    const count = atom.count ?? 1;
    if (atom.trail.material === 'fire') context.rememberRandom();
    for (let index = 0; index < count; index++) {
      context.enqueue({ type: 'chargeWindup', at: now + index * (atom.gapMs ?? 0), handle,
        fallback: target, length: atom.length, width: atom.width, windupMs: atom.windupMs,
        multiplier: atom.multiplier, trail: atom.trail, last: index === count - 1 });
    }
  },

  /** 先排入潛地，再逐次排入鑽出預警。最後一次不再下潛。 */
  Excavate(atom, context) {
    const { handle, now, target } = context;
    const sinkMs = 450;
    const resinkMs = 250;
    const interval = atom.windupMs + resinkMs;
    context.enqueue({ type: 'burrow', handle, at: now, durationMs: sinkMs + atom.count * interval, sinkMs });
    for (let index = 0; index < atom.count; index++) {
      context.enqueue({ type: 'excavate', handle, at: now + sinkMs + index * interval,
        fallback: target, radius: atom.radius, windupMs: atom.windupMs, multiplier: atom.multiplier,
        surfaceMs: index + 1 < atom.count ? resinkMs : 0, ...(atom.gold && { gold: atom.gold }) });
    }
  },
} satisfies Partial<BossAtomHandlers<MovementHost>>;
