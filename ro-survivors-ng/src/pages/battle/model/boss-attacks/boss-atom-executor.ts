import type { BossAtom, BossProgramNode } from '@entities/monster';
import { runActionNode } from '@shared/lib/combat-action';

import type { BattleBossArea } from '../battle-state';
import type { AreaImpact } from './cast';
import type { BossAtomFx, BossAtomHost } from './boss-atom-queue';
import { startPhaseTwoAtom } from './phase-two-atoms';

const bash = { areaFx: 'slash', sound: 'ef_bash', volume: 0.4, limit: 3 } as const;
const fire = { sound: 'ef_firehit', volume: 0.45, limit: 4 } as const;

const impacts = {
  tail: { areaFx: 'wave_cone', sound: 'water_spray', volume: 0.4, limit: 3 },
  thunder: { fx: 'str_lightning', sound: 'ef_thunderstorm', volume: 0.3, limit: 4 },
  surf: { areaFx: 'wave_cone', sound: 'waves', volume: 0.45, limit: 2, shake: { durationMs: 200, magnitude: 3 } },
  surfSecondary: { areaFx: 'wave_cone' },
  sword: { ...bash, volume: 0.5, limit: 2, shake: { durationMs: 250, magnitude: 5 } },
  ghostLine: { ...bash, shake: { durationMs: 150, magnitude: 3 } },
  quietSlash: { areaFx: 'slash' },
  shadowCone: bash,
  safe: { tint: 'safe' },
  blazeCone: { ...fire, areaFx: 'blaze_cone', shake: { durationMs: 200, magnitude: 3 } },
  moonHit: { ...fire, areaFx: 'blaze' },
  emberFirst: { ...fire, areaFx: 'blaze' },
  emberNext: { areaFx: 'blaze' },
  plainSlash: { areaFx: 'slash' },
  ringWave: { areaFx: 'wave', sound: 'waves', volume: 0.45, limit: 2, shake: { durationMs: 250, magnitude: 4 } },
} as const satisfies Record<BossAtomFx, AreaImpact>;

/** 取得預警與命中共用的效果。狐火與月步的震動依實際半徑計算。 */
export function bossAtomImpact(key: BossAtomFx, radius?: number): AreaImpact {
  if (radius !== undefined && (key === 'moonHit' || key === 'emberFirst')) {
    return { ...impacts[key], shake: { durationMs: 250, magnitude: Math.min(6, 2 + radius / 50) } };
  }
  return impacts[key];
}

/** 直接執行原子。排程在接收時定序，落雷則等到投放時才讀取目標座標。 */
export function startBossAtom(atom: BossAtom, context: BossAtomHost): boolean {
  const { handle, now, source, target } = context;
  switch (atom.type) {
    case 'Pose':
      context.pose(now);
      return true;
    case 'Summon':
      context.summon(context.rng);
      return true;
    case 'FallingCircles':
      context.pose(now);
      for (let wave = 0; wave < atom.count; wave++) {
        const angle = context.rng() * Math.PI * 2;
        const offset = wave === 0 ? 0 : context.rng() * atom.spread;
        context.enqueue({ type: 'aim', handle, at: now + wave * atom.intervalMs, fallback: target,
          dx: Math.cos(angle) * offset, dy: Math.sin(angle) * offset, radius: atom.radius,
          windupMs: atom.windupMs, multiplier: atom.multiplier });
      }
      return true;
    case 'Cone': {
      const angle = Math.atan2(target.y - source.y, target.x - source.x);
      context.face(target);
      context.enqueue({ type: 'warn', at: now, handle, windupMs: atom.windupMs, multiplier: atom.multiplier,
        area: { kind: 'cone', x: source.x, y: source.y, angle, halfAngle: atom.halfAngle, radius: atom.radius },
        fx: atom.style === 'slash' ? 'plainSlash' : 'tail', pose: true });
      return true;
    }
    case 'RingWaves':
      for (let index = 0; index < atom.radii.length; index++) {
        const area = { kind: 'ring', x: source.x, y: source.y, innerRadius: atom.radii[index - 1] ?? 0,
          radius: atom.radii[index]! } satisfies BattleBossArea;
        context.enqueue({ type: 'warn', at: now + index * atom.intervalMs, handle, area,
          windupMs: atom.windupMs, multiplier: atom.multiplier, fx: 'ringWave', pose: true });
      }
      return true;
    case 'ConeWaves': {
      const aim = Math.atan2(target.y - source.y, target.x - source.x);
      const spacing = 2 * Math.PI / atom.count;
      context.face(target);
      for (let wave = 0; wave < atom.waves; wave++) {
        const direction = aim + (wave % 2) * spacing / 2;
        for (let index = 0; index < atom.count; index++) {
          const area = { kind: 'cone', x: source.x, y: source.y, angle: direction + index * spacing,
            halfAngle: spacing / 4, radius: atom.radius } satisfies BattleBossArea;
          context.enqueue({ type: 'warn', at: now + wave * atom.windupMs, handle, area, windupMs: atom.windupMs,
            multiplier: atom.multiplier, fx: index === 0 ? 'surf' : 'surfSecondary', pose: index === 0 });
        }
      }
      return true;
    }
    default: return startPhaseTwoAtom(atom, context);
  }
}

/** 透過技能原子的共用執行器登記一個首領技能程式。 */
export function startBossProgram(root: BossProgramNode, context: BossAtomHost): boolean {
  return runActionNode(root, context, 1, startBossAtom);
}
