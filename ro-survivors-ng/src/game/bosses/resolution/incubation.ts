import { releaseCastRandom } from './cast-resources';
import { enqueueBossAtom } from '../boss-atom-queue';
import { fieldOffset } from '../geometry';
import { hitTreeArea } from './damage';
import { emitBossImpact, findEncounterUnit } from './effects';
import type { ResolutionFrame, TaskByType } from './handlers';
import { walkableLanding } from './movement';
import { removeTreeWarning } from './warnings';

/** 物件消失時只取消對應的孵化。保留原監看時鐘，讓蛛網減速在相同時刻推進。 */
export function watchUnit(task: TaskByType['watchUnit'], { brain, tree, host }: ResolutionFrame): void {
  let canceled = task.canceled;
  if (!canceled) {
    const unit = findEncounterUnit(host.geffen, task.unitId);
    if (!unit || unit.dead) {
      removeTreeWarning(brain, task.warningId);
      const index = tree.queue.findIndex((work) => work.type === 'impact' && work.warningId === task.warningId);
      if (index >= 0) tree.queue.splice(index, 1);
      releaseCastRandom(tree, task.handle);
      canceled = true;
    }
  }
  if (task.at < task.endsAt) {
    enqueueBossAtom(tree.queue, { ...task, at: Math.min(task.at + task.stepMs, task.endsAt), canceled });
  }
}

/** 結算前再次確認物件存活。只在確定孵化後才消耗亂數，並移除原物件。 */
export function hatchUnit(task: TaskByType['impact'], { monster, tree, host }: ResolutionFrame): void {
  const { area, handle, hatch } = task;
  if (!hatch) return;
  const egg = findEncounterUnit(host.geffen, hatch.egg);
  if (egg && !egg.dead) {
    host.emit({ type: 'boss_area_fx', area, style: 'venom', terrainOverlay: true });
    emitBossImpact(host, area, area.radius, hatch.sound);
    hitTreeArea(monster, host, area, task.multiplier, task.skillKey);
    const facing = tree.randomByHandle.get(handle)!() * Math.PI * 2;
    for (let i = 0; i < hatch.count; i++) {
      const point = fieldOffset(egg, facing + i * 2 * Math.PI / hatch.count, hatch.distance);
      host.geffen?.spawnMinion(hatch.minionId, walkableLanding(host.bounds, monster, point));
    }
    host.geffen?.despawnMinion(egg);
  }
  releaseCastRandom(tree, handle);
}
