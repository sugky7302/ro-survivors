import type { SpriteAsset, SpriteData } from '../resources/sprite.types';
import type { PaperdollEquipmentAssets, PaperdollLayer } from '../resources/paperdoll.types';
import { isPaperdollCombatAction } from './paperdoll-animation';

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

  /** 將部件對齊身體或頭部錨點。缺少對應動作時略過該部件。 */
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
    // 背飾沿用戰鬥動作的起始姿勢，再依目前身體錨點擺放，避免俯身時甩到頭後。
    const anchored = frame !== 0 && isPaperdollCombatAction(action) &&
      getSpriteFrameEntry(equipment.robe.data, action, direction, 0);
    appendLayer('robe', equipment.robe, true, showOverBody ? 2.5 : 1.75, action, anchored ? 0 : frame);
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
