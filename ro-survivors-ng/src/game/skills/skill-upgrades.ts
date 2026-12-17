import { addSkillMod } from '../characters/stats/stat-accumulator';
import type { RuntimeSkillSlot } from './skill-execution-host';
import { EVOLVE_EFFECT, mechanicCardMods } from './mechanic-cards.catalog';
import type { SkillUpgradeEntry } from './skill-upgrade-values';

export { getSkillAspectRemaining, getSkillCountCardsRemaining, rollSkillUpgrade } from './rules/skill-upgrade-roll';

/** 套用一筆升級到技能槽位。 */
export function applySkillUpgrade(slot: RuntimeSkillSlot, entry: SkillUpgradeEntry): void {
  // 兩組配對共用一招時（詩人、跆拳），共用招第二次進化只新增搭檔連結，不重複加傷害。
  const repeatEvolve = entry.effect === EVOLVE_EFFECT && slot.history.some(item => item.effect === EVOLVE_EFFECT);
  slot.mods = addSkillMod(slot.mods, { [entry.aspect]: entry.amount });
  if (!repeatEvolve) slot.mods = addSkillMod(slot.mods, mechanicCardMods(entry.effect, slot.id));
  // 複合詞條共用一次升級與一筆歷史，還原快照時不再擲骰。
  if (entry.extraTargets) slot.mods = addSkillMod(slot.mods, { count: entry.extraTargets });
  if (entry.extraCd) slot.mods = addSkillMod(slot.mods, { cd: entry.extraCd });
  slot.history.push(entry);
  if (entry.rarity >= 3 && entry.effect === 'battle.splitOnHit') slot.splitOnHit = true;
  const levels = entry.levels;
  slot.level += levels === 2 && entry.rarity === 3 || (levels === 3 || levels === 4) && entry.rarity === 4
    ? levels : 1;
}
