/**
 * 角色紙娃娃裝備路徑解析與素材載入。
 */
import { WeaponType } from '@game/characters';
import { DEFAULT_ASSET_BASE } from './asset-url';
import type { AssetManifest } from './manifest.types';
import type { CharacterGender } from './manifest.types';
import { personalCosmeticPart } from './personal-appearance';
import { loadSpriteAsset } from './palette-swapper';
import type { SpriteAsset } from '@renderer';
import type {
  PaperdollEquipmentLook, PaperdollEquipmentPaths, PaperdollEquipmentAssets,
} from '@renderer';
export type {
  PaperdollEquipmentLook, PaperdollEquipmentPaths, PaperdollEquipmentAssets, PaperdollLayer,
} from '@renderer';

/** 雙持武器組合鍵的固定排序（來源：soul_linker-JI7_ZzFw.js 的 fw）。 */
const DUAL_WEAPON_ORDER: readonly WeaponType[] = [WeaponType.Dagger, WeaponType.Sword, WeaponType.Axe];

/** 從 manifest 解析單一裝備部件的 JSON 相對路徑。 */
export function resolveEquipmentPartPath(
  manifest: AssetManifest,
  role: 'head' | 'weapon' | 'shield',
  bodyKey: string,
  gender: CharacterGender,
  itemId: number,
  weaponTypes?: Readonly<Record<string, WeaponType>>,
): string | undefined {
  if (role === 'head') {
    return manifest.equipment.headgear[String(itemId)]?.[gender];
  }
  const table = role === 'weapon' ? manifest.equipment.weapons : manifest.equipment.shields;
  const group = table[bodyKey]?.[gender];
  if (!group) return undefined;
  const direct = group[String(itemId)];
  if (direct) return direct;
  if (role !== 'weapon' || !weaponTypes) return undefined;

  const targetType = weaponTypes[String(itemId)];
  if (!targetType) return undefined;
  return Object.entries(group).find(([otherId]) => weaponTypes[otherId] === targetType)?.[1];
}

/** 依角色裝備與手推車設定，從 manifest 解析所有紙娃娃部件路徑。 */
export function resolveEquipmentSpritePaths(
  manifest: AssetManifest,
  look: PaperdollEquipmentLook,
): PaperdollEquipmentPaths {
  const { bodyKey, gender, weaponTypes } = look;

  let weapon = look.weapon
    ? resolveEquipmentPartPath(manifest, 'weapon', bodyKey, gender, look.weapon, weaponTypes)
    : undefined;

  if (look.weapon && look.offhand && weaponTypes) {
    const mainType = weaponTypes[String(look.weapon)];
    const offType = weaponTypes[String(look.offhand)];
    if (mainType && offType) {
      const pairKey = [mainType, offType]
        .sort((left, right) => DUAL_WEAPON_ORDER.indexOf(left) - DUAL_WEAPON_ORDER.indexOf(right))
        .join('_');
      weapon = manifest.equipment.dual[bodyKey]?.[gender]?.[pairKey] ?? weapon;
    }
  }

  const shield = look.shield
    ? resolveEquipmentPartPath(manifest, 'shield', bodyKey, gender, look.shield)
    : undefined;

  const headgear = [look.headLow, look.headMid, look.headTop]
    .filter((id): id is number => typeof id === 'number' && id > 0)
    .map((id) => resolveEquipmentPartPath(manifest, 'head', bodyKey, gender, id))
    .filter((path): path is string => typeof path === 'string');

  const cart =
    typeof look.cart === 'number' && look.cart >= 0 && look.cart < manifest.carts.length
      ? manifest.carts[look.cart]
      : undefined;

  const personalHeadwear = personalCosmeticPart(manifest, 'headwear', gender, bodyKey, look.personal?.headwear)?.json;
  const robe = personalCosmeticPart(manifest, 'robe', gender, bodyKey, look.personal?.robe)?.json;
  return {
    weapon, shield, headgear, cart,
    ...(personalHeadwear && { personalHeadwear }),
    ...(robe && { robe }),
  };
}

/** 依武器類型與動作可用性決定攻擊動畫名稱。 */
export function selectEquipmentAttackAction(
  equipment: PaperdollEquipmentAssets | undefined,
): string {
  if (!equipment?.weapon) return 'attack';
  const weaponData = equipment.weapon.data;
  const isSpear = equipment.weaponType === WeaponType.Spear || equipment.weaponType === WeaponType.TwoHandSpear;
  const choices: readonly [string, string] = isSpear
    ? ['attack3', 'attack2']
    : ['attack2', 'attack3'];

  /** 排除只含透明佔位影格的動作，讓其他可見動作接替。 */
  const hasVisibleFrame = (actionName: string): boolean => {
    const action = weaponData.actions[actionName];
    if (!action) return false;
    return action.dirs.some((dirSequence) =>
      dirSequence.some((entry) => {
        const frameIndex = Array.isArray(entry) ? entry[0] : entry;
        const frame = typeof frameIndex === 'number' ? weaponData.frames[frameIndex] : undefined;
        return !!frame && (frame[2] ?? 0) * (frame[3] ?? 0) > 16;
      }),
    );
  };

  return hasVisibleFrame(choices[0]) || !hasVisibleFrame(choices[1]) ? choices[0] : choices[1];
}

/** 批次載入指定角色外觀對應的裝備與手推車精靈資源。 */
export async function loadPaperdollEquipment(
  manifest: AssetManifest,
  look: PaperdollEquipmentLook,
  base: string = DEFAULT_ASSET_BASE,
): Promise<PaperdollEquipmentAssets> {
  const paths = resolveEquipmentSpritePaths(manifest, look);
  const loadOptional = (path: string | undefined): Promise<SpriteAsset | undefined> =>
    path ? loadSpriteAsset(path, 0, base) : Promise.resolve(undefined);

  /** 圖層載入失敗時，保留原裝備的頭飾。 */
  async function loadHeadgear(): Promise<SpriteAsset[]> {
    const imported = await loadOptional(paths.personalHeadwear).catch(() => undefined);
    return imported ? [imported] : Promise.all(paths.headgear.map((path) => loadSpriteAsset(path, 0, base)));
  }
  const [weapon, shield, cart, robe, headgear] = await Promise.all([
    loadOptional(paths.weapon),
    loadOptional(paths.shield),
    loadOptional(paths.cart),
    loadOptional(paths.robe).catch(() => undefined),
    loadHeadgear(),
  ]);

  const weaponType =
    look.weapon && look.weaponTypes ? look.weaponTypes[String(look.weapon)] : undefined;

  return { weapon, shield, cart, headgear, weaponType, ...(robe && { robe }) };
}
