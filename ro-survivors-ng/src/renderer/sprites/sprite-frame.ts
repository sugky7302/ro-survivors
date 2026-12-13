import { getSpriteFrameEntry } from './paperdoll-layers';
import { spriteFrameRect, type SpriteFrameRect } from './sprite-billboard';
import type { SpriteAsset } from '../resources/sprite.types';

/** 將動作及影格索引轉成場景精靈可用的圖集矩形。 */
export function spriteFrame(
  asset: SpriteAsset,
  action: string,
  direction: number,
  tick: number,
): SpriteFrameRect | undefined {
  const entry = getSpriteFrameEntry(asset.data, action, direction, tick);
  if (!entry) return undefined;
  const frame = asset.data.frames[entry[0]];
  return frame ? spriteFrameRect(frame) : undefined;
}
