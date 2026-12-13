import type { BossAtomHost } from '../boss-atom-queue';
import { fieldAngle, fieldCircle, fieldOffset } from '../geometry';
import type { BossAtomHandlers } from './handlers';

/** 各圖形在施放時鎖定位置，不需要場地或首領專用的宿主能力。 */
type LayoutHost = Pick<BossAtomHost, 'now' | 'handle' | 'source' | 'target' | 'face' | 'pose' | 'rng' | 'enqueue'>;

export const layoutAtoms = {
  /** 以目標為棋盤中心。逐波切換格色。首格提示與左上角提示可分開設定。 */
  Checkerboard(atom, host) {
    const { handle, now, target } = host;
    const { size, columns, rows, spacing = size, rowMajor } = atom;
    for (let wave = 0; wave < atom.waves; wave++) {
      const at = now + wave * atom.intervalMs;
      let first = true;
      for (let outer = 0; outer < (rowMajor ? rows : columns); outer++) {
        for (let inner = 0; inner < (rowMajor ? columns : rows); inner++) {
          const row = rowMajor ? outer : inner;
          const column = rowMajor ? inner : outer;
          if ((column + row) % 2 !== wave % 2) continue;
          const x = target.x + (column - (columns - 1) / 2) * spacing;
          const y = target.y + (row - (rows - 1) / 2) * spacing;
          const start = { kind: 'line' as const, x: x - size / 2, y };
          const area = rowMajor ? { ...start, angle: 0, radius: size, width: size }
            : { ...start, radius: size, width: size, angle: 0 };
          if (atom.goldDropMs !== undefined) {
            host.enqueue({ type: 'goldDrop', at: at + atom.goldDropMs, handle, area });
          }
          host.enqueue({ type: 'warn', at, handle, area, pose: false, fx: atom.style,
            windupMs: atom.windupMs, multiplier: atom.multiplier, trueDamage: atom.trueDamage,
            ...(atom.centerEffect && { center: { x, y }, centerEffect: atom.centerEffect }),
            ...(first && { impactSound: column + row === 0 ? atom.cornerSound ?? atom.leadSound : atom.leadSound,
              impactShake: atom.leadShake }) });
          first = false;
        }
      }
    }
  },

  /** 第一個圓鎖定目標。其後每次從前一個圓心抽取方向，先登記圓再登記連線。 */
  LinkedCircles(atom, host) {
    const { handle, now, target } = host;
    host.face(target);
    host.pose(now);
    let previous = target;
    for (let index = 0; index < atom.count; index++) {
      const aim = index === 0 ? target : fieldOffset(previous, host.rng() * 2 * Math.PI, atom.distance);
      const warning = { type: 'warn' as const, at: now + index * atom.intervalMs, handle, fx: atom.style, pose: false,
        windupMs: atom.windupMs, multiplier: atom.multiplier, trueDamage: atom.trueDamage };
      host.enqueue({ ...warning, area: fieldCircle(aim, atom.radius),
        pointEffect: atom.effect && { fx: atom.effect, points: [aim], radius: atom.radius } });
      if (index > 0) {
        const midpoint = { x: (previous.x + aim.x) / 2, y: (previous.y + aim.y) / 2 };
        host.enqueue({ ...warning,
          area: { kind: 'line', ...previous, radius: atom.distance, angle: fieldAngle(previous, aim), width: atom.width },
          pointEffect: atom.effect && { fx: atom.effect, points: [midpoint], radius: atom.width } });
      }
      previous = aim;
    }
  },

  /** 在扇形內抽取一次缺口位置，兩側各保留最小角度。每側特效沿弧線等距排列。 */
  SplitCone(atom, host) {
    const { source, target, handle, now } = host;
    const { arc, gap, margin, radius, effect } = atom;
    const direction = fieldAngle(source, target);
    const opening = direction + (host.rng() - 0.5) * (arc - gap - 2 * margin);
    host.face(target);
    host.pose(now);
    for (const [from, to] of [
      [direction - arc / 2, opening - gap / 2], [opening + gap / 2, direction + arc / 2],
    ] as const) {
      const halfAngle = (to - from) / 2;
      const pointEffect = effect && {
        fx: effect.fx, radius: radius * effect.scale,
        // 先將方向分量乘半徑，再乘距離比例，避免重播座標因浮點運算順序改變。
        points: Array.from({ length: effect.count }, (_, index) => {
          const angle = from + (index + 0.5) * (to - from) / effect.count;
          return { x: source.x + Math.cos(angle) * radius * effect.reach,
            y: source.y + Math.sin(angle) * radius * effect.reach };
        }),
      };
      host.enqueue({ type: 'warn', at: now, handle, pose: false, fx: atom.style,
        // 揮砍預警先寫半徑，保持重播事件的欄位順序。
        area: atom.sweepCue
          ? { kind: 'cone', x: source.x, y: source.y, angle: from + halfAngle, radius, halfAngle }
          : { kind: 'cone', x: source.x, y: source.y, angle: from + halfAngle, halfAngle, radius },
        ...(atom.sweepCue && { koboldCue: { kind: 'chiefSweep' as const, min: from, max: to } }),
        windupMs: atom.windupMs, multiplier: atom.multiplier, trueDamage: atom.trueDamage, pointEffect });
    }
  },
} satisfies Partial<BossAtomHandlers<LayoutHost>>;
