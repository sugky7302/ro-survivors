import { spriteFrameRect, type SpriteFrameRect } from './sprite-billboard';
import type { SpriteAsset } from '../resources/sprite.types';
import type { BattleRenderServices } from '../scene/battle-render-services';

/** 綁定精靈影格的畫面依賴。各場景分別建立及釋放實例。 */
export function bindBattleSpriteFrame(services: BattleRenderServices) {
  const { getSpriteFrameEntry } = services;

  /** 將動作及影格索引轉成場景精靈可用的圖集矩形。 */
  function battleSpriteFrame(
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

  return { battleSpriteFrame };
}
