/** 只有實際扣血、有效命中與正式擊殺可以發動裝備效果。 */
export const TriggerEvent = { OnHit: 'OnHit', OnHurt: 'OnHurt', OnKill: 'OnKill' } as const;

/** 卡片及裝備共用的戰鬥事件。 */
export type TriggerEvent = (typeof TriggerEvent)[keyof typeof TriggerEvent];
