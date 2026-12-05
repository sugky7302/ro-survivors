/** 音訊系統的型別定義。 */

export type AudioGroup = 'master' | 'music' | 'sfx' | 'ambient' | 'ui';

/** 五組音量與靜音設定（對應原作 `ro-survivors:settings`）。 */
export interface AudioConfig {
  master: number;
  music: number;
  sfx: number;
  ambient: number;
  ui: number;
  muted: boolean;
  /** 失焦時是否靜音。 */
  muteHidden: boolean;
}

/** 13 首 BGM（原作 `assets/bgm/`）。 */
export type BgmId =
  | 'title'
  | 'prontera'
  | 'field'
  | 'boss'
  | 'byalan'
  | 'endless'
  | 'geffen'
  | 'glast'
  | 'louyang'
  | 'payon'
  | 'payon_cave'
  | 'sewer'
  | 'sunken';
