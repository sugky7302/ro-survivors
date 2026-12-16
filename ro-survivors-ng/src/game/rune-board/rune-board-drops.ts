import type { CharacterV1 } from '../characters/character.types';
import { BOARD_RUNES } from './rune-board.catalog';
import { MAX_REWARDED_RUNS, RARE_RUNE_DROP_CHANCE } from './rune-board.constants';
import { addRune } from './rune-board.rules';
import { characterRuneBoard } from './rune-board-character';

/** 稀有符文清單，固定順序以便以結算識別碼抽選。 */
const RARE_IDS: readonly string[] = Object.values(BOARD_RUNES).filter((rune) => rune.rare).map((rune) => rune.id);

/** 用結算識別碼產生固定分位。相同結算重試時取得同一結果。 */
function unit(id: string, seed: number): number {
  let hash = seed;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 0x100000000;
}

/** 決定這次結算是否掉出稀有符文，以及是哪一顆。未擊敗最終首領時一律沒有。 */
export function rareRuneDrop(settleId: string, defeatedFinalBoss: boolean): string | undefined {
  if (!settleId || !defeatedFinalBoss || !RARE_IDS.length) return undefined;
  if (unit(settleId, 2166136261) >= RARE_RUNE_DROP_CHANCE) return undefined;
  return RARE_IDS[Math.floor(unit(settleId, 3335557771) * RARE_IDS.length)];
}

/**
 * 稀有符文拾取後直接進角色符文盤庫存。
 * 只處理已建立符文盤的角色；同一結算只發一次。回傳新的角色資料，沒有變動時回傳原物件。
 */
export function grantRareRune<T extends CharacterV1>(character: T, settleId: string, defeatedFinalBoss: boolean): T {
  const board = characterRuneBoard(character);
  const rune = rareRuneDrop(settleId, defeatedFinalBoss);
  if (!board || !rune || board.rewardedRuns?.includes(settleId)) return character;
  const next = addRune(board, rune);
  return {
    ...character,
    runeBoard: { ...next, rewardedRuns: [...(board.rewardedRuns ?? []), settleId].slice(-MAX_REWARDED_RUNS) },
  };
}
