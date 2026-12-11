import { MONSTER_SUMMON_CAST_LOCK_SEC, MONSTER_SUMMON_RING_RADIUS, type BossAtom, type MonsterSummonSpec } from '@entities/monster';
import type { BattleBossArea } from '../../model/battle-state';
import type { BossAtomHost, BossAtomTask } from '../../model/boss-runtime/boss-atom-queue';
import type { Impact } from '../../model/boss-runtime/cast';

/** 深海異形進入後半階段時共用的觸手召喚規格。 */
const krakenPhaseSummon: MonsterSummonSpec = {
  bossId: 'kraken', skillNameKey: 'battle.announcement.furyOfTheDeep', minionId: 'kraken_leg', count: 5,
  cooldownSec: 0, range: 0, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC,
};

const turn = Math.PI * 2;

/** 將 Kraken 的預警與動作依原始順序放進共用隊列。 */
export function startKrakenEncounter(atom: BossAtom, context: BossAtomHost): boolean {
  if (atom.type !== 'LakeEncounter') return false;
  const { handle, now, rng, target } = context;
  const origin = { x: context.source.x, y: context.source.y };
  const heading = Math.atan2(target.y - origin.y, target.x - origin.x);
  /** 警示的中心與角度依各腳本計算，形狀在命中前保持固定。 */
  const warn = (
    area: BattleBossArea, delay: number, windupMs: number, multiplier: number,
    fx: Extract<BossAtomTask, { type: 'warn' }>['fx'], pose: boolean, oncePerHandle?: true,
  ) => context.enqueue({ type: 'warn', at: now + delay, handle, area, windupMs, multiplier, fx, pose, oncePerHandle });

  switch (atom.script) {
    case 'abyssVortex':
      context.pose(now);
      context.enqueue({ type: 'vortex', at: now, handle, center: origin, radius: 650, speed: 110, style: 'vortex' });
      warn({ kind: 'circle', ...origin, radius: 230 }, 0, 3200, 3, 'abyssVortex', false);
      break;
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
    default: return false;
  }
  return true;
}

/** 原作 _f。水花與地刺在同一落點，分別依落點半徑縮放。 */
export function tentacleImpact(radius: number): Impact {
  return { groundSprite: {
    id: 'fx_hydra_atk', scale: Math.max(0.8, radius / 40), playbackRate: 2.2,
    str: { id: 'str_waterhit', scale: Math.max(0.5, radius / 70) },
  } };
}
