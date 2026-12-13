/**
 * 傷害浮字（含連擊累加統計）的對外窗口。
 * 外部只需要 `BattleDamageNumbers` 與它的動畫／顏色工具；貼圖池、分格與字形表
 * 屬於內部實作，留在同資料夾由 `battle-damage-numbers.ts` 自行組合。
 */
export { BattleDamageNumbers } from '@widgets/battle-arena';
export type { ProjectedDamageNumber } from '@widgets/battle-arena';
export { criticalNumberPose, criticalNumberStyle, damageNumberColor } from '@widgets/battle-arena';
export type { DamageNumberPose } from '@widgets/battle-arena';
export { pageDamageNumberOptions } from '@widgets/battle-arena';
