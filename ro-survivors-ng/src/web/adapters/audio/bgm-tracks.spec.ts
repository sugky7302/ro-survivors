import { describe, expect, it } from 'vitest';
import { BGM_IDS, bgmUrl } from './bgm-tracks';

describe('bgm-tracks', () => {
  it('收錄原作的 15 首 BGM，含 1.4 的兩首', () => {
    expect(BGM_IDS).toHaveLength(15);
    expect(BGM_IDS).toEqual(expect.arrayContaining(['labyrinth', 'orc_village']));
  });

  it('bgmUrl 指向 assets/bgm', () => {
    expect(bgmUrl('boss')).toBe('assets/bgm/boss.mp3');
    expect(bgmUrl('prontera')).toBe('assets/bgm/prontera.mp3');
    expect(bgmUrl('labyrinth')).toBe('assets/bgm/labyrinth.mp3');
    expect(bgmUrl('orc_village')).toBe('assets/bgm/orc_village.mp3');
  });
});
