export const ActionEvent = {
  OnHit: 'OnHit',
  OnKill: 'OnKill',
  OnExpire: 'OnExpire',
} as const;

/** 訂閱結算後的命中、擊殺或自然到期通知。 */
export type ActionEvent = (typeof ActionEvent)[keyof typeof ActionEvent];
