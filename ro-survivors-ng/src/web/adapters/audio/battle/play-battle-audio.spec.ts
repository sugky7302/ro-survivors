import { expect, it, vi } from 'vitest';
import { CumulativeHitPitch } from './cumulative-hit-pitch';
import { playBattleAudio } from './play-battle-audio';

it('暴擊使用注入的音效亂數。音檔載入失敗不會中止同批其他音效', () => {
  const random = vi.fn(() => 0.8);
  const playSfx = vi.fn(async () => { throw new Error('音效不可用'); });
  const manifest = { sounds: { ef_hit2: 'sounds/a.wav', ef_hit4: 'sounds/b.wav' } };
  playBattleAudio([{ type: 'sfx', sound: 'ef_hit2' }], {
    player: { playSfx, muted: false }, manifest, pitch: new CumulativeHitPitch(), pitchEnabled: true,
    playerImpact: false, critical: true, random,
  });
  expect(random).toHaveBeenCalledTimes(1);
  expect(playSfx).toHaveBeenCalledWith('assets/sounds/b.wav', expect.objectContaining({ limit: 3, minIntervalMs: 50 }));
  expect(playSfx).toHaveBeenLastCalledWith('assets/sounds/a.wav', { volume: 1 });
});

it('靜音時不取暴擊音效亂數、不建立聲部，繼續追蹤連擊身分', () => {
  const pitch = new CumulativeHitPitch();
  const collect = vi.spyOn(pitch, 'collect');
  const playSfx = vi.fn();
  const random = vi.fn();
  playBattleAudio([{ type: 'sfx', sound: 'ef_hit2' }], {
    player: { playSfx, muted: true }, manifest: { sounds: { ef_hit2: 'sounds/a.wav' } },
    pitch, pitchEnabled: true, playerImpact: true, critical: true, random,
  });
  expect(collect).toHaveBeenCalledOnce();
  expect(random).not.toHaveBeenCalled();
  expect(playSfx).not.toHaveBeenCalled();
});
