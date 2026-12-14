import { fieldCircle } from '../geometry';
import { bossAtomImpact } from '../boss-atom-impacts';
import { emitBossImpact, emitTreeGoldBurst } from './effects';
import { hitTreeArea } from './damage';
import { enqueueTreeZone, removeTreeZone } from './zones';
import type { TaskHandlers } from './handlers';

export const areaEffectHandlers = {
  /** 建立會持續牽引玩家的漩渦。 */
  vortex(task, { brain, tree, battle }) {
    const area = { kind: 'circle' as const, ...task.center, radius: task.radius };
    const pull = { speed: task.speed, innerRadius: task.innerRadius ?? 20 };
    enqueueTreeZone(battle, brain, tree, task, area, task.durationMs ?? 3200, { style: task.style, pull });
  },
  /** 在預警區域顯示落金。 */
  goldDrop(task, { host }) {
    host.emit({ type: 'boss_area_fx', area: task.area, style: 'gold_drop', terrainOverlay: true });
  },
  /** 依已鎖定的起點和終點送出泡泡事件。 */
  bubble(task, { host }) {
    host.emit({ type: 'boss_bubble', ...task.from, targetX: task.to.x, targetY: task.to.y,
      radius: task.radius, durationMs: task.durationMs });
  },
  /** 依首段標記決定是否播放揚塵音效。 */
  dashDust(task, { monster, host }) {
    emitBossImpact(host, { x: monster.x, y: monster.y }, task.radius,
      bossAtomImpact(task.first ? 'dust' : 'silentDust', task.radius));
  },
  /** 在衝鋒途經的位置產生金色或暗色特效。 */
  dashColored(task, { monster, host }) {
    const point = { x: monster.x, y: monster.y };
    if (task.style === 'gold') emitTreeGoldBurst(host, point, task.radius, task.first);
    else {
      host.emit({ type: 'boss_area_fx', area: fieldCircle(point, task.radius), style: 'dark', terrainOverlay: true });
      if (task.first) emitBossImpact(host, point, task.radius, bossAtomImpact('darkSmoke'));
    }
  },
  /** 依實際衝鋒位置鋪設暗影或酸液。舊快照未指定材質時仍使用毒區。 */
  dashAcid(task, { monster, brain, tree, battle }) {
    enqueueTreeZone(battle, brain, tree, task, fieldCircle(monster, task.radius), task.durationMs,
      { style: task.shadow ? 'ink' : 'poison', damage: { intervalMs: 500, multiplier: task.multiplier, delayMs: 150 } });
  },
  /** 沿衝鋒路徑產生火焰與延遲傷害區域。 */
  dashFire(task, { monster, brain, tree, host, battle }) {
    const point = { x: monster.x, y: monster.y };
    emitBossImpact(host, point, task.radius, task.first
      ? { fx: task.fx, sound: 'ef_firehit', volume: 0.35, limit: 4 } : { fx: task.fx });
    enqueueTreeZone(battle, brain, tree, task,
      { kind: 'circle', ...point, radius: task.fireRadius }, task.durationMs,
      { style: 'fire', damage: { intervalMs: 500, multiplier: task.multiplier, delayMs: 150 } });
  },
  /** 沿首領位置產生浪花，首段另加水環。 */
  dashWater(task, { monster, host }) {
    const area = { kind: 'circle' as const, x: monster.x, y: monster.y, radius: task.radius };
    host.emit({ type: 'boss_area_fx', area, style: 'wave', terrainOverlay: true });
    if (task.first) emitBossImpact(host, area, task.radius, bossAtomImpact('waterRing'));
  },
  /** 沿預定偏移量播放落火。 */
  ember(task, { monster, host }) {
    host.emit({
      type: 'boss_ember', monsterId: monster.id, x: task.target.x + task.offset.x,
      y: task.target.y + task.offset.y, targetX: task.target.x, targetY: task.target.y,
      height: task.height, radius: task.radius, durationMs: 520, ...(task.style && { style: task.style }),
    });
  },
  /** 以原招式的傷害歸屬結算本次區域命中。 */
  zoneHit(task, { monster, host }) {
    hitTreeArea(monster, host, task.area, task.multiplier, task.skillKey);
  },
  /** 移除指定的到期區域。 */
  zoneEnd(task, { brain }) {
    removeTreeZone(brain, task.zoneId);
  },
} satisfies Partial<TaskHandlers>;
