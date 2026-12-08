/** 局內道具型別。 */

export const RunItemSlot = {
  Potion: 'potion',
  Elixir: 'elixir',
  Blessing: 'blessing',
} as const;
/** 由 RunItemSlot 常數取得可用值。 */
export type RunItemSlot = (typeof RunItemSlot)[keyof typeof RunItemSlot];

/** 擴充局內道具額外支援料理槽。 */
export const ExpandedRunItemSlot = { ...RunItemSlot, Dish: 'dish' } as const;
/** 由槽位常數取得擴充局內道具可用的槽位。 */
export type ExpandedRunItemSlot = (typeof ExpandedRunItemSlot)[keyof typeof ExpandedRunItemSlot];
