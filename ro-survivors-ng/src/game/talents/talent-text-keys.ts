import type { TalentBranchDefinition } from './talent-branches.schema';
import type { TalentNodeDefinition } from './talents.schema';

/** 取得天賦的顯示名稱 key。 */
export function talentNameKey(node: TalentNodeDefinition): string {
  return node.nameKey;
}

/** 將等級限制在已有說明的範圍內，預設使用第一級說明。 */
export function talentDescriptionKey(node: TalentNodeDefinition, rank = 1): string {
  const index = Math.max(0, Math.min(node.descriptionKeys.length - 1, Math.trunc(rank) - 1));
  return node.descriptionKeys[index] ?? '';
}

/** 純授予技能的舊節點改為強化已學技能，局外說明與升級手牌須一致。 */
export function talentCardText(node: TalentNodeDefinition): string {
  return node.learn && !node.mod ? 'talent.pool.level' : talentDescriptionKey(node);
}

/** 取得職業分支的顯示名稱或說明 key。分支本身已包含職業語境。 */
export function talentBranchKey(
  _job: string,
  branch: TalentBranchDefinition,
  field: 'name' | 'description',
): string {
  return field === 'name' ? branch.nameKey : branch.descKey ?? '';
}
