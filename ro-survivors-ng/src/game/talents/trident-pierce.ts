import type { TalentNodeDefinition } from './talents.schema';

/** 三叉連刺只在局內強化已習得的連刺，不占用角色的永久配點。 */
export const TRIDENT_PIERCE = {
  id: 'knight.1.trident_pierce',
  job: 'knight',
  branch: 1,
  row: 4,
  col: 5,
  maxRank: 1,
  icon: 'trident_pierce',
  nameKey: 'talent.tridentPierce.name',
  descriptionKeys: ['talent.tridentPierce.description'],
} as const satisfies TalentNodeDefinition;
