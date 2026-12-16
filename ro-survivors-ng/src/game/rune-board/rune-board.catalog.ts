import { TALENT_CATALOG } from '../talents/talents.catalog';
import type { TalentNodeDefinition } from '../talents/talents.schema';
import { BASIC_STAT_KEYS, BoardRuneKind, BoardRuneModule } from './rune-board.constants';
import type { BoardRuneDef } from './rune-board.types';

/** 通用增幅符文。以標籤為條件，所有職業共用。 */
const GENERIC_RUNES: readonly BoardRuneDef[] = [
  { id: 'g.amp.projectile', nameKey: 'character.runeBoard.rune.gAmpProjectile', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, tag: 'projectile', ampPct: 8 },
  { id: 'g.amp.fire', nameKey: 'character.runeBoard.rune.gAmpFire', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, tag: 'fire', ampPct: 8 },
  { id: 'g.amp.poison', nameKey: 'character.runeBoard.rune.gAmpPoison', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, tag: 'poison', ampPct: 15 },
  { id: 'g.amp.melee', nameKey: 'character.runeBoard.rune.gAmpMelee', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, tag: 'melee', ampPct: 8 },
];

/** 稀有通用符文。增幅比一般高，只由關卡首領掉落。 */
const RARE_RUNES: readonly BoardRuneDef[] = [
  { id: 'g.rare.projectile', nameKey: 'character.runeBoard.rune.gRareProjectile', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, tag: 'projectile', ampPct: 20, rare: true },
  { id: 'g.rare.fire', nameKey: 'character.runeBoard.rune.gRareFire', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, tag: 'fire', ampPct: 20, rare: true },
  { id: 'g.rare.poison', nameKey: 'character.runeBoard.rune.gRarePoison', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, tag: 'poison', ampPct: 20, rare: true },
  { id: 'g.rare.melee', nameKey: 'character.runeBoard.rune.gRareMelee', kind: BoardRuneKind.Generic, module: BoardRuneModule.Amp, tag: 'melee', ampPct: 20, rare: true },
];

/** 天賦符文識別碼前綴。 */
export const TALENT_RUNE_PREFIX = 't.';

/** 純基本屬性加成的天賦（只有數值欄位、全屬基本屬性）。這類節點不轉成符文。 */
export function isBasicStatTalent(node: TalentNodeDefinition): boolean {
  if (node.mod || node.start || node.extKeys?.length) return false;
  const keys = [...Object.keys(node.statPerRank ?? {}), ...(node.statByRank ?? []).flatMap((rank) => Object.keys(rank))];
  return keys.length > 0 && keys.every((key) => BASIC_STAT_KEYS.has(key));
}

/** 把一個天賦節點轉成符文資料。流派沿用原分支，指名技能取節點的技能。 */
export function talentToRune(node: TalentNodeDefinition): BoardRuneDef {
  const skill = node.mod?.skill ?? node.start?.skill;
  const mechanic = Boolean(node.extKeys?.length || node.start || !(node.mod || node.statPerRank || node.statByRank));
  return {
    id: `${TALENT_RUNE_PREFIX}${node.id}`,
    nameKey: node.nameKey,
    kind: BoardRuneKind.Class,
    module: mechanic ? BoardRuneModule.Trigger : BoardRuneModule.Amp,
    jobs: [node.job],
    school: `${node.job}.${node.branch}`,
    ...(skill && { skill }),
    talentId: node.id,
    maxRank: node.maxRank,
  };
}

/** 符文目錄：通用與稀有符文，加上所有職業原天賦節點轉成的職業符文（純基本屬性加成不轉換）。 */
export const BOARD_RUNES: Readonly<Record<string, BoardRuneDef>> = Object.fromEntries(
  [...GENERIC_RUNES, ...RARE_RUNES, ...Object.values(TALENT_CATALOG).filter((node) => !isBasicStatTalent(node)).map(talentToRune)]
    .map((rune) => [rune.id, rune]),
);
