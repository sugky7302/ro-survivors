/** 怪物資料型別。 */

export const MonsterTier = {
  Normal: 'normal',
  Mini: 'mini',
  Mvp: 'mvp',
} as const;
/** 由 MonsterTier 常數取得可用值。 */
export type MonsterTier = (typeof MonsterTier)[keyof typeof MonsterTier];
