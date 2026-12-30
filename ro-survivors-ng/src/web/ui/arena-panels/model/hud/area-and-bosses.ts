import { ELEMENT_LABEL_KEYS, getMonsterAttributes, MonsterTier } from '@game/monsters';
import { getSpecialStageById, getStageById } from '@game/stages';
import type { Translator } from '@web/adapters/locale';
import type { BossHudView } from '@web/ui/battle-hud';
import type { BattleMonsterState, BattleState } from '@game';

/** 依原作 `Th(stageId)` 解析小地圖顯示名稱並套用目前語系翻譯。 */
export function resolveBattleAreaName(
  stageId: string,
  mapId: string,
  translate: Translator,
): string {
  const key = getStageById(stageId, true)?.name ?? getSpecialStageById(stageId)?.name ?? mapId;
  return translate(key);
}

/** 依場上實例組裝頭目血條。試玩的波利大王由首場狀態指定，不在一般頭目名單內。 */
export function buildHudBosses(
  activeBossIds: readonly number[],
  monsters: readonly BattleMonsterState[],
  firstRun?: Pick<NonNullable<BattleState['firstRun']>, 'bossId' | 'bossDown'>,
): readonly BossHudView[] {
  const bosses: BossHudView[] = [];
  if (firstRun?.bossId != null && !firstRun.bossDown) {
    const chief = monsters.find(monster => monster.id === firstRun.bossId);
    if (chief && chief.hp > 0) {
      bosses.push({ id: chief.id, nameKey: 'global.trial.chief', tier: 'chief', hp: chief.hp, maxHp: chief.maxHp });
    }
  }
  if (activeBossIds.length === 0 || monsters.length === 0) return bosses;
  const byId = new Map<number, BattleMonsterState>();
  for (const monster of monsters) {
    byId.set(monster.id, monster);
  }
  for (const id of activeBossIds) {
    const monster = byId.get(id);
    if (!monster || (monster.tier !== MonsterTier.Mini && monster.tier !== MonsterTier.Mvp)) continue;
    const attrs = getMonsterAttributes(monster.defId);
    bosses.push({
      id: monster.id,
      nameKey: monster.name,
      ...(monster.frenzyRate && { frenzyRate: monster.frenzyRate }),
      ...(attrs && {
        elementKey: ELEMENT_LABEL_KEYS[attrs.element],
        element: attrs.element,
        elementLevel: attrs.elementLevel,
      }),
      tier: monster.tier,
      hp: monster.hp,
      maxHp: monster.maxHp,
    });
  }
  return bosses;
}
