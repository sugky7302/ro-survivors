import type { BattleEvent } from '../../model/battle-state';
import type { RuntimeMonster } from '../../model/spawning/wave-spawner';
import type { Point } from '../../model/boss-runtime/cast';

/** 使用同一模擬器生成守衛並將入場通知排在原事件位置。 */
interface MoonBellGuardianHost {
  readonly events: BattleEvent[];
  /** 從目前遭遇建立指定敵人。 */
  spawnMonsterMinion(id: string, x: number, y: number, hpMult: number): RuntimeMonster | undefined;
}

/** 生成封印月鈴的守衛。保留當前模式倍率，並以野外守衛的基礎血量換算。 */
export function spawnMoonBellGuardian(host: MoonBellGuardianHost, point: Point): RuntimeMonster | undefined {
  const guardian = host.spawnMonsterMinion('cat_o_nine_tail', point.x, point.y, 1);
  if (guardian) {
    guardian.hp = guardian.maxHp = Math.round(guardian.maxHp * 175_000 / guardian.def.hp);
    host.events.push({ type: 'boss_announce', defId: guardian.defId, tier: 'mini', ...point });
  }
  return guardian;
}
