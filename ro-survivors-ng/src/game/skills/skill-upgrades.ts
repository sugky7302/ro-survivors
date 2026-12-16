import { addSkillMod } from '../characters/stats/stat-accumulator';
import type { RuntimeSkillSlot } from './skill-execution-host';
import { mechanicCardMods } from './mechanic-cards.catalog';
import type { SkillUpgradeEntry } from './skill-upgrade-values';

export { getSkillAspectRemaining, getSkillCountCardsRemaining, rollSkillUpgrade } from './rules/skill-upgrade-roll';

/** 套用一筆升級到技能槽位。 */
export function applySkillUpgrade(slot: RuntimeSkillSlot, entry: SkillUpgradeEntry): void {
  slot.mods = addSkillMod(addSkillMod(slot.mods, { [entry.aspect]: entry.amount }), mechanicCardMods(entry.effect, slot.id));
  // 複合詞條共用一次升級與一筆歷史，還原快照時不再擲骰。
  if (entry.extraTargets) slot.mods = addSkillMod(slot.mods, { count: entry.extraTargets });
  if (entry.extraCd) slot.mods = addSkillMod(slot.mods, { cd: entry.extraCd });
  slot.history.push(entry);
  if (entry.rarity >= 3 && entry.effect === 'battle.splitOnHit') slot.splitOnHit = true;
  const levels = entry.levels;
  slot.level += levels === 2 && entry.rarity === 3 || (levels === 3 || levels === 4) && entry.rarity === 4
    ? levels : 1;
}
