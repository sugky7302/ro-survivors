import type { Brain, TreeBinding } from '../boss-state';

/** 最後一個需要抽樣的工作離開佇列後才釋放亂數。不同節點可以共用一次施放。 */
export function releaseCastRandom(tree: TreeBinding, handle: number): void {
  if (!tree.randomByHandle.has(handle)) return;
  for (const task of tree.queue) {
    if (task.handle !== handle) continue;
    if (task.type === 'fallingShot' || task.type === 'aimStroke' || task.type === 'bubbleWindup' ||
        task.type === 'blinkStart' || task.type === 'blinkLand') return;
    if (task.type === 'chargeWindup' && task.trail.material === 'fire') return;
    if (task.type === 'kobold' && task.job.kind === 'fanStart') return;
    if (task.type === 'festival' && task.job.kind === 'stickyMochi') return;
    if ((task.type === 'warn' || task.type === 'impact') &&
        (task.hatch || task.vision || task.spray || task.chargeTrail?.trail.material === 'fire')) return;
  }
  tree.randomByHandle.delete(handle);
}

/** 只有正在顯示投擲物的施放可以清除圖層。另一招仍可接手顯示新的投擲物。 */
export function showBlades(brain: Brain, handle: number, blades: Brain['blades']): void {
  if (blades?.length) {
    brain.blades = blades;
    brain.bladeHandle = handle;
  } else if (brain.bladeHandle === handle) {
    brain.blades = undefined;
    brain.bladeHandle = undefined;
  }
}

/** 由舊版仍在推進的工作推斷投擲物來源。往返刀刃開始前仍顯示前一次投擲的落點。 */
export function inferBladeHandle(tree: TreeBinding, blades: NonNullable<Brain['blades']>): number | undefined {
  // 另一招可能先於落地長矛更新。比對顯示中的圖形，避免只依下一次更新的順序決定來源。
  const first = blades[0];
  if (first && tree.spearsByHandle) {
    for (const [handle, spears] of tree.spearsByHandle) {
      const spear = spears.values().next().value;
      if (spears.size === blades.length && spear?.x === first.x && spear.y === first.y &&
          spear.radius === first.radius && spear.angle === first.angle && spear.elevation === first.elevation) return handle;
    }
  }
  for (const task of tree.queue) {
    if (task.type === 'kobold') {
      const kind = task.job.kind;
      if (kind === 'spinTick' || kind === 'throwTick' || kind === 'fanStart' || kind === 'fanTick') return task.handle;
    }
    if (task.type === 'goblin') {
      const kind = task.job.kind;
      if (kind === 'netFlight' || kind === 'tridentFlight' || kind === 'startTrident' ||
          kind === 'tridentArms') return task.handle;
    }
  }
  return undefined;
}
