import { type AudioConfig, AudioGroup } from './types';

export const AUDIO_GROUPS: readonly AudioGroup[] = ['master', 'music', 'sfx', 'ambient', 'ui'];

/** 原作預設：全音量 1、未靜音、失焦靜音。 */
export const DEFAULT_AUDIO_CONFIG: AudioConfig = {
  master: 1,
  music: 1,
  sfx: 1,
  ambient: 1,
  ui: 1,
  muted: false,
  muteHidden: true,
};

/** 把音量夾到 0..1。 */
export function clampVolume(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** 是否應靜音：整體靜音，或失焦且開啟失焦靜音。 */
export function effectiveMuted(config: AudioConfig, hidden: boolean): boolean {
  return config.muted || (hidden && config.muteHidden);
}

/** 某群組的有效音量 = master × group，靜音時為 0。 */
export function groupVolume(config: AudioConfig, group: AudioGroup): number {
  if (effectiveMuted(config, false)) return 0;
  const master = clampVolume(config.master);
  return group === AudioGroup.Master ? master : master * clampVolume(config[group]);
}
