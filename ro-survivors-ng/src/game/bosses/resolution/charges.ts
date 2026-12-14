import { releaseCastRandom } from './cast-resources';
import type { BattleBossArea } from '../../events/combat';
import { hasWalkableLine } from '@engine';
import type { RuntimeMonster } from '../../spawning/wave-spawner';
import { isInsideBossArea } from '../geometry';
import { enqueueBossAtom, type BossAtomTask } from '../boss-atom-queue';
import type { BossAttackHost, TreeBinding, Brain } from '../boss-state';

const fireTrailSprites = ['str_firehit1', 'str_firehit2', 'str_firehit3'] as const;
export const groundChargeMs = 280;

/** 依預警終點推進衝鋒。沿線塵土使用各時刻實際可抵達的位置。 */
export function impactTreeDustCharge(
  monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost,
  area: Extract<BattleBossArea, { kind: 'line' }>, task: Extract<BossAtomTask, { type: 'impact' }>,
): void {
  const { at, handle, multiplier } = task;
  const { x, y, angle, radius: distance, width } = area;
  const travelMs = 280;
  if (task.fx === 'streakCharge') host.emit({ type: 'boss_area_fx', area, style: 'charge', terrainOverlay: true });
  brain.motion = {
    from: { x, y }, to: { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance },
    start: at, end: at + travelMs, kind: 'dash',
  };
  tree.motionHandle = handle;
  const count = Math.max(2, Math.round(distance / (width * 1.6)));
  for (let i = 0; i < count; i++) {
    enqueueBossAtom(tree.queue, { type: 'dashDust', at: at + (i + 0.5) / count * travelMs,
      handle, radius: width / 2, first: i === 0 });
  }
  hitGroundCharge(monster, host, area, multiplier, task.skillKey);
}

/** 依原警示形狀與地形遮擋結算衝鋒傷害。 */
export function hitGroundCharge(
  monster: RuntimeMonster, host: BossAttackHost, area: Extract<BattleBossArea, { kind: 'line' }>,
  multiplier: number, skillKey?: string,
): void {
  const target = host.target();
  const { isWalkable, walkCells } = host.bounds;
  if (target && multiplier > 0 && isInsideBossArea(area, target.x, target.y) &&
      hasWalkableLine(isWalkable, area.x, area.y, target.x, target.y, walkCells)) {
    host.hurt(monster.damage * multiplier, undefined, undefined, skillKey);
  }
}

/** 沿衝鋒排定軌跡特效與傷害區。沿線工作執行時才讀取實際位置。 */
export function enqueueChargeTrail(
  tree: TreeBinding, task: Extract<BossAtomTask, { type: 'impact' }>,
  area: Extract<BattleBossArea, { kind: 'line' }>, charge: NonNullable<typeof task.chargeTrail>,
): void {
  const { handle, skillKey } = task;
  const { trail, last } = charge;
  const count = Math.max(2, Math.round(area.radius / (area.width * 1.6)));
  const rng = tree.randomByHandle.get(handle);
  for (let index = 0; index < count; index++) {
    const step = { at: task.at + (index + 0.5) / count * groundChargeMs, handle, skillKey,
      radius: area.width / 2, first: index === 0 };
    switch (trail.material) {
      case 'water':
        enqueueBossAtom(tree.queue, { ...step, type: 'dashWater' });
        break;
      case 'dark':
      case 'gold':
        enqueueBossAtom(tree.queue, { ...step, type: 'dashColored', style: trail.material });
        break;
      case 'shadow':
      case 'acid':
        enqueueBossAtom(tree.queue, { type: 'dashAcid', at: step.at, handle, skillKey,
          ...(trail.material === 'shadow' && { shadow: true as const }),
          radius: area.width * 0.55, durationMs: trail.durationMs, multiplier: trail.multiplier });
        break;
      case 'fire':
        enqueueBossAtom(tree.queue, { ...step, type: 'dashFire', fx: fireTrailSprites[Math.floor(rng!() * 3)]!,
          fireRadius: area.width * 0.55, durationMs: trail.durationMs, multiplier: trail.multiplier });
        break;
    }
  }
  if (last) releaseCastRandom(tree, handle);
}
