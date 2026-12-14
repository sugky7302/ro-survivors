import type { BossAtomHost } from '../boss-atom-queue';
import type { BossAtomHandlers } from './handlers';

/** 排列預警時只讀取施放當下的位置。後續波次不重新瞄準。 */
type PatternHost = Pick<BossAtomHost, 'handle' | 'now' | 'source' | 'target' | 'face' | 'pose' | 'rng' | 'enqueue'>;

export const patternAtoms = {
  /** 以目標方向為中線，逐列由近到遠登記。相同時間的預警依列序結算。 */
  RadialRows(atom, context) {
    const { source, target, now, handle } = context;
    const heading = Math.atan2(target.y - source.y, target.x - source.x);
    context.face(target);
    context.pose(now);
    for (let column = 0; column < atom.columns; column++) {
      const angle = heading + (column - (atom.columns - 1) / 2) * atom.angleStep;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      for (let row = 0; row < atom.rows; row++) {
        const distance = (row + 1) * atom.spacing;
        context.enqueue({
          type: 'warn', at: now + row * atom.intervalMs, handle, pose: false,
          area: { kind: 'circle', radius: atom.radius, x: source.x + dx * distance, y: source.y + dy * distance },
          windupMs: atom.windupMs, multiplier: atom.multiplier, requireWalkable: atom.requireWalkable,
          fx: column === 0 ? atom.leadStyle ?? atom.style : atom.style,
          ...(atom.oncePerHandle && { oncePerHandle: true }),
        });
      }
    }
  },

  /** 只抽取一次起始角度。以鎖定點為線段中點，在半圈內等分各波方向。 */
  RotatingLines(atom, context) {
    const { target, now, handle } = context;
    const start = atom.aimed ? Math.atan2(target.y - context.source.y, target.x - context.source.x) : context.rng() * Math.PI;
    const half = atom.length / 2;
    context.face(target);
    for (let wave = 0; wave < atom.count; wave++) {
      const angle = start + wave * Math.PI / atom.count;
      context.enqueue({
        type: 'warn', at: now + wave * atom.gapMs, handle, pose: true,
        area: { kind: 'line', angle, radius: atom.length, width: atom.width,
          x: target.x - Math.cos(angle) * half, y: target.y - Math.sin(angle) * half },
        windupMs: atom.windupMs, multiplier: atom.multiplier, fx: atom.style,
        ...(atom.trueDamage && { trueDamage: atom.trueDamage }),
        lineEffect: atom.lineEffect,
      });
    }
  },

  /** 在施放位置建立牽引區域。傷害預警由動作樹另行登記。 */
  Vortex(atom, { source, handle, now, enqueue }) {
    enqueue({ type: 'vortex', at: now, handle, center: { x: source.x, y: source.y },
      radius: atom.radius, innerRadius: atom.innerRadius, speed: atom.speed,
      durationMs: atom.durationMs, style: atom.style });
  },
} satisfies Partial<BossAtomHandlers<PatternHost>>;
