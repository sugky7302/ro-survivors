/**
 * 選關視窗輔助純規則：跨角色故事跳過資格檢查與本機跳過執行。
 */

import type { Character } from '../../characters/character.types';
import { canSkipStory, isSkippableStoryId } from './story-skip.rules';

/** 判定帳號內其他角色是否已通關該劇情，使目前角色可跳過故事 */
export function canSkipStageStory(
  storyId: string | undefined,
  character: Character,
  otherCharacters: readonly Pick<Character, 'id' | 'stagesCleared' | 'promotion' | 'glastRescued'>[],
): boolean {
  if (!storyId) return false;
  if (isSkippableStoryId(storyId)) return canSkipStory([character, ...otherCharacters], character.id, storyId);
  /** 依舊存檔中其他故事識別碼查詢通關狀態。 */
  const cleared = (entry: Pick<Character, 'stagesCleared' | 'promotion'>) =>
    entry.stagesCleared?.includes(storyId);
  if (character.id === 'dev' || cleared(character)) return false;
  return otherCharacters.some((other) => other.id !== character.id && other.id !== 'dev' && cleared(other));
}

/** 本機執行跳過故事：將 storyId 標記於目前角色 stagesCleared（不給予 EXP） */
export function applySkipStageStory(character: Character, storyId: string): Character {
  const cleared = character.stagesCleared ?? [];
  if (cleared.includes(storyId)) return character;
  return {
    ...character,
    ...(storyId === 'glast_rescue' && { glastRescued: true }),
    stagesCleared: [...cleared, storyId],
  };
}
