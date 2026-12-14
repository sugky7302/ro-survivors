/** 由儲存介面使用的難度設定鍵。 */
export const DIFFICULTY_STORAGE_KEY = 'ro-survivors.difficulty.v1';

/** 5 個難度滑桿鍵值。 */
export const DifficultySliderKey = {
  Count: 'count',
  Damage: 'damage',
  Hp: 'hp',
  Speed: 'speed',
  Events: 'events',
} as const;
/** 由 DifficultySliderKey 常數取得可用值。 */
export type DifficultySliderKey = (typeof DifficultySliderKey)[keyof typeof DifficultySliderKey];

/** 4 個 Tier 3 詞條開關鍵值。 */
export const Tier3ModifierKey = {
  BossUp: 'bossUp',
  Revenge: 'revenge',
  Totem: 'totem',
  Caster: 'caster',
} as const;
/** 由 Tier3ModifierKey 常數取得可用值。 */
export type Tier3ModifierKey = (typeof Tier3ModifierKey)[keyof typeof Tier3ModifierKey];

/** 單機遊戲速度選項（1x / 2x / 3x，對應 bundle hh）。 */
export const DifficultyPace = {
  Normal: 1,
  Double: 2,
  Triple: 3,
} as const;
/** 由 DifficultyPace 常數取得有效遊戲速度。 */
export type DifficultyPace = (typeof DifficultyPace)[keyof typeof DifficultyPace];

/** 狩獵難度識別碼。自訂保留不符合任何預設的舊滑桿組合。 */
export const HuntLevel = {
  Normal: 'normal', Hard: 'hard', Nightmare: 'nightmare',
  Hell1: 'hell1', Hell2: 'hell2', Hell3: 'hell3', Hell4: 'hell4', Hell5: 'hell5', Hell6: 'hell6',
  Custom: 'custom',
} as const;
/** 表示當局五項滑桿對應的難度，與裝備階級無關。 */
export type HuntLevel = (typeof HuntLevel)[keyof typeof HuntLevel];
