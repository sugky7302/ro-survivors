import { localeKeySegment } from '@shared/lib/i18n';
import type { TalentBranchDefinition, TalentNodeDefinition } from './types';

/** 取得天賦顯示名稱與說明使用的共同 key 前綴。 */
function talentNodeKey(node: TalentNodeDefinition): string {
  return `talent.${localeKeySegment(node.id.replaceAll('.', '_'))}`;
}

/** 取得天賦名稱。 */
export function talentNameKey(node: TalentNodeDefinition): string {
  return `${talentNodeKey(node)}.name`;
}

/** 依可用說明數量限制等級，並取得該等級的說明 key。 */
export function talentDescriptionKey(node: TalentNodeDefinition, rank: number): string {
  if (!node.descriptions.length) return '';
  const index = Math.max(0, Math.min(node.descriptions.length - 1, Math.trunc(rank) - 1));
  return `${talentNodeKey(node)}.description.${index + 1}`;
}

/** 取得職業分支的名稱或說明 key。 */
export function talentBranchKey(
  job: string,
  branch: Pick<TalentBranchDefinition, 'index'>,
  field: 'name' | 'description',
): string {
  return `talent.${localeKeySegment(job)}Branch${branch.index}.${field}`;
}
