/** 音訊系統的型別定義。 */

export const AudioGroup = {
  Master: 'master',
  Music: 'music',
  Sfx: 'sfx',
  Ambient: 'ambient',
  Ui: 'ui',
} as const;
/** 由 AudioGroup 常數取得可用值。 */
export type AudioGroup = (typeof AudioGroup)[keyof typeof AudioGroup];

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
export const BgmId = {
  Title: 'title',
  Prontera: 'prontera',
  Field: 'field',
  Boss: 'boss',
  Byalan: 'byalan',
  Endless: 'endless',
  Geffen: 'geffen',
  Glast: 'glast',
  Louyang: 'louyang',
  Payon: 'payon',
  PayonCave: 'payon_cave',
  Sewer: 'sewer',
  Sunken: 'sunken',
} as const;
/** 由 BgmId 常數取得可用值。 */
export type BgmId = (typeof BgmId)[keyof typeof BgmId];
