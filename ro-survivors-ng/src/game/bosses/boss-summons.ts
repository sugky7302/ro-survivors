import { planMonsterSplit, type MonsterSummonSpec } from '../monsters/monster-behaviors.rules';
import { nearestWalkablePoint } from '@engine';
import { type RuntimeMonster } from '../spawning/runtime-monster';
import { type BossAttackHost } from './boss-state';
import { clampToMap } from './resolution/movement';

/** 使用同一個召喚規則，保留亂數抽取、站位及音效的順序。 */
export function summonBossMinions(monster: RuntimeMonster, host: BossAttackHost, spec: MonsterSummonSpec, rng: () => number): void {
  if (host.bossPhaseRules) {
    if (!host.allowSummons) return;
    if (spec.maxAlive !== undefined) {
      const remaining = spec.maxAlive - (host.countMinions?.(monster) ?? 0);
      if (remaining <= 0) return;
      if (remaining < spec.count) spec = { ...spec, count: remaining };
    }
  }
  const spawns = planMonsterSplit({
    spec, originX: monster.x, originY: monster.y,
    // createRuntimeMonster 已依戰鬥時間加成 HP。
    waveTimeSec: 0, mobHpMult: 1, rng,
    clampWalkable: (x, y) => {
      const next = clampToMap(host.bounds, { x, y });
      const { isWalkable, width, height } = host.bounds;
      const point = isWalkable ? nearestWalkablePoint(isWalkable, width, height, next.x, next.y) : next;
      return [point.x, point.y];
    },
  });
  for (const spawn of spawns) {
    if (host.spawn(spawn.defId, spawn.x, spawn.y)) {
      host.emit({ type: 'fx', ...spawn, radius: 22, fx: 'fx_smoke', strKey: 'fx_smoke', terrainOverlay: true });
    }
  }
}
