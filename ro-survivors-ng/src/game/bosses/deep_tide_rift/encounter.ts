import type { BattleEvent } from '../../events/battle-event';
import type { BattleMonsterState } from '../../monsters/monster-state';

/** 可擊破且不計擊殺的場地召喚物。 */
export const TIDE_PILLAR_ID = 'tide_pillar';

/** 菁英魚人使用頭目排程。關卡過濾仍由行為樹資料決定。 */
export function isTideElite(monster: Pick<BattleMonsterState, 'elite' | 'defId'>): boolean {
  return monster.elite === true && monster.defId === 'tide_merman';
}

/** 潮柱仍能被命中，並略過移動及普通攻擊。 */
export function isTidePillar(monster: Pick<BattleMonsterState, 'defId'>): boolean {
  return monster.defId === TIDE_PILLAR_ID;
}

/** 潮柱死亡只發出移除事件。首領死亡時，先清除本局所有潮柱。 */
export function handleTideDeath<Monster extends Pick<BattleMonsterState, 'id' | 'defId' | 'tier' | 'x' | 'y'>>(
  monster: Monster,
  monsters: readonly Monster[],
  events: BattleEvent[],
  killPillar: (pillar: Monster) => void,
  resolvePillarEffects: () => void,
): boolean {
  if (isTidePillar(monster)) {
    resolvePillarEffects();
    events.push({ type: 'monster_die', monsterId: monster.id, defId: monster.defId, tier: monster.tier, x: monster.x, y: monster.y });
    return true;
  }
  if (monster.defId === 'deep_tide_lord') {
    for (const pillar of monsters.filter(isTidePillar)) killPillar(pillar);
  }
  return false;
}
