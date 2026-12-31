/**
 * 戰鬥背景音樂切換規則（A4 戰鬥音樂）。
 * 來源對齊：
 * - 各關卡 BGM：`soul_linker-JI7_ZzFw.js` `u1` (`@2407957..@2412708`)
 * - 頭目戰切換 `assets/bgm/boss.mp3` 與恢復原關卡 BGM：`main-B5fPZH1M.js` `@419402`, `@421590`, `@423115`, `@546193`, `@554648`, `@576420`, `@588956`, `@589056`, `@636520`, `@641873`
 */

import { getStageById } from '@game/stages';
import type { BgmId } from '../types';
import { resolveManifestSoundUrl, type AssetManifest } from '../../assets';

export { GEM_PICKUP_SFX, MONSTER_FUSE_SOUNDS, ZENY_PICKUP_SFX } from '@game';

// 劍士的出手與命中分批交付。預先解碼同一份命中素材，不額外播放出手聲。
export const ROOM_SWORD_HIT_SOUND = 'hit_sword';

// 縮短光球的出手聲，另設聲部，避免普攻占用聖靈召喚的播放名額。
export const ROOM_ROD_CAST_SFX = {
  sound: 'ef_soulstrike',
  options: { volume: 0.26, playbackRate: 1.6, voiceKey: 'room-rod-cast', limit: 1 },
} as const;

// 各樣板以一個獨立聲部播放撞擊與尾段，避免和原招或怪物傷害共用播放上限。
export const TALENT_IMPACT_SFX = {
  talentTridentImpact: 'battle/talent-trident-impact.wav',
  talentIronwallImpact: 'battle/talent-ironwall-impact.wav',
  talentIcePrisonImpact: 'battle/talent-ice-prison-impact.wav',
  talentGunpowderImpact: 'battle/talent-gunpowder-impact.wav',
  talentCrossSonicImpact: 'battle/talent-cross-sonic-impact.wav',
  talentCrossSonicFinale: 'battle/talent-cross-sonic-finale.wav',
  talentVenomFangsImpact: 'battle/talent-venom-fangs-impact.wav',
  talentRedShadowImpact: 'battle/talent-red-shadow-impact.wav',
} as const satisfies Readonly<Record<string, string>>;

export const ASSASSIN_IMPACT_SFX = {
  cross_sonic: 'talentCrossSonicImpact',
  venom_fangs: 'talentVenomFangsImpact',
  red_shadow: 'talentRedShadowImpact',
} as const;

/** 辨認與刺客刀光在同一個影格出現的打擊聲。 */
export function isAssassinImpactSound(sound: string): boolean {
  return sound === 'talentCrossSonicFinale' || Object.values(ASSASSIN_IMPACT_SFX).some(id => id === sound);
}

/** 兩個變體共用三個聲部，並限制暴擊群聚時的起音頻率。 */
export const CRITICAL_HIT_SFX = {
  sounds: ['ef_hit2', 'ef_hit4'],
  fallback: 'battle/critical-impact.wav',
  options: { volume: 0.5, limit: 3, minIntervalMs: 50, voiceKey: 'battle-critical-hit' },
} as const;

/** 取得原作暴擊音效路徑。舊素材索引缺少音效時使用本機重擊音。 */
export function criticalHitSoundUrls(manifest: Pick<AssetManifest, 'sounds'> | null | undefined): readonly string[] {
  const urls = manifest ? CRITICAL_HIT_SFX.sounds.flatMap((sound) => resolveManifestSoundUrl(manifest, sound) ?? []) : [];
  return urls.length ? urls : [CRITICAL_HIT_SFX.fallback];
}

/** 舊場景可用正式關卡識別碼取得曲目，劇情別名與原關共用。 */
export const STAGE_VIEW_BGM: Readonly<Partial<Record<string, BgmId>>> = {
  sunken: 'sunken',
  sewer: 'sewer',
  byalan: 'byalan',
  goblin_throne: 'geffen',
  goblin_camp: 'geffen',
  payon: 'payon',
  payon_cave: 'payon_cave',
  geffen: 'geffen',
  geffen_dungeon: 'geffen_dungeon',
  clock_tower: 'clock_tower',
  biolab_b1: 'biolab_b1',
  louyang: 'louyang',
};

/** 原作各關卡對應 BGM ID（對應 `assets/bgm/<id>.mp3`）。 */
export const STAGE_BGM_MAP: Readonly<Record<string, BgmId>> = {
  sunken_story: 'sunken',
  glast_rescue: 'glast_heim',
  glast_heim: 'glast_heim',
  prontera: 'field',
  prt_castle: 'prontera',
  endless: 'endless',
  ant_nest: 'ant_hell',
  mvp_arena: 'endless',
};

/** 取得關卡預設戰鬥背景音樂。 */
export function stageBgmId(stageId: string): BgmId {
  return getStageById(stageId, true)?.bgm
    ?? (Object.hasOwn(STAGE_VIEW_BGM, stageId) ? STAGE_VIEW_BGM[stageId] : undefined)
    ?? (Object.hasOwn(STAGE_BGM_MAP, stageId) ? STAGE_BGM_MAP[stageId] : 'field');
}

/** 依當前關卡、存活頭目與撿寶寬限期選曲，無須讀取完整模擬狀態。 */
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
