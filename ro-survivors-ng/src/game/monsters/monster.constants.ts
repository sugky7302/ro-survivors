/** 怪物資料型別。 */

export const MonsterTier = {
  Normal: 'normal',
  Mini: 'mini',
  Mvp: 'mvp',
} as const;
/** 由 MonsterTier 常數取得可用值。 */
export type MonsterTier = (typeof MonsterTier)[keyof typeof MonsterTier];

/** 必要階段及半血狂暴共用的保護期上限，資料與讀檔均以模擬毫秒計。 */
export const MAX_BOSS_PHASE_GUARD_MS = 600;

/** 半血狂暴同時提高傷害、移動速度及冷卻恢復速度。 */
export const BOSS_FURY_MULTIPLIER = 2;

/** 半血狂暴與限時狂怒各提供兩倍攻速，兩者可同時生效。 */
export function bossAttackRate(monster: { readonly tierFury?: boolean; readonly frenzyUntilMs?: number }, now: number): number {
  return (monster.tierFury ? BOSS_FURY_MULTIPLIER : 1) * ((monster.frenzyUntilMs ?? 0) > now ? 2 : 1);
}
