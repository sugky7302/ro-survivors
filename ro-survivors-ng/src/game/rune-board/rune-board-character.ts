import type { CharacterV1 } from '../characters/character.types';
import { BASE_SKILL_TAGS, compileSkillTags, matchesSkillTags, type ExpeditionTag } from '../skills/expedition-skill';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { BOARD_RUNES, TALENT_RUNE_PREFIX } from './rune-board.catalog';
import {
  addRune, boardLineage, boardTalentAllocations, canUseRune, createRuneBoard, maxRuneLevel, sanitizeRuneBoard, type RuneBoardCharacter,
} from './rune-board.rules';
import type { BoardRuneDef, RuneBoardState } from './rune-board.types';

/** 由角色存檔取出符文盤計算所需的職階、等級與成就點數。 */
export function runeBoardContext(character: CharacterV1): RuneBoardCharacter {
  return {
    job: character.job,
    ...(character.promotion && { promotion: character.promotion }),
    ...(character.advancedJob && { advancedJob: character.advancedJob }),
    ...(character.jobLevel !== undefined && { jobLevel: character.jobLevel }),
    ...(character.standalonePromotion && { baseJobLevel: character.standalonePromotion.baseJobLevel }),
    ...(character.runeBonusPoints !== undefined && { bonusPoints: character.runeBonusPoints }),
  };
}

/** 取得已清理的符文盤。角色尚未建立符文盤時回傳 undefined。 */
export function characterRuneBoard(character: CharacterV1): RuneBoardState | undefined {
  return character.runeBoard ? sanitizeRuneBoard(character.runeBoard, runeBoardContext(character)) : undefined;
}

/**
 * 把舊天賦配點轉成符文盤：每個有配點且有對應符文的節點給一顆符文，等級為原配點。
 * 純基本屬性的節點沒有符文而被捨棄。盤面依節點順序放入，超出容量或點數的部分由清理規則移除。
 */
export function migrateTalentsToBoard(character: CharacterV1): RuneBoardState {
  const inventory: Record<string, number> = {};
  const levels: Record<string, number> = {};
  const layout: string[] = [];
  for (const [talentId, rank] of Object.entries(character.talents ?? {})) {
    const rune = TALENT_CATALOG[talentId] && BOARD_RUNES[`${TALENT_RUNE_PREFIX}${talentId}`];
    if (!rune || !(rank > 0)) continue;
    inventory[rune.id] = 1;
    levels[rune.id] = Math.min(rank, maxRuneLevel(rune));
    layout.push(rune.id);
  }
  return sanitizeRuneBoard({ ...createRuneBoard(), inventory, levels, layouts: [layout] }, runeBoardContext(character));
}

/** 角色有符文盤時，把配點換成符文盤還原的結果，其餘欄位不變。沒有符文盤則原樣回傳。 */
export function withRuneBoardTalents<T extends CharacterV1>(character: T): T {
  const board = characterRuneBoard(character);
  return board ? { ...character, talents: boardTalentAllocations(board) } : character;
}

/**
 * 通用增幅符文依標籤換算成各技能的加算增傷。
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

/** 可放上盤面的符文：已持有的符文，加上角色職業線的全部職業符文（原天賦轉成，免費可用，1 級起）。 */
export function availableRuneIds(state: RuneBoardState, character: CharacterV1): readonly string[] {
  const lineage = boardLineage(character);
  const own = Object.keys(state.inventory).filter((id) => state.inventory[id] > 0);
  const lineageRunes = Object.values(BOARD_RUNES).filter((rune) => rune.kind === 'class' && canUseRune(rune, lineage)).map((rune) => rune.id);
  return [...new Set([...own, ...lineageRunes])];
}

/** 職業線上的職業符文視為已學會：使用前先補進庫存，已持有則原樣回傳。 */
export function ownRune(state: RuneBoardState, id: string): RuneBoardState {
  return (state.inventory[id] ?? 0) > 0 ? state : addRune(state, id);
}
