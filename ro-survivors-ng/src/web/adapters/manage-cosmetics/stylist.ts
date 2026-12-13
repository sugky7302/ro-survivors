import type { CharacterLook, CharacterV1 } from '@game/characters';
import { TOWER_DYE_REWARDS } from '@game/inventory';
import {
  getCreationClothRows, getDyeDefinitions, getHairStyleIds, personalCosmeticPart,
  type PersonalCosmeticKind,
} from '@web/adapters/assets';
import type { AssetManifest } from '@web/adapters/assets';
import { characterBodyKey } from './paperdoll-appearance';

/** 描述造型預覽可使用的染色選項。 */
export interface DyeChoice {
  readonly row: number;
  readonly label: string;
  readonly labelKey?: string;
  readonly color?: string;
  readonly locked: boolean;
  readonly lockReasonKey?: string;
  readonly lockReasonArgs?: Readonly<Record<string, number>>;
}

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

/** 正式素材清單內可翻譯的染色 ID。 */
const localizedDyes = new Set([11, 14, 18, 21, 23, 31, 32, 33]);

/** 為已登記的染色選擇翻譯 key。 */
function dyeNameKey(id: number): string | undefined {
  return localizedDyes.has(id) ? `npc.stylist.dye.${id}` : undefined;
}

/** 依已保存的染色與最高通過樓層列出可使用的服裝調色盤。 */
export function stylistDyes(
  manifest: AssetManifest,
  character: CharacterV1,
  unlocked: readonly (number | string)[],
  bestTowerFloor: number,
): readonly DyeChoice[] {
  const basic = getCreationClothRows(manifest, characterBodyKey(character), character.look.gender);
  const dyes = getDyeDefinitions(manifest);
  const specialRows = dyes
    .filter((dye) => !dye.creation && !basic.includes(dye.row))
    .sort((left, right) => specialDyeOrder(left.name) - specialDyeOrder(right.name))
    .map((dye) => dye.row);
  const orderedRows = [...new Set([...basic, ...specialRows, character.look.cloth])];

  return orderedRows.map((row) => {
    const dye = dyes.find((entry) => entry.row === row);
    const unlockedByRecord = dye && (unlocked.includes(dye.id) || unlocked.includes(dye.name));
    const unlockedByTower = TOWER_DYE_REWARDS.some(({ name, floor }) => name === dye?.name && bestTowerFloor >= floor);
    const locked =
      !basic.includes(row) &&
      row !== character.look.cloth &&
      !unlockedByRecord &&
      !unlockedByTower;
    const reason = locked ? resolveLockReason(dye?.name) : undefined;
    return {
      row,
      label: dye?.name ?? '',
      labelKey: row === 0 ? 'npc.stylist.original' : dye ? dyeNameKey(dye.id) : 'npc.stylist.color',
      color: dye ? `rgb(${dye.rgb.join(' ')})` : undefined,
      locked,
      lockReasonKey: reason?.key,
      lockReasonArgs: reason?.args,
    };
  });
}

/** 驗證可套用的原造型與新增的個人選項。 */
export function isStylistLookAllowed(
  manifest: AssetManifest,
  character: CharacterV1,
  look: CharacterLook,
  unlocked: readonly (number | string)[],
  bestTowerFloor: number,
): boolean {
  if (
    look.gender !== character.look.gender ||
    !getHairStyleIds(manifest, look.gender).includes(look.hair)
  )
    return false;
  const preferred = characterBodyKey(character);
  const bodyKey = manifest.characters.bodies[preferred]?.[look.gender] ? preferred : 'swordsman';
  const personal = look.personal;
  const kinds: readonly PersonalCosmeticKind[] = ['outfit', 'hair', 'headwear', 'robe'];
  for (const kind of kinds) {
    const id = personal?.[kind];
    if (id && id !== character.look.personal?.[kind] &&
        !personalCosmeticPart(manifest, kind, look.gender, bodyKey, id)) return false;
  }
  const importedHair = personalCosmeticPart(manifest, 'hair', look.gender, bodyKey, personal?.hair);
  const personalHairColor = personal?.hairColor ?? 0;
  if (!Number.isInteger(personalHairColor) || personalHairColor < 0 ||
      (importedHair && personalHairColor >= importedHair.palettes)) return false;
  const paletteCount = manifest.characters.heads[look.gender]?.[look.hair]?.palettes ?? 1;
  return (
    Number.isInteger(look.hairColor) &&
    look.hairColor >= 0 &&
    look.hairColor < paletteCount &&
    stylistDyes(manifest, character, unlocked, bestTowerFloor).some(
      ({ row, locked }) => row === look.cloth && !locked,
    )
  );
}
