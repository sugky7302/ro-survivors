import type { CharacterLook } from '@entities/character';
import type { JobId } from '@entities/job';
import { getCreationClothRows, getDyeDefinitions, getHairStyleIds } from '@shared/lib/assets';
import type { AssetManifest } from '@shared/lib/assets';

import { draftClothRows, resolveDraftLook } from './creation';
export { generateDraftName } from './creation';

/** 在素材載入前提供初始髮型。 */
export function hairChoices(
  manifest: AssetManifest | null,
  gender: CharacterLook['gender'],
): readonly number[] {
  const choices = manifest ? getHairStyleIds(manifest, gender) : [];
  return choices.length ? choices : [1];
}

/** 列出所選髮型可使用的調色盤序號。 */
export function hairColors(manifest: AssetManifest | null, look: CharacterLook): readonly number[] {
  const count = manifest?.characters.heads[look.gender]?.[String(look.hair)]?.palettes ?? 1;
  return Array.from({ length: Math.max(1, count) }, (_, index) => index);
}

/** 依原作染色名稱或舊版編號取得創角用的服裝調色盤。 */
export function clothChoices(
  manifest: AssetManifest | null,
  job: JobId,
  gender: CharacterLook['gender'],
  unlocked: readonly (number | string)[],
): readonly number[] {
  if (!manifest) return [0];
  return draftClothRows(getCreationClothRows(manifest, job, gender), getDyeDefinitions(manifest), unlocked);
}

/** 將創角外觀限制在角色目前可用的髮型與染色。 */
export function normalizeDraftLook(
  look: CharacterLook,
  manifest: AssetManifest | null,
  job: JobId,
  dyes: readonly (number | string)[],
): CharacterLook {
  return resolveDraftLook(
    look, hairChoices(manifest, look.gender),
    (hair) => manifest?.characters.heads[look.gender]?.[String(hair)]?.palettes ?? 1,
    clothChoices(manifest, job, look.gender, dyes),
  );
}
