/** 區域掉落以類別及物品編號分開索引，避免卡片與裝備共用數字時混淆。 */
export const HuntDropKind = { Card: 'card', Gear: 'gear', Jewel: 'jewel' } as const;
/** 表示世界地圖可反查的掉落類別。 */
export type HuntDropKind = (typeof HuntDropKind)[keyof typeof HuntDropKind];
