/** 動作影格使用圖塊編號，或另附紙娃娃使用的錨點。 */
export type SpriteFrameEntry = number | readonly number[];

/** 一個動作包含各方向的播放順序與影格時間。 */
export interface SpriteActionData {
  readonly delay: number;
  readonly dirs: ReadonlyArray<readonly SpriteFrameEntry[]>;
  readonly sounds?: Readonly<Record<string, string>>;
}

/** 精靈的裁切矩形、各動作及選用的換色資訊。 */
export interface SpriteData {
  readonly height?: number;
  readonly image?: string;
  readonly palette?: string;
  readonly palettes?: number;
  readonly frames: ReadonlyArray<readonly number[]>;
  readonly actions: Readonly<Record<string, SpriteActionData>>;
}

/** 準備完成的精靈圖像與繪製資訊。 */
export interface SpriteAsset {
  readonly image: HTMLImageElement | HTMLCanvasElement;
  readonly data: SpriteData;
  /** 成功載入並用作身體圖層的個人服裝。 */
  readonly personalOutfit?: boolean;
}
