/** 地圖中繼資料型別。 */

export interface MapCollision {
  readonly file: string;
  readonly w: number;
  readonly h: number;
}

export interface MapAltitude {
  readonly file: string;
  readonly w: number;
  readonly h: number;
}

export interface MapTheme {
  readonly id: string;
  readonly cells: string;
}

export interface MapDef {
  readonly id: string;
  /** 地圖名稱（map.json 的 name）。 */
  readonly name: string;
  /** 世界寬（格）。 */
  readonly width: number;
  /** 世界高（格）。 */
  readonly height: number;
  readonly zoom: number;
  readonly collision: MapCollision;
  readonly altitude: MapAltitude;
  readonly models: string;
  readonly ambient: string;
  /** 無盡塔的樓層主題。 */
  readonly themes?: readonly MapTheme[];
}
