import { describe, expect, it } from 'vitest';
import { BGM_IDS, bgmUrl } from './bgm-tracks';

describe('bgm-tracks', () => {
  it('收錄原作 13 首 BGM', () => {
    expect(BGM_IDS).toHaveLength(13);
  });

  it('bgmUrl 指向 assets/bgm', () => {
    expect(bgmUrl('boss')).toBe('assets/bgm/boss.mp3');
    expect(bgmUrl('prontera')).toBe('assets/bgm/prontera.mp3');
  });
});
