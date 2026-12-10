import type { BossAtom } from '@entities/monster';

import type { BattleBossArea } from '../battle-state';
import type { BossAtomHost, BossAtomTask } from './boss-atom-queue';
import type { Impact, Point } from './cast';
import type { FieldJob } from './field-encounter-queue';

const turn = 2 * Math.PI;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
/** 可由招式原子建立的預警。控制器補上施放時鐘與來源。 */
type Warning = Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'handle' | 'at' | 'skillKey'>;

/** 沿指定角度偏移地面座標。 */
export function fieldOffset(point: Point, angle: number, distance: number): Point {
  return { x: point.x + Math.cos(angle) * distance, y: point.y + Math.sin(angle) * distance };
}

/** 由來源指向目標的角度。 */
export function fieldAngle(from: Point, to: Point): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** 建立圓形地面區域。 */
export function fieldCircle(point: Point, radius: number): Extract<BattleBossArea, { kind: 'circle' }> {
  return { kind: 'circle', ...point, radius };
}

/** 首領在第一個施放步驟鎖定的資料，以及後續可存檔的工作。 */
export function startFieldAtom(atom: Extract<BossAtom, { type: 'FieldEncounter' }>, host: BossAtomHost): void {
  const { now, handle, source, target, lockedTarget, rng } = host;
  const facing = fieldAngle(source, target);
  /** 保持同時刻工作按原登記順序執行。 */
  const warn = (delayMs: number, warning: Warning) => host.enqueue({ ...warning, type: 'warn', handle, at: now + delayMs });
  /** 登記延遲後才重新讀取的座標或視覺效果。 */
  const work = (delayMs: number, job: FieldJob) => host.enqueue({ type: 'field', handle, at: now + delayMs, job });
  switch (atom.script) {
    case 'dive':
      host.pose(now);
      warn(0, { area: fieldCircle(target, 110), windupMs: 2600, multiplier: 2.6, fx: 'flyShadow',
        pose: false, fieldCue: { kind: 'dive', fallback: lockedTarget } });
      return;
    case 'gust':
      host.face(target);
      warn(0, { area: { kind: 'cone', x: source.x, y: source.y, angle: facing, radius: 320, halfAngle: 0.62 },
        windupMs: 750, multiplier: 0.6, fx: 'flyGust', pose: true, fieldCue: { kind: 'gust', fallback: lockedTarget } });
      return;
    case 'bite': {
      const count = 2 + host.woundStages();
      const spread = 0.55 * 0.8 * Math.max(1, (count - 1) / 1.5);
      const sign = rng() < 0.5 ? -1 : 1;
      host.face(target);
      host.lockFor(750 + (count - 1) * 400 + 300);
      for (let index = 0; index < count; index++) {
        const step = index % 2 === 0 ? index / 2 : count - (index + 1) / 2;
        const angle = facing + sign * (step / (count - 1) - 0.5) * 2 * spread;
        work(index * 400, { kind: 'bite', angle, first: index === 0 });
      }
      return;
    }
    case 'spit': {
      const count = 3 + host.woundStages();
      host.face(target);
      host.pose(now);
      host.effect({ x: source.x, y: source.y }, 75, { sound: 'ef_poisonattack', volume: 0.4, limit: 3 });
      for (let index = 0; index < count; index++) {
        const point = fieldOffset(target, facing + Math.PI / 2, (index - (count - 1) / 2) * 95);
        warn(0, { area: fieldCircle(point, 75), windupMs: 1000 + index * 120, multiplier: 2,
          fx: 'quiet', pose: false, fieldCue: { kind: 'spit' } });
      }
      return;
    }
    case 'web': {
      const count = 3 + host.woundStages();
      const reach = Math.min(520, Math.hypot(target.x - source.x, target.y - source.y) + 40);
      host.face(target);
      host.pose(now);
      for (let index = 0; index < count; index++) {
        const point = fieldOffset(source, facing + (index - (count - 1) / 2) * 0.35, reach);
        warn(0, { area: fieldCircle(point, 80), windupMs: 1300, multiplier: 0,
          fx: 'quiet', pose: false, fieldCue: { kind: 'web' } });
      }
      return;
    }
    case 'sacs': {
      const direction = rng() * turn;
      const count = 3 + host.woundStages();
      host.pose(now);
      let hasEgg = false;
      for (let index = 0; index < count; index++) {
        const egg = host.spawnEgg(fieldOffset(source, direction + index * turn / count, 120));
        if (!egg) continue;
        hasEgg = true;
        warn(0, { area: fieldCircle({ x: egg.x, y: egg.y }, 130), windupMs: 8000, multiplier: 0,
          fx: 'eggPoison', pose: false, fieldCue: { kind: 'sac', eggId: egg.id } });
      }
      if (hasEgg) host.rememberRandom();
      host.announce('battle.announcement.eggSacsBreakThemBeforeTheyBurst');
      return;
    }
    case 'rain':
      host.face(target);
      host.pose(now);
      for (let index = 0; index < 5; index++) {
        const direction = rng() * turn;
        const reach = index === 0 ? 0 : 240 * (0.4 + 0.6 * rng());
        host.enqueue({ type: 'aim', handle, at: now + index * 300, fallback: lockedTarget,
          dx: Math.cos(direction) * reach, dy: Math.sin(direction) * reach, radius: 95, windupMs: 1100,
          multiplier: 0, trueDamage: 0.3, fx: index === 0 ? 'shamanLead' : 'shamanArea' });
      }
      return;
    case 'storm': {
      const rotation = rng() * Math.PI * 2;
      host.pose(now);
      host.rememberRandom();
      for (let index = 0; index < 9; index++) {
        work(index * 250, { kind: 'shamanDraw', index,
          point: fieldOffset(target, rotation + index * goldenAngle, 600 * Math.sqrt(index / 8)) });
      }
      return;
    }
    case 'cluster':
      host.pose(now);
      for (let index = 0; index < 10; index++) {
        const angle = rng() * Math.PI * 2;
        const reach = index === 0 ? 0 : 340 * rng();
        host.enqueue({ type: 'aim', handle, at: now + index * 100, fallback: lockedTarget,
          dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach, radius: 95, windupMs: 1250,
          multiplier: 0, trueDamage: 0.15, fx: 'shamanLead' });
      }
      return;
    case 'grid': {
      const shift = rng() * 220;
      host.pose(now);
      [Math.PI / 4, -Math.PI / 4].forEach((angle, wave) => {
        for (let index = -5; index <= 5; index++) {
          const lane = fieldOffset(target, angle + Math.PI / 2, shift + index * 220);
          warn(wave * 900, { area: { kind: 'line', ...fieldOffset(lane, angle, -1000), radius: 2000, angle, width: 80 },
            windupMs: 1200, multiplier: 0, trueDamage: 0.35, fx: 'shamanLine', pose: index === -5,
            fieldCue: index === -5 ? { kind: 'grid', lane } : undefined });
        }
      });
    }
  }
}

/** 播放毒區與蛋囊爆開共用的音效。 */
export const fieldVenomSound = { sound: 'ef_poisonattack', volume: 0.35, limit: 3 } satisfies Impact;
