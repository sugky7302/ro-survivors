import type { BossAtom } from '@entities/monster';

import type { BattleBossArea } from '../battle-state';
import type { BossAtomHost, BossAtomTask } from './boss-atom-queue';
import type { Point } from './cast';
import type { KoboldCue, KoboldJob } from './kobold-encounter-queue';

const turn = Math.PI * 2;

/** 從起點取得指向目標的角度。 */
export function koboldAngle(from: Point, to: Point): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** 計算犬妖地面招式沿方向的落點。 */
export function koboldOffset(origin: Point, heading: number, distance: number): Point {
  return { x: origin.x + Math.cos(heading) * distance, y: origin.y + Math.sin(heading) * distance };
}

/** 建立犬妖的圓形警示及命中區。 */
export function koboldCircle(center: Point, radius: number): Extract<BattleBossArea, { kind: 'circle' }> {
  return { kind: 'circle', ...center, radius };
}

/** 建立從起點沿方向延伸的犬妖警示。 */
export function koboldLine(origin: Point, angle: number, radius: number, width: number): Extract<BattleBossArea, { kind: 'line' }> {
  return { kind: 'line', ...origin, angle, radius, width };
}

/** 建立指定中心、方向和半角的犬妖警示。 */
export function koboldCone(origin: Point, angle: number, radius: number, halfAngle: number): Extract<BattleBossArea, { kind: 'cone' }> {
  return { kind: 'cone', ...origin, angle, radius, halfAngle };
}

/** 啟動吉芬的既有小隊規則，並登記可保存的階段與待結算招式。 */
export function startKoboldEncounterAtom(
  atom: Extract<BossAtom, { type: 'KoboldEncounter' }>, context: BossAtomHost,
): void {
  const { now, handle, target, rng } = context;
  const origin = { x: context.source.x, y: context.source.y };
  const heading = koboldAngle(origin, target);
  /** 預警與傷害使用同一個形狀。真實傷害的機制由吉芬控制器結算。 */
  const warn = (
    area: BattleBossArea, delayMs: number, windupMs: number, multiplier: number,
    fx: Extract<BossAtomTask, { type: 'warn' }>['fx'], pose: boolean, koboldCue?: KoboldCue, trueDamage?: number,
  ) => context.enqueue({ type: 'warn', handle, at: now + delayMs, area, windupMs, multiplier, fx, pose, koboldCue, trueDamage });
  /** 將依賴即時目標或累計進度的工作留到到期時間。 */
  const schedule = (delayMs: number, job: KoboldJob) => context.enqueue({ type: 'kobold', handle, at: now + delayMs, job });
  switch (atom.script) {
    case 'axeTrail':
      context.face(target);
      context.pose(now);
      schedule(0, { kind: 'axeTrack', fallback: target, from: origin, heading, index: 0 });
      break;
    case 'formation':
      context.formKobolds(heading);
      break;
    case 'hammerWaves': {
      let safeAngle = rng() * turn;
      context.pose(now);
      for (let i = 0; i < 3; i++) {
        const radius = 70 + 105 * (i + 1);
        const direction = safeAngle;
        safeAngle += (rng() < 0.5 ? -1 : 1) * (1.6 + rng() * 1.4);
        warn(koboldCone(origin, direction, radius, 0.55), i * 600, 900, 0, 'safe', false);
        warn({ kind: 'ring', ...origin, radius, innerRadius: radius - 70 }, i * 600, 900, 2, 'quiet', false,
          { kind: 'seismic', heading: direction, fallback: target, first: i === 0 });
      }
      break;
    }
    case 'maceGuard':
      context.pose(now);
      context.koboldCounter(3000);
      break;
    case 'leaderSlash':
      for (let i = 0; i < 3; i++) schedule(i * 550, { kind: 'leaderSlash', fallback: target });
      break;
    case 'leaderSpin': {
      const warningId = context.koboldWarn({ area: koboldCircle(origin, 120), windupMs: 700, multiplier: 0, fx: 'quiet', pose: false });
      schedule(700, { kind: 'spinStart', fallback: target });
      schedule(20, { kind: 'moveWarning', warningId, endsAt: now + 700 });
      break;
    }
    case 'tripleCut':
      context.face(target);
      for (const [index, shift] of [-0.38, 0, 0.38].entries()) {
        warn(koboldLine(origin, heading + shift, 520, 60), 0, 850, 2.2, 'quiet', false,
          { kind: 'tripleCut', first: index === 0 });
      }
      break;
    case 'leaderSword':
      context.face(target);
      context.rememberRandom();
      warn(koboldLine(origin, heading, 520, 56), 0, 900, 0, 'quiet', true, { kind: 'throwSword', fallback: target });
      schedule(1380, { kind: 'chargeWindup', to: koboldOffset(origin, heading, 520) });
      schedule(2310, { kind: 'fanStart', fallback: target });
      break;
    case 'rally':
    case 'duel':
    case 'banner':
      context.koboldLeader(atom.script);
      break;
    case 't3Combo': {
      const base = rng() * turn;
      const length = 2 * Math.sqrt(3) * 170;
      const gap = Math.floor(rng() * 3);
      context.poseKobolds();
      for (let side = 0; side < 3; side++) {
        const facing = base + side * turn / 3;
        const direction = facing + Math.PI / 2;
        const edge = koboldOffset(target, facing, 170);
        const sections = side === gap ? [[-length / 2, -75], [75, length / 2]] : [[-length / 2, length / 2]];
        for (const [index, [start, end]] of sections.entries()) {
          warn(koboldLine(koboldOffset(edge, direction, start!), direction, end! - start!, 64),
            0, 1500, 0, 'koboldT3Line', false, { kind: 'comboLine', first: side === 0 && index === 0 }, 0.3);
        }
      }
      warn(koboldCircle(target, 170), 0, 2400, 0, 'koboldT3', false, { kind: 'comboCenter' }, 0.3);
      break;
    }
    case 't3LeaderSlash': {
      const gap = 26 * Math.PI / 180;
      const safe = heading + (rng() - 0.5) * (Math.PI - gap - 0.5);
      context.face(target);
      context.pose(now);
      for (const [min, max] of [[heading - Math.PI / 2, safe - gap / 2], [safe + gap / 2, heading + Math.PI / 2]]) {
        const half = (max! - min!) / 2;
        warn(koboldCone(origin, min! + half, 720, half), 0, 1500, 0, 'koboldT3', false,
          { kind: 'chiefSweep', min: min!, max: max! }, 0.3);
      }
      break;
    }
  }
}
