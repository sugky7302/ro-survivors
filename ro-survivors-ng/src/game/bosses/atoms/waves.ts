import { fieldOffset } from '../geometry';
import type { BossAtomHost } from '../boss-atom-queue';
import type { BossAtomHandlers } from './handlers';

const turn = 2 * Math.PI;

/** 在施放時鎖定幾何位置與亂數。後續各波只需要已登記的預警。 */
type WaveHost = Pick<BossAtomHost, 'handle' | 'now' | 'source' | 'target' | 'face' | 'rng' | 'enqueue'>;

export const waveAtoms = {
  /** 依目標方向加上各波偏角。隨機反轉只抽取一次，起手時間與預警長度各自遞增。 */
  ConeSweep(atom, context) {
    const { handle, now, target, source } = context;
    const heading = Math.atan2(target.y - source.y, target.x - source.x);
    const direction = atom.randomReverse && context.rng() >= 0.5 ? -1 : 1;
    if (atom.faceTarget) context.face(target);
    for (const [wave, offset] of atom.offsets.entries()) {
      context.enqueue({
        type: 'warn', handle, at: now + wave * atom.intervalMs, fx: atom.style, pose: true,
        area: { kind: 'cone', x: source.x, y: source.y, angle: heading + direction * offset,
          radius: atom.radius, halfAngle: atom.halfAngle },
        windupMs: atom.windupMs + wave * atom.windupStepMs, multiplier: atom.multiplier,
      });
    }
  },

  /** 各線沿法向量等距排列。共用位移的波次只抽一次亂數，並保留原有投影順序。 */
  ParallelLines(atom, context) {
    const { handle, now, target } = context;
    const half = atom.length / 2;
    const shared = atom.centered ? 0 : atom.sharedShift ? context.rng() * atom.spacing : undefined;
    for (const [wave, angle] of atom.angles.entries()) {
      const shift = shared ?? context.rng() * atom.spacing;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      for (let lane = 0; lane < atom.lanes; lane++) {
        const offset = shift + (lane - (atom.lanes - 1) / 2) * atom.spacing;
        const center = atom.sharedShift ? fieldOffset(target, angle + Math.PI / 2, offset)
          : { x: target.x - dy * offset, y: target.y + dx * offset };
        const start = atom.sharedShift ? fieldOffset(center, angle, -half)
          : { x: center.x - dx * half, y: center.y - dy * half };
        context.enqueue({
          type: 'warn', handle, at: now + wave * atom.intervalMs + lane * atom.laneGapMs,
          ...(!atom.leadImpact || atom.centerEffect || atom.style === 'jadeLine' ? { center, centerEffect: atom.centerEffect ?? null }
            : lane === 0 ? { center } : {}),
          pose: lane === 0, fx: atom.style,
          windupMs: atom.windupMs, multiplier: atom.multiplier,
          trueDamage: atom.trueDamage, leadImpact: lane === 0 ? atom.leadImpact : undefined,
          area: atom.sharedShift ? { kind: 'line', ...start, radius: atom.length, angle, width: atom.width }
            : { kind: 'line', ...start, angle, radius: atom.length, width: atom.width },
        });
      }
    }
  },

  /** 所有環共用起始角度。啟用交錯時，奇數索引的環偏移該環半個間隔。 */
  CircleRings(atom, context) {
    const { handle, now, source } = context;
    const base = context.rng() * turn;
    for (const [wave, { distance, count }] of atom.rings.entries()) {
      const shift = atom.stagger ? (wave % 2) / 2 : 0;
      for (let index = 0; index < count; index++) {
        const angle = base + (index + shift) * turn / count;
        const lead = index === 0;
        context.enqueue({
          type: 'warn', at: now + wave * atom.intervalMs, handle, pose: lead,
          area: { kind: 'circle', x: source.x + Math.cos(angle) * distance,
            y: source.y + Math.sin(angle) * distance, radius: atom.radius },
          windupMs: atom.windupMs, multiplier: atom.multiplier,
          fx: lead ? atom.leadStyle ?? atom.style : atom.style,
          ...(lead && { impactSound: atom.leadSound ?? null }),
        });
      }
    }
  },
} satisfies Partial<BossAtomHandlers<WaveHost>>;
