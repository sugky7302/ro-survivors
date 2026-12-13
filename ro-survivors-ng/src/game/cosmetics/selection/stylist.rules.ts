import type { CharacterLook } from '../../characters/character.types';
import type { PersonalCosmeticSelection } from '../personal-selection.types';
import { TOWER_DYE_REWARDS } from '../tower-dyes.catalog';

/** 造型規則使用的染色資料，不包含材質或素材位置。 */
export interface StylistDye {
  readonly id: number;
  readonly name: string;
  readonly row: number;
  readonly creation?: boolean;
}

/** 可從個人素材替換的外觀部位。 */
type PartKind = Exclude<keyof PersonalCosmeticSelection, 'hairColor'>;

// 來源：build/main-B5fPZH1M.js 的 Av、Dg、g9()、e3()、Lv()，以及原作 manifest.characters.dyes。
const SPECIAL_DYE_SPECS: ReadonlyArray<readonly [string, string]> = [
  ['Blood Savage', ''],
  ['Bronze Sentry', ''],
  ['Black Guard', ''],
  ['Shadow', 'npc.stylist.festivalUnlock'],
];

/** 固定特殊染色在選單的相對位置。 */
function specialDyeOrder(name: string): number {
  const index = SPECIAL_DYE_SPECS.findIndex(([key]) => key === name);
  return index < 0 ? SPECIAL_DYE_SPECS.length : index;
}

/** 回傳染色的關卡條件說明。 */
function resolveLockReason(
  dyeName: string | undefined,
): { readonly key: string; readonly args?: Readonly<Record<string, number>> } {
  const towerReward = TOWER_DYE_REWARDS.find(({ name }) => name === dyeName);
  if (towerReward) {
    return { key: 'npc.stylist.towerUnlock', args: { n: towerReward.floor } };
  }
  const spec = dyeName ? SPECIAL_DYE_SPECS.find(([key]) => key === dyeName)?.[1] : undefined;
  return { key: spec || 'npc.stylist.specialDye' };
}

/** 依帳號解鎖、塔樓進度和目前衣色決定可套用的染色，保留舊存檔現用的選項。 */
export function stylistDyeOptions<T extends StylistDye>(
  basic: readonly number[], dyes: readonly T[], cloth: number,
  unlocked: readonly (number | string)[], bestTowerFloor: number,
) {
  const specialRows = dyes
    .filter((dye) => !dye.creation && !basic.includes(dye.row))
    .sort((left, right) => specialDyeOrder(left.name) - specialDyeOrder(right.name))
    .map((dye) => dye.row);
  const orderedRows = [...new Set([...basic, ...specialRows, cloth])];

  return orderedRows.map((row) => {
    const dye = dyes.find((entry) => entry.row === row);
    const unlockedByRecord = dye && (unlocked.includes(dye.id) || unlocked.includes(dye.name));
    const unlockedByTower = TOWER_DYE_REWARDS.some(({ name, floor }) => name === dye?.name && bestTowerFloor >= floor);
    const locked =
      !basic.includes(row) &&
      row !== cloth &&
      !unlockedByRecord &&
      !unlockedByTower;
    const reason = locked ? resolveLockReason(dye?.name) : undefined;
    return { row, dye, locked, reason };
  });
}

/** 驗證新選擇的部件和調色盤。舊存檔仍可保留已移除的個人部件。 */
export function validateStylistLook(
  current: CharacterLook, look: CharacterLook, styles: readonly number[], paletteCount: number,
  partPalettes: (kind: PartKind, id: string | undefined) => number | undefined,
  clothAllowed: (row: number) => boolean,
): boolean {
  if (look.gender !== current.gender || !styles.includes(look.hair)) return false;
  const personal = look.personal;
  const kinds: readonly PartKind[] = ['outfit', 'hair', 'headwear', 'robe'];
  for (const kind of kinds) {
    const id = personal?.[kind];
    if (id && id !== current.personal?.[kind] && partPalettes(kind, id) === undefined) return false;
  }
  const hairPalettes = partPalettes('hair', personal?.hair);
  const personalColor = personal?.hairColor ?? 0;
  return Number.isInteger(personalColor) && personalColor >= 0 &&
    (hairPalettes === undefined || personalColor < hairPalettes) &&
    Number.isInteger(look.hairColor) && look.hairColor >= 0 && look.hairColor < paletteCount &&
    clothAllowed(look.cloth);
}
