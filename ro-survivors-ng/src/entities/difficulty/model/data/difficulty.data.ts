/**
 * 難度設定靜態常數資料：5 滑桿、預設值、簡易預設、速度／拾取限制、Tier 3 詞條與獎勵倍率常數。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js
 * 識別名稱：Fi, An, $N, Br, wN, Oi, hh, _2, SN, $c, MN, NT
 */

import type {
  DifficultyConfig,
  DifficultyPace,
  DifficultySliderDefinition,
  Tier3ModifierDefinition,
} from '../types';

/** 難度設定 localStorage 鍵名（供 storage 層使用，對應 bundle NT） */
export const DIFFICULTY_STORAGE_KEY = 'ro-survivors.difficulty.v1';

/** 5 個難度滑桿定義（對應 bundle Fi） */
export const DIFFICULTY_SLIDERS: readonly DifficultySliderDefinition[] = [
  { key: 'count', name: '敵人數量', min: 1, max: 3, soloMax: 3.5 },
  { key: 'damage', name: '敵人傷害', min: 1, max: 1.5, soloMax: 1.75 },
  { key: 'hp', name: '敵人血量', min: 1, max: 2, soloMax: 2.5 },
  { key: 'speed', name: '敵人速度', min: 1, max: 1.5, soloMax: 1.75 },
  { key: 'events', name: '事件數量', min: 1, max: 2, soloMax: 2.5 },
];

/** 4 個 Tier 3 詞條定義與位元遮罩值（對應 bundle Br / kN） */
export const TIER3_MODIFIERS: readonly Tier3ModifierDefinition[] = [
  {
    key: 'bossUp',
    bit: 1,
    name: '更強的首領',
    desc: '首領擁有更多生命與傷害，更頻繁施放技能，並多一招新攻擊。',
  },
  {
    key: 'revenge',
    bit: 2,
    name: '復仇',
    desc: '怪物死亡時，可能治療並強化周圍的怪物。',
  },
  {
    key: 'totem',
    bit: 4,
    name: '薩滿圖騰',
    desc: '地圖某處的圖騰每 10 秒強化所有怪物。',
  },
  {
    key: 'caster',
    bit: 8,
    name: '薩滿施法者',
    desc: '地圖某處的薩滿會不停對你施放技能。',
  },
];

/** 預設難度滑桿值（對應 bundle An） */
export const DEFAULT_DIFFICULTY: Readonly<
  Pick<DifficultyConfig, 'count' | 'damage' | 'hp' | 'speed' | 'events'>
> = {
  count: 1,
  damage: 1,
  hp: 1,
  speed: 1,
  events: 1,
};

/** 簡易模式滑桿覆寫預設值（對應 bundle $N） */
export const EASY_DIFFICULTY_PRESET: Readonly<
  Pick<DifficultyConfig, 'count' | 'damage' | 'hp' | 'speed' | 'events'>
> = {
  count: 2.5,
  damage: 1,
  hp: 1,
  speed: 1,
  events: 2,
};

/** 允許的遊戲倍速選項（對應 bundle hh） */
export const DIFFICULTY_PACE_OPTIONS: readonly DifficultyPace[] = [1, 2, 3];

/** 拾取範圍滑桿區間（對應 bundle $c） */
export const DIFFICULTY_PICK_RANGE = {
  min: 1,
  max: 2,
} as const;

/** 單機全滿滑桿時之最高基礎獎勵倍率（多人上限 2.0，單機上限 2.5，對應 bundle MN） */
export const MAX_SOLO_REWARD_MULT = 2.5;

/** 每個 Tier 3 詞條帶來的額外加成係數（+20%，對應 bundle wN） */
export const TIER3_MODIFIER_STEP_BONUS = 0.2;

/** Tier 3 詞條啟用所需最低關卡階級（對應 bundle Oi） */
export const TIER3_MODIFIER_MIN_STAGE_TIER = 3;

/** 簡易模式獎勵縮減倍率（對應 bundle _2） */
export const EASY_MODE_REWARD_FACTOR = 0.5;

/** 銀行／自動吸取金額上限常數（對應 bundle SN） */
export const DIFFICULTY_BANK_CAP = 100_000;
