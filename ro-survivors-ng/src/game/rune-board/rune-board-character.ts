import type { CharacterV1 } from '../characters/character.types';
import { BASE_SKILL_TAGS, compileSkillTags, matchesSkillTags, type ExpeditionTag } from '../skills/expedition-skill';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { BOARD_RUNES, TALENT_RUNE_PREFIX } from './rune-board.catalog';
import { createRuneBoard, maxRuneLevel, sanitizeRuneBoard, type RuneBoardCharacter } from './rune-board.rules';
import type { BoardRuneDef, RuneBoardState } from './rune-board.types';

/** 由角色存檔取出符文點數計算所需的職階、等級與成就點數。 */
export function runeBoardContext(character: CharacterV1): RuneBoardCharacter {
  return {
    job: character.job,
    ...(character.promotion && { promotion: character.promotion }),
    ...(character.jobLevel !== undefined && { jobLevel: character.jobLevel }),
    ...(character.standalonePromotion && { baseJobLevel: character.standalonePromotion.baseJobLevel }),
    ...(character.runeBonusPoints !== undefined && { bonusPoints: character.runeBonusPoints }),
  };
}

/** 取得已清理的符文存檔。角色沒有符文資料時回傳 undefined。 */
export function characterRuneBoard(character: CharacterV1): RuneBoardState | undefined {
  return character.runeBoard ? sanitizeRuneBoard(character.runeBoard, runeBoardContext(character)) : undefined;
}

/**
 * 把舊天賦配點轉成已解鎖的符文：每個有配點且有對應符文的節點解鎖一顆，等級為原配點。
 * 純基本屬性的節點沒有符文而被捨棄；超出點數的部分由清理規則從高等級降級。
 */
export function migrateTalentsToBoard(character: CharacterV1): RuneBoardState {
  const inventory: Record<string, number> = {};
  const levels: Record<string, number> = {};
  for (const [talentId, rank] of Object.entries(character.talents ?? {})) {
    const rune = TALENT_CATALOG[talentId] && BOARD_RUNES[`${TALENT_RUNE_PREFIX}${talentId}`];
    if (!rune || !(rank > 0)) continue;
    inventory[rune.id] = 1;
    levels[rune.id] = Math.min(rank, maxRuneLevel(rune));
  }
  return sanitizeRuneBoard({ ...createRuneBoard(), inventory, levels }, runeBoardContext(character));
}

/**
 * 增幅符文依標籤換算成各技能的加算增傷。
 * 只有帶該標籤的技能受影響；同標籤多顆相加，不同標籤各自計入，一律進加算池。
 */
export function ampBonusBySkill(runes: readonly BoardRuneDef[], skillIds: Iterable<string>): ReadonlyMap<string, number> {
  const result = new Map<string, number>();
  const amps = runes.filter((rune) => rune.module === 'amp' && rune.tag && rune.ampPct);
  if (!amps.length) return result;
  for (const id of skillIds) {
    const mask = BASE_SKILL_TAGS[id];
    if (!mask) continue;
    const bonus = amps.reduce((sum, rune) =>
      sum + (matchesSkillTags(mask, compileSkillTags([rune.tag as ExpeditionTag])) ? (rune.ampPct as number) / 100 : 0), 0);
    if (bonus > 0) result.set(id, bonus);
  }
  return result;
}
