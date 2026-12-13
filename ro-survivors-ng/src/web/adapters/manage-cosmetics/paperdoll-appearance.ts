import { getJob, isJobId, JobId } from '@game/jobs';
import type { GearInstance } from '@game/inventory';
import type { CharacterV1 } from '@game/characters';
import { applyCosmeticAppearance, type CosmeticSlot, type WornCosmetics } from '@game/inventory';
import { getEquipmentById } from '@game/equipment';
import { GearSlotKind } from '@game/items';
import { resolveEquipmentPartPath, type AssetManifest } from '@web/adapters/assets';
import { type PaperdollEquipmentAssets, type PaperdollEquipmentLook } from '@renderer';

/**
 * 回傳紙娃娃身體素材鍵。騎士與十字軍點出第 0 列坐騎天賦後改用大嘴鳥身體，
 * 廣場、戰鬥、選角與造型預覽都共用這個鍵（原作 `Cn`／`cC`）。
 */
export function characterBodyKey(character: CharacterV1): string {
  const job = character.promotion ?? (character.job === 'novice' ? JobId.Swordsman : character.job);
  return isPecoMounted(character, job) ? `${job}_peco` : job;
}

/**
 * 判斷角色是否已騎上大嘴鳥：職業本身有坐騎，且已點該職業的第 0 列 p0 天賦。
 * 天賦識別碼依原作以 `${job}.0.p0` 組成，舊存檔的 promotion 角色沿用二轉識別碼。
 */
function isPecoMounted(character: CharacterV1, job: string): boolean {
  if (!isJobId(job) || getJob(job)?.mount !== 'peco') return false;
  return (character.talents?.[`${job}.0.p0`] ?? 0) > 0;
}

/** 為選取的職業及體型組合裝備、收藏和本機外觀。 */
export function buildPaperdollLook(
  manifest: AssetManifest,
  character: CharacterV1,
  inventory: readonly GearInstance[],
  worn: WornCosmetics,
): PaperdollEquipmentLook {
  const { gender } = character.look;
  const preferred = characterBodyKey(character);
  const bodyKey = manifest.characters.bodies[preferred]?.[gender] ? preferred : 'swordsman';
  const gearId = (slot: string): number | undefined =>
    inventory.find(({ uid }) => uid === character.equipped?.[slot])?.itemId;
  const weapon = gearId('weapon');
  const secondary = gearId('shield');
  const offhand =
    gearId('offhand') ??
    (secondary && getEquipmentById(secondary)?.slot === GearSlotKind.Weapon ? secondary : undefined);
  const shield = secondary === offhand ? undefined : secondary;
  const type = weapon ? getEquipmentById(weapon)?.wtype : undefined;
  const hasSprite = (slot: CosmeticSlot, id: number) =>
    !!resolveEquipmentPartPath(
      manifest,
      slot === 'weapon' || slot === 'shield' ? slot : 'head',
      bodyKey,
      gender,
      id,
    );
  const appearance = applyCosmeticAppearance(
    {
      headTop: gearId('head_top'),
      headMid: gearId('head_mid'),
      headLow: gearId('head_low'),
      weapon,
      weaponType: type,
      offhand,
      shield,
    },
    worn,
    hasSprite,
  );
  const weaponTypes = Object.fromEntries(
    Object.keys(manifest.equipment.weapons[bodyKey]?.[gender] ?? {}).flatMap((id) => {
      const wtype = getEquipmentById(Number(id))?.wtype;
      return wtype ? [[id, wtype]] : [];
    }),
  );
  for (const id of [appearance.weapon, appearance.offhand]) {
    const wtype = id && getEquipmentById(id)?.wtype;
    if (id && wtype) weaponTypes[id] = wtype;
  }
  return {
    ...appearance, bodyKey, gender, weaponTypes,
    ...(character.look.personal && { personal: character.look.personal }),
  };
}

// 來源：build/main-B5fPZH1M.js 的 U3()。武器與盾牌的 idle 影格為透明。
/** 依裝備推導預覽時的角色姿勢。 */
export function previewPose(
  equipment?: Pick<PaperdollEquipmentAssets, 'weapon' | 'shield'>,
): 'ready' | 'walk' {
  return equipment?.weapon || equipment?.shield ? 'ready' : 'walk';
}
