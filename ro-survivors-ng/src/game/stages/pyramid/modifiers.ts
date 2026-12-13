import type { TotemHost, TotemSchedule, TotemUnit } from '../rules';
import { T3_TOTEM } from '../../combat/battle-constants';
import { getMonster } from '../../monsters/monsters.rules';
import { MonsterTier } from '../../monsters/monster.constants';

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
