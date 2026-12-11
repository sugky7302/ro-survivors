import type { BossAtom } from '@entities/monster';

import type { BattleBossArea } from '../battle-state';
import type { BossAtomHost, BossAtomTask } from './boss-atom-queue';

const turn = Math.PI * 2;

/** 鎖定湖面攻擊的中心。延遲波次依原定時間加入警示。 */
export function startLakeEncounterAtom(atom: Extract<BossAtom, { type: 'LakeEncounter' }>, context: BossAtomHost): void {
  const { handle, now, rng, target } = context;
  const origin = { x: context.source.x, y: context.source.y };
  const heading = Math.atan2(target.y - origin.y, target.x - origin.x);
  /** 警示的中心與角度依各腳本計算，形狀在命中前保持固定。 */
  const warn = (
    area: BattleBossArea, delay: number, windupMs: number, multiplier: number,
    fx: Extract<BossAtomTask, { type: 'warn' }>['fx'], pose: boolean,
  ) => context.enqueue({ type: 'warn', at: now + delay, handle, area, windupMs, multiplier, fx, pose, oncePerHandle: undefined });

  switch (atom.script) {
    case 'jadeFan': {
      const order = rng() < 0.5 ? 1 : -1;
      context.face(target);
      for (let i = 0; i < 3; i++) {
        warn({ kind: 'cone', ...origin, angle: heading + order * (i - 1) * 0.9, radius: 360, halfAngle: 0.45 },
          i * 150, 800 + i * 250, 2.2, 'rose', true);
      }
      break;
    }
    case 'paperCranes': {
      context.pose(now);
      for (const [wave, angle] of [0, Math.PI / 4, Math.PI / 2].entries()) {
        const shift = rng() * 230;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        for (let i = -4; i <= 4; i++) {
          const lane = shift + i * 230;
          const center = { x: target.x - dy * lane, y: target.y + dx * lane };
          context.enqueue({ type: 'warn', handle, at: now + wave * 1250 + (i + 4) * 60, center, pose: i === -4,
            windupMs: 1000, multiplier: 2, fx: 'jadeLine',
            area: { kind: 'line', x: center.x - dx * 900, y: center.y - dy * 900, angle, radius: 1800, width: 85 } });
        }
      }
      break;
    }
    case 'lakeReflection':
      for (let i = 0; i < 2; i++) {
        warn({ kind: 'cone', ...origin, angle: heading + i * Math.PI, radius: 430, halfAngle: Math.PI / 2 },
          i * 300, 900 + i * 350, 2.4, 'roseQuake', true);
      }
      break;
    case 'lotusFlower': {
      const base = rng() * turn;
      for (let wave = 0; wave < 3; wave++) {
        const radius = 130 + wave * 135;
        const count = Math.max(4, Math.floor(turn * radius / 180));
        for (let i = 0; i < count; i++) {
          const angle = base + (i + (wave % 2) / 2) * turn / count;
          warn({ kind: 'circle', x: origin.x + Math.cos(angle) * radius, y: origin.y + Math.sin(angle) * radius, radius: 55 },
            wave * 500, 900, 2, i === 0 ? 'lotusLead' : 'roseQuiet', i === 0);
        }
      }
      break;
    }
    case 'lakeVortex':
      context.pose(now);
      context.enqueue({ type: 'vortex', at: now, handle, center: origin, radius: 620, speed: 100, style: 'rose_vortex' });
      warn({ kind: 'circle', ...origin, radius: 220 }, 0, 3200, 2.6, 'lakeVortex', false);
      break;
    case 'floodingLake': {
      context.announce('battle.announcement.theLakeOverflows');
      context.effect(origin, 760, { sound: 'waves', volume: 0.4, limit: 2 });
      const radii = [760, 600, 450, 300];
      for (let i = 0; i < radii.length - 1; i++) {
        warn({ kind: 'ring', ...origin, radius: radii[i]!, innerRadius: radii[i + 1]! },
          i * 700, 1000, 2.6, 'roseFlood', true);
      }
      break;
    }
  }
}
