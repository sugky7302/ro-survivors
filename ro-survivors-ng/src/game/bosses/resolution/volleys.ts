import { releaseCastRandom } from './cast-resources';
import { enqueueBossAtom } from '../boss-atom-queue';
import { fieldCircle, fieldOffset } from '../geometry';
import { emitBossImpact } from './effects';
import type { ResolutionFrame, TaskByType, TaskHandlers } from './handlers';
import { warnTreeAtom } from './warnings';

export const volleyHandlers = {
  /** 預警角度已在施放時決定。每擊使用當下的首領座標。 */
  fixedCone(task, { monster, battle, brain, tree, host }) {
    const { angle, halfAngle, radius, ...warning } = task;
    warnTreeAtom(battle, brain, tree, host, { ...warning, type: 'warn', fx: 'quiet', pose: true,
      area: { kind: 'cone', x: monster.x, y: monster.y, angle, halfAngle, radius } });
  },

  /** 先安排落物才登記預警，避免相同時刻的事件交換順序。 */
  fallingShot(task, { battle, brain, tree, host }) {
    const { at, handle, point, projectile, last, radius, ...warning } = task;
    const rng = tree.randomByHandle.get(handle)!;
    const side = rng() < 0.5 ? -1 : 1;
    const offset = { x: side * (projectile.offsetX + rng() * projectile.spreadX),
      y: -projectile.offsetY - rng() * projectile.spreadY };
    const height = projectile.height + rng() * projectile.heightSpread;
    enqueueBossAtom(tree.queue, { type: 'ember', at: at + projectile.delayMs, handle, target: point, offset, height,
      radius: projectile.radius, style: 'shaman' });
    warnTreeAtom(battle, brain, tree, host, { ...warning, type: 'warn', at, handle,
      area: fieldCircle(point, radius), pose: false });
    if (last) releaseCastRandom(tree, handle);
  },

  /** 中毒到期或來源失效時停止。缺少玩家時也不再登記下一擊。 */
  poisonTick(task, { monster, battle, tree, host }) {
    const { at, handle, poison } = task;
    const player = host.target();
    if (battle.venom?.source !== monster || battle.venom.handle !== handle || at >= battle.venom.until || !player) return;
    host.hurt(monster.damage * poison.multiplier, undefined, undefined, task.skillKey);
    host.emit({ type: 'boss_area_fx', area: fieldCircle(player, poison.radius), style: 'venom', terrainOverlay: true });
    enqueueBossAtom(tree.queue, { ...task, at: at + poison.intervalMs });
  },
} satisfies Partial<TaskHandlers>;

/** 以扇形中心線決定附加演出的位置。第一擊可在此位置播放音效。 */
export function emitConeSplash(task: TaskByType['impact'], { host }: ResolutionFrame): void {
  if (!task.splash || task.area.kind !== 'cone') return;
  const { distance, radius } = task.splash;
  const point = fieldOffset(task.area, task.area.angle, distance);
  host.emit({ type: 'boss_area_fx', area: fieldCircle(point, radius), style: 'venom', terrainOverlay: true });
  if (task.impactSound) emitBossImpact(host, point, radius, task.impactSound);
}

/** 場上共用一份中毒進度。再次命中只延長時間，不改變來源或下一擊的時刻。 */
export function startPoison(task: TaskByType['impact'], { monster, battle, tree }: ResolutionFrame): void {
  const { at, handle, skillKey, onHit: poison } = task;
  if (poison?.kind !== 'poison') return;
  const until = at + poison.durationMs;
  if (battle.venom && battle.venom.until > at) {
    battle.venom.until = Math.max(battle.venom.until, until);
    return;
  }
  battle.venom = { source: monster, handle, until };
  enqueueBossAtom(tree.queue, { type: 'poisonTick', at: at + poison.intervalMs, handle, skillKey, poison });
}
