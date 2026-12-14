import { describe, expect, it } from 'vitest';
import { bgmUrl } from '@web/adapters/audio';
import { resolveBattleBgmTrack, stageBgmId } from '@web/adapters/audio/battle';

describe('戰鬥 BGM', () => {
  it('沿用原作 u1 的原野、故事、地下城、塔與競技場曲目', () => {
    const tracks = {
      prontera: 'field', sewer: 'sewer', sunken: 'sunken', sunken_story: 'sunken', byalan: 'byalan',
      payon: 'payon', payon_cave: 'payon_cave', louyang: 'louyang', geffen: 'geffen',
      goblin_camp: 'geffen', goblin_throne: 'geffen', prt_castle: 'prontera',
      endless: 'endless', mvp_arena: 'endless',
    };
    for (const [stage, track] of Object.entries(tracks)) {
      expect(stageBgmId(stage), stage).toBe(track);
    }
    expect(stageBgmId('unknown-stage')).toBe('field');
    expect(stageBgmId('constructor')).toBe('field');
  });

  it('Mini 維持關卡曲目，MVP 登場或續戰時切至 boss.mp3，最後一隻倒下後切回', () => {
    const stageId = 'sunken';
    const scenes = [
      { hasAliveMvp: false, hasAnyAliveBoss: false },
      { hasAliveMvp: false, hasAnyAliveBoss: true },
      { hasAliveMvp: true, hasAnyAliveBoss: true },
      { hasAliveMvp: true, hasAnyAliveBoss: true },
      { hasAliveMvp: false, hasAnyAliveBoss: true },
    ];
    expect(scenes.map((scene) => bgmUrl(resolveBattleBgmTrack({ stageId, ...scene })))).toEqual([
      'assets/bgm/sunken.mp3', 'assets/bgm/sunken.mp3', 'assets/bgm/boss.mp3',
      'assets/bgm/boss.mp3', 'assets/bgm/sunken.mp3',
    ]);
  });

  it('無盡塔依 MVP 切換，競技場的 Mini 也啟用頭目曲目', () => {
    expect(resolveBattleBgmTrack({ stageId: 'endless', hasAliveMvp: false, hasAnyAliveBoss: true })).toBe('endless');
    expect(resolveBattleBgmTrack({ stageId: 'endless', hasAliveMvp: true })).toBe('boss');
    expect(resolveBattleBgmTrack({ stageId: 'endless', hasAliveMvp: false })).toBe('endless');
    expect(resolveBattleBgmTrack({ stageId: 'mvp_arena', hasAliveMvp: false, hasAnyAliveBoss: false })).toBe('endless');
    expect(resolveBattleBgmTrack({ stageId: 'mvp_arena', hasAliveMvp: false, hasAnyAliveBoss: true })).toBe('boss');
  });

  it('勝利後的撿寶階段使用關卡原曲', () => {
    expect(resolveBattleBgmTrack({
      stageId: 'byalan', hasAliveMvp: true, hasAnyAliveBoss: true, inLootGrace: true,
    })).toBe('byalan');
    expect(resolveBattleBgmTrack({
      stageId: 'mvp_arena', hasAliveMvp: false, hasAnyAliveBoss: true, inLootGrace: true,
    })).toBe('endless');
  });
});
