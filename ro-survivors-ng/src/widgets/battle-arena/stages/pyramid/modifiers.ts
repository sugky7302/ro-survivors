import { T3_TOTEM } from '../../model/battle-constants';
import { getMonster, MonsterTier } from '@entities/monster';

/** 可接受每座圖騰獨立脈衝的現有怪物。 */
interface TotemUnit {
  readonly defId: string;
  readonly dead: boolean;
  readonly x: number;
  readonly y: number;
  readonly isT3Unit: boolean;
  readonly statuses: { totemArmorMs: number };
  pyramidTotemPulseAtSec?: number;
}

/** 維持詞綴生成、脈衝及最後首領出場的相對順序。 */
interface TotemSchedule {
  readonly script: { readonly runLengthSec: number; readonly bosses: readonly { readonly id: string }[] };
  readonly nextBossIndex: number;
  t3TotemTimerSec: number;
}

/** 讓關卡重用同一步的實體、時間及效果佇列。 */
interface TotemHost<Unit extends TotemUnit> {
  readonly elapsedSec: number;
  readonly monsters: readonly Unit[];
  onDismissShaman?(unit: Unit): void;
  emitFx(x: number, y: number, radius: number, sprite: string, durationMs: number): void;
}

/** 金字塔在奇數分鐘生成圖騰。每座圖騰有獨立脈衝時刻，最終頭目出場時清除。 */
export function tickPyramidTotems<Unit extends TotemUnit>(
  state: TotemSchedule, host: TotemHost<Unit>, casterIntervalSec: number,
  spawn: (scheduled: number) => Unit | undefined, recomputeDamage: (unit: Unit) => void,
): void {
  const { script } = state;
  const totems = host.monsters.filter((monster) => monster.defId === 't3_totem' && !monster.dead);
  if (script.bosses.slice(0, state.nextBossIndex).some(({ id }) => getMonster(id)?.tier === MonsterTier.Mvp)) {
    state.t3TotemTimerSec = Infinity;
    for (const totem of totems) host.onDismissShaman?.(totem);
    return;
  }
  const scheduled = state.t3TotemTimerSec;
  if (host.elapsedSec >= scheduled && scheduled < script.runLengthSec) {
    state.t3TotemTimerSec += casterIntervalSec;
    const totem = spawn(scheduled);
    if (totem) totem.pyramidTotemPulseAtSec = host.elapsedSec + T3_TOTEM.every;
  }
  for (const totem of totems) {
    if (totem.pyramidTotemPulseAtSec === undefined || host.elapsedSec < totem.pyramidTotemPulseAtSec) continue;
    totem.pyramidTotemPulseAtSec = host.elapsedSec + T3_TOTEM.every;
    for (const monster of host.monsters) {
      if (monster.dead || monster.isT3Unit) continue;
      monster.statuses.totemArmorMs = Math.max(monster.statuses.totemArmorMs, T3_TOTEM.secs * 1000);
      recomputeDamage(monster);
    }
    host.emitFx(totem.x, totem.y, 220, 'fx_t3_totem', 600);
  }
}
