import type { Impact } from '../../model/boss-runtime/cast';

export const PYRAMID_BOSS_IMPACT_SPRITE = 'fx_pyramid_blackbubble';

/** 建立金字塔的暗色泡泡特效，並以原作上下限限制縮放比例。 */
export function pyramidBossImpact(radius: number): Impact {
  return { sprite: { id: PYRAMID_BOSS_IMPACT_SPRITE, scale: Math.max(0.5, Math.min(3.5, radius / 80)), playbackRate: 1 } };
}

/** 原作 pyramidNativeImpact。在指定落點播放暗色泡泡。 */
