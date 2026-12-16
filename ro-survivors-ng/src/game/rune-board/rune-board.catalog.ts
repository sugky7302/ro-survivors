import { TALENT_CATALOG } from '../talents/talents.catalog';
import type { TalentNodeDefinition } from '../talents/talents.schema';
import { BASIC_STAT_KEYS, BoardRuneKind, BoardRuneModule } from './rune-board.constants';
import type { BoardRuneDef } from './rune-board.types';

/** 通用符文。以標籤為條件，所有職業共用。 */
const GENERIC_RUNES: readonly BoardRuneDef[] = [
  { id: 'g.amp.projectile', nameKey: 'character.runeBoard.rune.gAmpProjectile', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, cost: 1, tag: 'projectile', ampPct: 8 },
  { id: 'g.amp.fire', nameKey: 'character.runeBoard.rune.gAmpFire', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, cost: 1, tag: 'fire', ampPct: 8 },
  { id: 'g.amp.poison', nameKey: 'character.runeBoard.rune.gAmpPoison', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, cost: 2, tag: 'poison', ampPct: 15 },
  { id: 'g.amp.melee', nameKey: 'character.runeBoard.rune.gAmpMelee', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, cost: 1, tag: 'melee', ampPct: 8 },
  { id: 'g.thr.projectile5', nameKey: 'character.runeBoard.rune.gThrProjectile5', kind: BoardRuneKind.Generic, module: BoardRuneModule.Threshold, cost: 3, tag: 'projectile', thresholdLevel: 5, effectId: 'projectile+1' },
  { id: 'g.thr.area5', nameKey: 'character.runeBoard.rune.gThrArea5', kind: BoardRuneKind.Generic, module: BoardRuneModule.Threshold, cost: 2, tag: 'area', thresholdLevel: 5, effectId: 'area+15' },
];

/** 稀有通用符文。增幅比一般高，只由關卡首領掉落。 */
const RARE_RUNES: readonly BoardRuneDef[] = [
  { id: 'g.rare.projectile', nameKey: 'character.runeBoard.rune.gRareProjectile', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, cost: 2, tag: 'projectile', ampPct: 20, rare: true },
  { id: 'g.rare.fire', nameKey: 'character.runeBoard.rune.gRareFire', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, cost: 2, tag: 'fire', ampPct: 20, rare: true },
  { id: 'g.rare.poison', nameKey: 'character.runeBoard.rune.gRarePoison', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, cost: 2, tag: 'poison', ampPct: 20, rare: true },
  { id: 'g.rare.melee', nameKey: 'character.runeBoard.rune.gRareMelee', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, cost: 2, tag: 'melee', ampPct: 20, rare: true },
];

/** 天賦符文識別碼前綴。 */
export const TALENT_RUNE_PREFIX = 't.';

/**
 * 由原天賦節點推導模組與費用，費用與效果強度成正比：
 * 純數值或技能加成為增幅（1～2），習得技能或空節點為門檻（2～3），特殊機制為觸發（3～4）。
 */
export function talentRuneShape(node: TalentNodeDefinition): { module: BoardRuneModule; cost: number } {
  if (node.extKeys?.length) return { module: BoardRuneModule.Trigger, cost: node.row >= 7 ? 4 : 3 };
  if (node.start) return { module: BoardRuneModule.Threshold, cost: node.row >= 5 ? 3 : 2 };
  if (node.mod || node.statPerRank || node.statByRank) {
    return { module: BoardRuneModule.Amp, cost: node.maxRank >= 5 || node.row >= 6 ? 2 : 1 };
  }
  return { module: BoardRuneModule.Threshold, cost: 2 };
}

/** 純基本屬性加成的天賦（只有數值欄位、全屬基本屬性）。這類節點不轉成符文。 */
export function isBasicStatTalent(node: TalentNodeDefinition): boolean {
  if (node.mod || node.start || node.extKeys?.length) return false;
  const keys = [...Object.keys(node.statPerRank ?? {}), ...(node.statByRank ?? []).flatMap((rank) => Object.keys(rank))];
  return keys.length > 0 && keys.every((key) => BASIC_STAT_KEYS.has(key));
}

/** 把一個天賦節點轉成符文。流派沿用原分支，指名技能取節點的技能。 */
export function talentToRune(node: TalentNodeDefinition): BoardRuneDef {
  const skill = node.mod?.skill ?? node.start?.skill;
  return {
    id: `${TALENT_RUNE_PREFIX}${node.id}`,
    nameKey: node.nameKey,
    kind: BoardRuneKind.Class,
    ...talentRuneShape(node),
    jobs: [node.job],
    school: `${node.job}.${node.branch}`,
    ...(skill && { skill }),
    talentId: node.id,
    maxRank: node.maxRank,
  };
}

/**
 * 符文盤目錄：通用符文加上所有職業原天賦節點轉成的職業符文。
 * 純基本屬性加成（護甲、減傷、暴擊、冷卻等）不轉換。職業符文可由該職業及其轉職線使用。
 */
export const BOARD_RUNES: Readonly<Record<string, BoardRuneDef>> = Object.fromEntries(
  [...GENERIC_RUNES, ...RARE_RUNES, ...Object.values(TALENT_CATALOG).filter((node) => !isBasicStatTalent(node)).map(talentToRune)].map((rune) => [rune.id, rune]),
);

