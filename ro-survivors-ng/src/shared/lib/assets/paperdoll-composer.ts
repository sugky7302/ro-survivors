/**
 * 角色紙娃娃裝備路徑解析與圖層合成純規則。
 * 來源：build/soul_linker-JI7_ZzFw.js（fw=["단검","검","도끼"]、equipment / carts 結構）、
 * 參考 my-ro-survivors/src/shared/lib/sprite-assets/equipment-sprites.ts 與 sprite-composition.ts。
 */
import { DEFAULT_ASSET_BASE } from './asset-url';
import type { AssetManifest, CharacterGender, PersonalCosmeticSelection } from './manifest.types';
import { isFixedPaperdollCombatPose } from './paperdoll-animation';
import { personalCosmeticPart } from './personal-appearance';
import {
  loadSpriteAsset,
  type SpriteAsset,
  type SpriteData,
} from './palette-swapper';

/** 雙持武器組合鍵的固定排序（來源：soul_linker-JI7_ZzFw.js 的 fw）。 */
const DUAL_WEAPON_ORDER = ['단검', '검', '도끼'] as const;

export interface PaperdollEquipmentLook {
  readonly bodyKey: string;
  readonly gender: CharacterGender;
  readonly headTop?: number;
  readonly headMid?: number;
  readonly headLow?: number;
  readonly weapon?: number;
  readonly shield?: number;
  readonly offhand?: number;
  readonly cart?: number;
  readonly personal?: PersonalCosmeticSelection;
  /** 物品 ID 對應武器類型名稱（如 "단검"、"검"、"창"），用於雙持與同類武器備援解析。 */
  readonly weaponTypes?: Readonly<Record<string, string>>;
}

export interface PaperdollEquipmentPaths {
  readonly weapon?: string;
  readonly shield?: string;
  readonly headgear: readonly string[];
  readonly cart?: string;
  readonly personalHeadwear?: string;
  readonly robe?: string;
}

export interface PaperdollEquipmentAssets {
  readonly weapon?: SpriteAsset;
  readonly shield?: SpriteAsset;
  readonly headgear: readonly SpriteAsset[];
  readonly cart?: SpriteAsset;
  readonly robe?: SpriteAsset;
  readonly weaponType?: string;
}

/** 紙娃娃的一個繪製圖層，以角色原點及指定繪製順序合成。 */
export interface PaperdollLayer {
  readonly role: string;
  readonly asset: SpriteAsset;
  readonly entry: readonly number[];
  readonly dx: number;
  readonly dy: number;
  readonly order: number;
}

/** 從 manifest 解析單一裝備部件的 JSON 相對路徑。 */
export function resolveEquipmentPartPath(
  manifest: AssetManifest,
  role: 'head' | 'weapon' | 'shield',
  bodyKey: string,
  gender: CharacterGender,
  itemId: number,
  weaponTypes?: Readonly<Record<string, string>>,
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
    const mainType = weaponTypes[String(look.weapon)] ?? '';
    const offType = weaponTypes[String(look.offhand)] ?? '';
    const pairKey = [mainType, offType]
      .sort(
        (left, right) =>
          DUAL_WEAPON_ORDER.indexOf(left as (typeof DUAL_WEAPON_ORDER)[number]) -
          DUAL_WEAPON_ORDER.indexOf(right as (typeof DUAL_WEAPON_ORDER)[number]),
      )
      .join('_');
    const dualPath = manifest.equipment.dual[bodyKey]?.[gender]?.[pairKey];
    if (dualPath) {
      weapon = dualPath;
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
  const isSpear = equipment.weaponType === '창' || equipment.weaponType === '양손창';
  const choices: readonly [string, string] = isSpear
    ? ['attack3', 'attack2']
    : ['attack2', 'attack3'];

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

/** 取得精靈在指定動作、方向與影格的繪製條目 `[frameIndex, anchorX, anchorY]`。 */
export function getSpriteFrameEntry(
  data: SpriteData,
  action: string,
  direction: number,
  frame: number,
): number[] | undefined {
  const animation = data.actions[action] ?? data.actions['idle'];
  if (!animation || animation.dirs.length === 0) return undefined;
  const dirIndex = ((direction % animation.dirs.length) + animation.dirs.length) % animation.dirs.length;
  const sequence = animation.dirs[dirIndex];
  if (!sequence || sequence.length === 0) return undefined;
  const seqIndex = action === 'idle' || action === 'sit' ? 0 : Math.abs(frame) % sequence.length;
  const rawEntry = sequence[seqIndex];
  if (rawEntry === undefined) return undefined;
  const values = Array.isArray(rawEntry) ? [...rawEntry] : [rawEntry, 0, 0];
  const frameIndex = values[0];
  if (typeof frameIndex !== 'number' || frameIndex < 0 || !data.frames[frameIndex]) {
    return undefined;
  }
  return values;
}

/**
 * 依角色方向與影格合成紙娃娃全部圖層並按繪製順序（order）由後到前排序。
 * 方向 2~5（側面至背面）時盾牌位於身體後方（order 1.5），其餘方向位於最前方（order 8）。
 */
export function composePaperdollLayers(
  body: SpriteAsset,
  head: SpriteAsset | undefined,
  equipment: PaperdollEquipmentAssets | undefined,
  action: string,
  direction: number,
  frame: number,
  falcon?: { readonly asset: SpriteAsset; readonly elapsedMs: number },
): PaperdollLayer[] {
  const bodyEntry = getSpriteFrameEntry(body.data, action, direction, frame);
  if (!bodyEntry) return [];

  const layers: PaperdollLayer[] = [
    { role: 'body', asset: body, entry: bodyEntry, dx: 0, dy: 0, order: 2 },
  ];

  const appendLayer = (
    role: string,
    asset: SpriteAsset | undefined,
    anchorToHead: boolean,
    order: number,
    layerAction = action,
    layerFrame = frame,
  ): void => {
    if (!asset) return;
    const entry = getSpriteFrameEntry(asset.data, layerAction, direction, layerFrame);
    if (!entry) return;
    const dx = anchorToHead ? (bodyEntry[1] ?? 0) - (entry[1] ?? 0) : 0;
    const dy = anchorToHead ? (bodyEntry[2] ?? 0) - (entry[2] ?? 0) : 0;
    layers.push({ role, asset, entry, dx, dy, order });
  };

  const normalizedDir = ((direction % 8) + 8) % 8;
  const shieldBehindBody = normalizedDir >= 2 && normalizedDir <= 5;
  const cartBehindBody = normalizedDir <= 2 || normalizedDir === 7;

  appendLayer('cart', equipment?.cart, false, cartBehindBody ? 1 : 9);
  if (equipment?.robe) {
    // 備戰等動作可讓側向與相鄰後向共用身體影格。相同的背身姿勢需要一致的遮擋順序。
    const adjacentRear = normalizedDir === 2 ? 3 : normalizedDir === 6 ? 5 : undefined;
    const sharesRearFrame = adjacentRear !== undefined &&
      getSpriteFrameEntry(body.data, action, adjacentRear, frame)?.[0] === bodyEntry[0];
    const showOverBody = sharesRearFrame || (normalizedDir >= 3 && normalizedDir <= 5);
    // 固定的服裝姿勢沒有可配對的揮擊影格，背飾沿用該動作的起始位置。
    const fixedPose = body.personalOutfit && frame !== 0 && isFixedPaperdollCombatPose(body.data, action, direction);
    const robeFrame = fixedPose ? 0 : frame;
    appendLayer('robe', equipment.robe, true, showOverBody ? 2.5 : 1.75, action, robeFrame);
  }
  appendLayer('head', head, true, 3);
  for (const [index, headgearAsset] of (equipment?.headgear ?? []).entries()) {
    appendLayer(`headgear${index}`, headgearAsset, true, 4 + index);
  }
  appendLayer('weapon', equipment?.weapon, false, 7);
  appendLayer('shield', equipment?.shield, false, shieldBehindBody ? 1.5 : 8);
  if (falcon) {
    const perch = falcon.asset.data.actions['perch'];
    const perchFrame = perch ? Math.floor(Math.max(0, falcon.elapsedMs) / perch.delay) : 0;
    // 由東北、東、東南觀看時，左肩在角色背面。
    appendLayer('falcon', falcon.asset, true, normalizedDir >= 5 ? 1.25 : 10, 'perch', perchFrame);
  }

  return layers.sort((left, right) => left.order - right.order);
}

/** 依原作 IE() 計算指定動作與方向下，紙娃娃所有圖層的包圍盒，避免頭飾或武器被裁切。 */
export function measurePaperdollBounds(
  body: SpriteAsset,
  head: SpriteAsset | undefined,
  equipment: PaperdollEquipmentAssets | undefined,
  actions: readonly string[],
  direction: number,
): { x0: number; x1: number; y0: number; y1: number } {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const action of actions) {
    const seqLen = Math.max(1, body.data.actions[action]?.dirs[direction]?.length ?? 1);
    for (let frame = 0; frame < seqLen; frame++) {
      for (const { asset, entry, dx, dy } of composePaperdollLayers(
        body,
        head,
        equipment,
        action,
        direction,
        frame,
      )) {
        const frameRect = asset.data.frames[entry[0]];
        if (!frameRect) continue;
        const [, , w, h, ox = 0, oy = 0] = frameRect;
        if (w <= 0 || h <= 0) continue;
        const left = dx - ox;
        const top = dy - oy;
        if (left < x0) x0 = left;
        if (left + w > x1) x1 = left + w;
        if (top < y0) y0 = top;
        if (top + h > y1) y1 = top + h;
      }
    }
  }
  if (!Number.isFinite(x0)) {
    return { x0: -24, x1: 24, y0: -64, y1: 8 };
  }
  return { x0, x1, y0, y1 };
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
