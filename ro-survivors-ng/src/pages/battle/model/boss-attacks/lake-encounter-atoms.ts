import type { BossAtom } from '@entities/monster';

import type { BattleBossArea } from '../battle-state';
import type { BossAtomHost, BossAtomTask } from './boss-atom-queue';
import { krakenPhaseSummon } from './catalog';

const turn = Math.PI * 2;

/** 鎖定湖面攻擊的中心。延遲波次依原定時間加入警示。 */
export function startLakeEncounterAtom(atom: Extract<BossAtom, { type: 'LakeEncounter' }>, context: BossAtomHost): void {
  const { handle, now, rng, target } = context;
  const origin = { x: context.source.x, y: context.source.y };
  const heading = Math.atan2(target.y - origin.y, target.x - origin.x);
  /** 警示的中心與角度依各腳本計算，形狀在命中前保持固定。 */
  const warn = (
    area: BattleBossArea, delay: number, windupMs: number, multiplier: number,
    fx: Extract<BossAtomTask, { type: 'warn' }>['fx'], pose: boolean, oncePerHandle?: true,
  ) => context.enqueue({ type: 'warn', at: now + delay, handle, area, windupMs, multiplier, fx, pose, oncePerHandle });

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
    case 'abyssVortex': {
      const lake = atom.script === 'lakeVortex';
      context.pose(now);
      context.enqueue({ type: 'vortex', at: now, handle, center: origin, radius: lake ? 620 : 650,
        speed: lake ? 100 : 110, style: lake ? 'rose_vortex' : 'vortex' });
      warn({ kind: 'circle', ...origin, radius: lake ? 220 : 230 }, 0, 3200, lake ? 2.6 : 3,
        lake ? 'lakeVortex' : 'abyssVortex', false);
      break;
    }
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
    case 'tentacleRows':
      context.face(target);
      context.pose(now);
      for (let column = 0; column < 3; column++) {
        const angle = heading + (column - 1) * 0.4;
        for (let row = 0; row < 6; row++) {
          const distance = (row + 1) * 95;
          warn({ kind: 'circle', radius: 52,
            x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance },
            row * 180, 900, 1.8, column === 0 ? 'tentacleLead' : 'tentacle', false, true);
        }
      }
      break;
    case 'crossWaves': {
      const angle = rng() * Math.PI;
      context.face(target);
      for (let wave = 0; wave < 2; wave++) {
        const direction = angle + wave * Math.PI / 2;
        warn({ kind: 'line', angle: direction, radius: 760, width: 90,
          x: target.x - Math.cos(direction) * 380, y: target.y - Math.sin(direction) * 380 },
          wave * 700, 1100, 2.2, 'krakenCross', true);
      }
      break;
    }
    case 'inkCloud':
      context.pose(now);
      for (let i = 0; i < 4; i++) {
        const angle = rng() * turn;
        const offset = i === 0 ? 0 : rng() * 170;
        context.enqueue({ type: 'aim', handle, at: now + i * 350, fallback: target, dx: Math.cos(angle) * offset,
          dy: Math.sin(angle) * offset, radius: 80, windupMs: 1000, multiplier: 1.4, fx: i === 0 ? 'inkCloudLead' : 'inkCloud' });
      }
      break;
    case 'innerWave':
      context.face(target);
      warn({ kind: 'ring', ...target, radius: 230, innerRadius: 95 }, 0, 1300, 2, 'krakenOuter', true);
      break;
    case 'krakenSummon':
      context.summon(rng, krakenPhaseSummon);
      break;
  }
}
