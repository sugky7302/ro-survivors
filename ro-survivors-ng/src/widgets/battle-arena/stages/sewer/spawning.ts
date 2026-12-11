import { getMonster } from '@entities/monster';
import { nearestWalkablePoint } from '../../model/nearest-walkable';
import type { StageSpawningHooks } from '../stage-module';

/** 同組頭目到場後，嘗試在第一隻塔羅附近的可走點生成。 */
export const chooseSewerBossSpawn: NonNullable<StageSpawningHooks['chooseBossSpawnPoint']> = (defId, script, host, bounds) => {
  if (!script.stageRampRules || getMonster(defId)?.group !== 'tarou') return undefined;
  const sibling = host.monsters.find((monster) => !monster.dead && monster.def.group === 'tarou');
  if (!sibling) return undefined;
  const angle = host.rng() * Math.PI * 2;
  const x = Math.max(0, Math.min(bounds.width, sibling.x + Math.cos(angle) * 90));
  const y = Math.max(0, Math.min(bounds.height, sibling.y + Math.sin(angle) * 90));
  if (!bounds.isWalkable) return { x, y };
  const point = nearestWalkablePoint(bounds.isWalkable, bounds.width, bounds.height, x, y);
  return bounds.isWalkable(point.x, point.y) ? point : undefined;
};
