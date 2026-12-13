import type { SkillUpgradeEntry } from './skill-upgrade-values';
import { addSkillMod } from '../characters/stats/stat-accumulator';
import type { RuntimeSkillSlot } from './skill-execution-host';

export { getSkillAspectRemaining, getSkillCountCardsRemaining, rollSkillUpgrade } from './rules/skill-upgrade-roll';

/** 套用一筆升級到技能槽位。 */
export function applySkillUpgrade(slot: RuntimeSkillSlot, entry: SkillUpgradeEntry): void {
  slot.mods = addSkillMod(slot.mods, { [entry.aspect]: entry.amount });
  slot.history.push(entry);
  slot.level += 1;
}
