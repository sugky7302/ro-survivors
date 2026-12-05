import { describe, expect, it } from 'vitest';
import { clampVolume, effectiveMuted, groupVolume, DEFAULT_AUDIO_CONFIG } from './volume';

describe('audio volume 純規則', () => {
  it('clampVolume 夾到 0..1', () => {
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume(2)).toBe(1);
    expect(clampVolume(0.5)).toBe(0.5);
  });

  it('effectiveMuted：靜音或失焦靜音', () => {
    expect(effectiveMuted({ ...DEFAULT_AUDIO_CONFIG, muted: true }, false)).toBe(true);
    expect(effectiveMuted({ ...DEFAULT_AUDIO_CONFIG, muteHidden: true }, true)).toBe(true);
    expect(effectiveMuted({ ...DEFAULT_AUDIO_CONFIG, muteHidden: false }, true)).toBe(false);
  });

  it('groupVolume = master × group', () => {
    const config = { ...DEFAULT_AUDIO_CONFIG, master: 0.5, music: 0.8 };
    expect(groupVolume(config, 'music')).toBeCloseTo(0.4);
  });

  it('groupVolume 靜音時為 0', () => {
    expect(groupVolume({ ...DEFAULT_AUDIO_CONFIG, muted: true }, 'sfx')).toBe(0);
  });
});
