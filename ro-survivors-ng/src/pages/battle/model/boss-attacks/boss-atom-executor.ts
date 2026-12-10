import type { BossAtom, BossProgramNode } from '@entities/monster';
import { runActionNode } from '@shared/lib/combat-action';

import type { BattleBossArea } from '../battle-state';
import type { AreaImpact } from './cast';
import type { BossAtomFx, BossAtomHost } from './boss-atom-queue';
import { deepTideImpacts } from './deep-tide-attacks';
import { startDeepTideAtom } from './deep-tide-atoms';
import { startPhaseTwoAtom } from './phase-two-atoms';

const bash = { areaFx: 'slash', sound: 'ef_bash', volume: 0.4, limit: 3 } as const;
const fire = { sound: 'ef_firehit', volume: 0.45, limit: 4 } as const;
const coneImpact = { water: 'tail', slash: 'plainSlash', sound: 'sound' } as const;

const impacts = {
  ...deepTideImpacts,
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
  holy: { fx: 'str_holyhit', sound: 'magnus', volume: 0.3, limit: 3 },
  jelly: { fx: 'fx_smoke', sound: 'water_spray', volume: 0.3, limit: 3 },
  sound: { areaFx: 'sound', sound: 'mc_loud', volume: 0.4, limit: 2 },
  dust: { fx: 'str_dust', sound: 'hammerfall', volume: 0.4, limit: 3 },
  silentDust: { fx: 'str_dust' },
  darkSmoke: { areaFx: 'dark', sound: 'ef_soulstrike', volume: 0.35, limit: 3 },
  dustCharge: {},
  ringWave: { areaFx: 'wave', sound: 'waves', volume: 0.45, limit: 2, shake: { durationMs: 250, magnitude: 4 } },
} as const satisfies Record<BossAtomFx, AreaImpact>;

/** 取得預警與命中共用的效果。狐火、月步與塵土依實際半徑計算震動。 */
export function bossAtomImpact(key: BossAtomFx, radius?: number): AreaImpact {
  if (radius !== undefined && (key === 'moonHit' || key === 'emberFirst')) {
    return { ...impacts[key], shake: { durationMs: 250, magnitude: Math.min(6, 2 + radius / 50) } };
  }
  if (radius !== undefined && key === 'dust') {
    return { ...impacts.dust, shake: { durationMs: 200, magnitude: Math.min(7, 2 + radius / 40) } };
  }
  return impacts[key];
}

/** 直接執行原子。排程在接收時定序，落雷則等到投放時才讀取目標座標。 */
export function startBossAtom(atom: BossAtom, context: BossAtomHost): boolean {
  const { handle, now, source, target } = context;
  switch (atom.type) {
    case 'DeepTide':
      startDeepTideAtom(atom, context);
      return true;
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
          windupMs: atom.windupMs, multiplier: atom.multiplier, fx: atom.style });
      }
      return true;
    case 'Cone': {
      const angle = Math.atan2(target.y - source.y, target.x - source.x);
      const fx = coneImpact[atom.style ?? 'water'];
      context.face(target);
      context.enqueue({ type: 'warn', at: now, handle, windupMs: atom.windupMs, multiplier: atom.multiplier,
        area: { kind: 'cone', x: source.x, y: source.y, angle, halfAngle: atom.halfAngle, radius: atom.radius },
        fx, pose: true });
      for (let index = 1; index < (atom.count ?? 1); index++) {
        context.enqueue({ type: 'coneWindup', at: now + index * (atom.gapMs ?? 0), handle,
          fallback: target, radius: atom.radius, halfAngle: atom.halfAngle, windupMs: atom.windupMs,
          multiplier: atom.multiplier, fx });
      }
      return true;
    }
    case 'Circle':
      context.enqueue({ type: 'warn', at: now, handle, windupMs: atom.windupMs, multiplier: atom.multiplier,
        area: { kind: 'circle', x: source.x, y: source.y, radius: atom.radius }, fx: atom.style, pose: true });
      return true;
    case 'Jump':
      for (let step = 0; step < (atom.count ?? 1); step++) {
        context.enqueue({ type: 'jumpWindup', handle, at: now + step * (atom.gapMs ?? 0), fallback: target,
          radius: atom.radius, windupMs: atom.windupMs, multiplier: atom.multiplier, fx: atom.style });
      }
      return true;
    case 'DustCharge':
      context.enqueue({ type: 'dustCharge', handle, at: now, fallback: target,
        length: atom.length, width: atom.width, windupMs: atom.windupMs, multiplier: atom.multiplier });
      return true;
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
