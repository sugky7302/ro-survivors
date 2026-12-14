import { combatRank, type GrowthProfile } from '../characters/character-growth.rules';
import { maxSkillSlotsForRank } from '../combat/combat.constants';
import type { BattleInitConfig } from './battle-init';
import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';

/** 在建立戰鬥狀態前核對技能。舊版可省略普攻，且被動技能不占主動格。 */
export function snapshotSkillsValid(
  snapshot: RunSnapshotV1, hero: GrowthProfile, testSkills?: BattleInitConfig['testInitialSkills'],
): boolean {
  const active = new Set<string>();
  let basic = false;
  for (const { id } of snapshot.weapons) {
    if (!Object.hasOwn(ACTIVE_SKILL_SPECS, id)) return false;
    // 技能原子測試可把其他武器的普攻注入主動槽。正式入場不接受快照自行指定此例外。
    const injected = testSkills && snapshot.slots.includes(id) &&
      testSkills.some(entry => (typeof entry === 'string' ? entry : entry.id) === id);
    if (!injected && ACTIVE_SKILL_SPECS[id].tags.includes('basic')) {
      if (basic) return false;
      basic = true;
    } else {
      if (active.has(id)) return false;
      active.add(id);
    }
  }
  if (active.size > maxSkillSlotsForRank(combatRank(hero))) return false;
  if (!basic && snapshot.phasedSkills === 1) return false;
  // 舊局未保存普攻及槽位時，僅可由已驗證的技能歷程補回。
  if (!basic && !snapshot.slots.length) return true;
  const passives = new Set(snapshot.passives.map(([id]) => id));
  for (const id of snapshot.slots) {
    if (typeof id !== 'string') return false;
    if (!active.delete(id) && !(Object.hasOwn(PASSIVE_SKILL_SPECS, id) && passives.delete(id))) return false;
  }
  return active.size === 0;
}
