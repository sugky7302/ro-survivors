import type { BattleBossArea } from '../../events/combat';
import type { RuntimeMonster } from '../../spawning/wave-spawner';
import { isInsideBossArea } from '../geometry';
import type { BossAtomTask } from '../boss-atom-queue';
import type { BossAttackHost, BossBattleState } from '../boss-state';
import { findEncounterUnit } from './effects';

/** 依各施放者的三秒保護結算真實傷害。 */
function hitBossTrueDamage(
  battle: Pick<BossBattleState, 'trueDamageReadyAt'>,
  monster: RuntimeMonster, host: BossAttackHost, at: number, fraction: number, skillKey?: string,
): void {
  if (!host.geffen || at < (battle.trueDamageReadyAt.get(monster) ?? 0)) return;
  battle.trueDamageReadyAt.set(monster, at + 3000);
  host.hurt(host.geffen.maxPlayerHp * fraction, true, undefined, skillKey);
}

/** 真實傷害依各首領的三秒限制結算。隊形傷害歸屬於各自的衝鋒者。 */
export function hitScriptedArea(
  battle: Pick<BossBattleState, 'trueDamageReadyAt'>,
  monster: RuntimeMonster, host: BossAttackHost, task: Extract<BossAtomTask, { type: 'impact' }>,
): void {
  const player = host.target();
  if (monster.dead || !player || !isInsideBossArea(task.area, player.x, player.y)) return;
  const cue = task.koboldCue;
  if (cue?.kind === 'formation') {
    const source = cue.memberId === monster.id ? monster : findEncounterUnit(host.geffen, cue.memberId);
    if (source && !source.dead) host.hurt(source.damage * cue.damage, false, source, task.skillKey);
  } else if (task.trueDamage !== undefined) {
    hitBossTrueDamage(battle, monster, host, task.at, task.trueDamage, task.skillKey);
  }
}

/** 回傳目標是否在範圍內。只有實際傷害或護盾消耗會通知接續動作。 */
export function hitTreeArea(
  monster: RuntimeMonster, host: BossAttackHost, area: BattleBossArea, multiplier: number, skillKey?: string,
  claimCounter?: () => boolean,
  onDamage?: (result: Exclude<ReturnType<BossAttackHost['hurt']>, void>) => void,
): boolean {
  const target = host.target();
  if (!monster.dead && target && multiplier > 0 && isInsideBossArea(area, target.x, target.y)) {
    const result = claimCounter
      ? host.hurt(monster.damage * multiplier, undefined, undefined, skillKey, claimCounter)
      : host.hurt(monster.damage * multiplier, undefined, undefined, skillKey);
    if (result) onDamage?.(result);
    return true;
  }
  return false;
}
