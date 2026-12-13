import type { BattleEvent } from './battle-event';

/** 連結既有傷害與命中音效。關聯隨事件回收，且不寫入事件內容或重播。 */
export const cumulativeHitSounds = new WeakMap<
  Extract<BattleEvent, { type: 'damage' }>, Extract<BattleEvent, { type: 'sfx' }>
>();

/** 經驗結晶入袋使用短音效。每畫面最多送出兩次，兩次起音至少間隔 40 ms。 */
export const GEM_PICKUP_SFX = { sound: 'ef_coin2', volume: 0.2, limit: 2, minIntervalMs: 40 } as const;

/** 金幣入袋沿用拾取音效的聲部上限與起音間隔，保留原音量。 */
export const ZENY_PICKUP_SFX = { ...GEM_PICKUP_SFX, sound: 'ef_coin', volume: 0.25 } as const;

/** 自爆觸發時依爆發類型播放。首次出招前預載這兩個音效。 */
export const MONSTER_FUSE_SOUNDS = { water: 'water_spray', ink: 'ef_poisonattack' } as const;
