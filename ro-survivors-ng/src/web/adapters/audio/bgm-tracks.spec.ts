import { describe, expect, it } from 'vitest';
import { BGM_IDS, bgmUrl } from './bgm-tracks';

describe('bgm-tracks', () => {
  it('收錄原作的 17 首 BGM，包含螞蟻地獄及古城', () => {
    expect(BGM_IDS).toHaveLength(17);
    expect(BGM_IDS).toEqual(expect.arrayContaining(['labyrinth', 'orc_village', 'ant_hell']));
  });

  it('bgmUrl 指向 assets/bgm', () => {
    expect(bgmUrl('glast_heim')).toBe('assets/bgm/glast_heim.mp3');
    expect(bgmUrl('boss')).toBe('assets/bgm/boss.mp3');
    expect(bgmUrl('prontera')).toBe('assets/bgm/prontera.mp3');
    expect(bgmUrl('labyrinth')).toBe('assets/bgm/labyrinth.mp3');
    expect(bgmUrl('orc_village')).toBe('assets/bgm/orc_village.mp3');
  });
});
