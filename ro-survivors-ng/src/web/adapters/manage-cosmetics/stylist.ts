import type { CharacterLook, CharacterV1 } from '@game/characters';
import { stylistDyeOptions, validateStylistLook } from '@game/inventory';
import {
  getCreationClothRows, getDyeDefinitions, getHairStyleIds, personalCosmeticPart,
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
  return stylistDyeOptions(basic, dyes, character.look.cloth, unlocked, bestTowerFloor).map(({ row, dye, locked, reason }) => {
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
  const preferred = characterBodyKey(character);
  const body = manifest.characters.bodies[preferred]?.[look.gender] ? preferred : 'swordsman';
  return validateStylistLook(
    character.look, look, getHairStyleIds(manifest, look.gender),
    manifest.characters.heads[look.gender]?.[look.hair]?.palettes ?? 1,
    (kind, id) => personalCosmeticPart(manifest, kind, look.gender, body, id)?.palettes,
    (cloth) => stylistDyes(manifest, character, unlocked, bestTowerFloor).some(({ row, locked }) => row === cloth && !locked),
  );
}
