/**
 * 戰鬥背景音樂切換規則（A4 戰鬥音樂）。
 * 來源對齊：
 * - 各關卡 BGM：`soul_linker-JI7_ZzFw.js` `u1` (`@2407957..@2412708`)
 * - 頭目戰切換 `assets/bgm/boss.mp3` 與恢復原關卡 BGM：`main-B5fPZH1M.js` `@419402`, `@421590`, `@423115`, `@546193`, `@554648`, `@576420`, `@588956`, `@589056`, `@636520`, `@641873`
 */

import { getStageById } from '@entities/stage';
import { stageRegistry } from '../stages/registry';
import type { BgmId } from '@shared/lib/audio';
import { resolveManifestSoundUrl, type AssetManifest } from '@shared/lib/assets';

/** 經驗結晶入袋使用短音效。每畫面最多送出兩次，兩次起音至少間隔 40 ms。 */
export const GEM_PICKUP_SFX = { sound: 'ef_coin2', volume: 0.2, limit: 2, minIntervalMs: 40 } as const;

/** 金幣入袋沿用拾取音效的聲部上限與起音間隔，保留原音量。 */
export const ZENY_PICKUP_SFX = { ...GEM_PICKUP_SFX, sound: 'ef_coin', volume: 0.25 } as const;

/** 自爆觸發時依爆發類型播放。首次出招前預載這兩個音效。 */
export const MONSTER_FUSE_SOUNDS = { water: 'water_spray', ink: 'ef_poisonattack' } as const;

/** 兩個變體共用三個聲部，並限制暴擊群聚時的起音頻率。 */
export const CRITICAL_HIT_SFX = {
  sounds: ['ef_hit2', 'ef_hit4'],
  fallback: 'battle/critical-impact.wav',
  options: { volume: 0.5, limit: 3, minIntervalMs: 50, voiceKey: 'battle-critical-hit' },
} as const;

/** 取得原作暴擊音效路徑。舊素材索引缺少音效時使用本機重擊音。 */
export function criticalHitSoundUrls(manifest: AssetManifest | null | undefined): readonly string[] {
  const urls = manifest ? CRITICAL_HIT_SFX.sounds.flatMap((sound) => resolveManifestSoundUrl(manifest, sound) ?? []) : [];
  return urls.length ? urls : [CRITICAL_HIT_SFX.fallback];
}

/** 原作各關卡對應 BGM ID（對應 `assets/bgm/<id>.mp3`）。 */
export const STAGE_BGM_MAP: Readonly<Record<string, BgmId>> = {
  prontera: 'field',
  byalan: 'byalan',
  payon: 'payon',
  payon_cave: 'payon_cave',
  louyang: 'louyang',
  geffen: 'geffen',
  goblin_camp: 'geffen',
  goblin_throne: 'geffen',
  prt_castle: 'prontera',
  endless: 'endless',
  mvp_arena: 'endless',
};

/** 取得關卡預設戰鬥背景音樂。 */
export function stageBgmId(stageId: string): BgmId {
  return getStageById(stageId, true)?.bgm
    ?? stageRegistry.resolve(stageId)?.bgm
    ?? (Object.hasOwn(STAGE_BGM_MAP, stageId) ? STAGE_BGM_MAP[stageId] : 'field');
}

export interface BattleBgmContext {
  readonly stageId: string;
  readonly hasAliveMvp: boolean;
  readonly hasAnyAliveBoss?: boolean;
  readonly inLootGrace?: boolean;
}

/**
 * 依目前戰況決定應播放的戰鬥 BGM：
 * - 勝利後 15 秒撿寶寬限期：切回關卡原 BGM（`H.music(this.script.bgm)`）
 * - MVP 存活（或 `mvp_arena` 場上有任何頭目）：播放 `'boss'`（`assets/bgm/boss.mp3`）
 * - 其餘時間：播放該關卡的預設 BGM（塔戰為 `'endless'`）
 */
export function resolveBattleBgmTrack(ctx: BattleBgmContext): BgmId {
  const base = stageBgmId(ctx.stageId);
  if (ctx.inLootGrace) return base;
  if (ctx.stageId === 'mvp_arena' && ctx.hasAnyAliveBoss) return 'boss';
  if (ctx.hasAliveMvp) return 'boss';
  return base;
}
