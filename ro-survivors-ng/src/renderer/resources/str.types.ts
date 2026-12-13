/** 以影格編號記錄 STR 圖層的基準姿態或每幀增量。 */
export interface StrKey {
  readonly f: number;
  readonly t: number;
  readonly pos: readonly number[];
  readonly xy: readonly number[];
  readonly uv?: readonly number[];
  readonly a: number;
  readonly c: readonly number[];
  readonly ani?: number;
  readonly af?: number;
  readonly d?: number;
  readonly add?: boolean;
}

/** 同一 STR 圖層的貼圖順序和關鍵影格。 */
export interface StrLayer {
  readonly tex: readonly string[];
  readonly keys: readonly StrKey[];
}

/** 以素材的播放速率描述全部圖層。 */
export interface StrAnimationData {
  readonly fps: number;
  readonly maxKey: number;
  readonly layers: readonly StrLayer[];
}

/** 特效取樣後的單層姿態，貼圖索引對應該層的圖片。 */
export interface StrLayerPose {
  readonly visible: boolean;
  readonly texture: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rotation: number;
  readonly color: number;
  readonly opacity: number;
  readonly additive: boolean;
}

/** 預載時解析的貼圖路徑，不持有解碼後的圖片。 */
export interface StrEffectMetadata {
  readonly id: string;
  readonly data: StrAnimationData;
  readonly textureUrls: readonly (readonly string[])[];
}

/** 已解碼的特效素材。每個場景自行管理 GPU 貼圖。 */
export interface StrAnimationAsset {
  readonly id: string;
  readonly data: StrAnimationData;
  readonly images: readonly (readonly HTMLImageElement[])[];
}
