import type { BattleBossArea } from '../../events/combat';
import type { PersistentArea } from '../cast';
import { isInsideBossArea } from '../geometry';
import { enqueueBossAtom, type BossAtomTask } from '../boss-atom-queue';
import type { BossAttackHost, TreeBinding, Brain, BossBattleState } from '../boss-state';

/** 產生火區並保存火區消退及每次命中的獨立時刻。 */
export function enqueueTreeFire(
  battle: Pick<BossBattleState, 'nextWarning'>,
  brain: Brain, tree: TreeBinding, task: Extract<BossAtomTask, { type: 'impact' }>, duration: number,
): void {
  const area = { kind: 'circle' as const, x: task.area.x, y: task.area.y, radius: task.area.radius * 0.8 };
  enqueueTreeZone(battle, brain, tree, task, area, duration,
    { style: 'fire', damage: { intervalMs: 500, multiplier: task.multiplier * 0.2, delayMs: 150 } });
}

/** 保存區域的牽引進度、週期命中與獨立的消退時刻。 */
export function enqueueTreeZone(
  battle: Pick<BossBattleState, 'nextWarning'>,
  brain: Brain, tree: TreeBinding, task: Pick<BossAtomTask, 'at' | 'handle' | 'skillKey'>,
  area: Extract<BattleBossArea, { kind: 'circle' }>, duration: number, spec: PersistentArea,
): void {
  const { at, handle, skillKey } = task;
  const { style, pull, slow, damage } = spec;
  const id = battle.nextWarning++;
  const endsAt = at + duration;
  brain.zones.push({ ...area, id, style, pull, slow, pulledAt: at, totalMs: duration, endsAt });
  if (damage) {
    const { intervalMs, multiplier, delayMs = 0 } = damage;
    for (let ms = intervalMs; ms <= duration; ms += intervalMs) {
      enqueueBossAtom(tree.queue, { type: 'zoneHit', at: at + (ms + delayMs), handle, area, multiplier, skillKey });
    }
  }
  enqueueBossAtom(tree.queue, { type: 'zoneEnd', at: endsAt, handle, zoneId: id });
}

/** 依識別碼清除已結束或取消的火區。 */
export function removeTreeZone(brain: Brain, id: number): void {
  for (let i = 0; i < brain.zones.length; i++) {
    if (brain.zones[i]!.id !== id) continue;
    brain.zones.splice(i, 1);
    return;
  }
}

/** 只牽引尚未結算的時間區間，並在區域到期時停止。 */
export function advanceZonePull(brain: Brain, host: BossAttackHost, now: number): void {
  if (!host.pullPlayer) return;
  for (const zone of brain.zones) {
    if (zone.slow && now < zone.endsAt) {
      const aim = host.target();
      if (aim && isInsideBossArea({ kind: 'circle', x: zone.x, y: zone.y, radius: zone.radius }, aim.x, aim.y)) {
        host.geffen?.slowPlayer(zone.slow);
      }
    }
    if (!zone.pull) continue;
    const end = Math.min(now, zone.endsAt);
    const elapsed = end - zone.pulledAt;
    if (elapsed <= 0) continue;
    zone.pulledAt = end;
    const player = host.target();
    if (!player) continue;
    const dx = zone.x - player.x;
    const dy = zone.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= 0 || distance > zone.radius || distance < zone.pull.innerRadius) continue;
    const travel = Math.min(distance, zone.pull.speed * (1.3 - 0.6 * distance / zone.radius) * elapsed / 1000);
    host.pullPlayer({ x: player.x + dx / distance * travel, y: player.y + dy / distance * travel });
  }
}
