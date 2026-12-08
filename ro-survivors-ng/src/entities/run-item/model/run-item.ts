/** 局內道具型別。 */

export const RunItemSlot = {
  Potion: 'potion',
  Elixir: 'elixir',
  Blessing: 'blessing',
} as const;
/** 由 RunItemSlot 常數取得可用值。 */
export type RunItemSlot = (typeof RunItemSlot)[keyof typeof RunItemSlot];

export interface RunItemDef {
  readonly id: string;
  readonly slot: RunItemSlot;
  /** 西班牙文名稱。 */
  readonly name: string;
  /** 圖示 id（RO 道具圖示編號）。 */
  readonly icon: number;
  /** 成長曲線 id（部分道具才有）。 */
  readonly curve?: string;
}
