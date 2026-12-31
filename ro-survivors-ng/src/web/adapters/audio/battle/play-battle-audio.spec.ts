import { expect, it, vi } from 'vitest';
import { CumulativeHitPitch } from './cumulative-hit-pitch';
import { playBattleAudio } from './play-battle-audio';

it('房間試玩每批手杖光球只播一次出手聲，未命中也能聽見', () => {
  const playSfx = vi.fn(async () => {});
  const cast = { type: 'skill_cast', skillId: 'atk_rod', x: 0, y: 0, dirX: 1, dirY: 0, castAction: 'attack' } as const;
  const frame = {
    player: { playSfx, muted: false }, manifest: { sounds: { ef_soulstrike: 'sounds/ef_soulstrike.wav' } },
    pitch: new CumulativeHitPitch(), pitchEnabled: true, playerImpact: false, critical: false,
  };
  playBattleAudio([cast], frame);
  playBattleAudio([cast], { ...frame, roomTrial: true, player: { playSfx, muted: true } });
  playBattleAudio([cast], { ...frame, roomTrial: true, manifest: null });
  expect(playSfx).not.toHaveBeenCalled();

  playBattleAudio([cast, cast], { ...frame, roomTrial: true });
  expect(playSfx).toHaveBeenCalledExactlyOnceWith('assets/sounds/ef_soulstrike.wav',
    expect.objectContaining({ voiceKey: 'room-rod-cast', limit: 1 }));
});

it('手杖命中、冰箭與火箭沿用各自的音效，不再追加光球聲', () => {
  const playSfx = vi.fn(async () => {});
  const sounds = { ef_soulstrike: 'rod.wav', ef_hit2: 'hit.wav', ef_icearrow1: 'ice.wav', ef_firearrow: 'fire.wav' };
  const cast = { type: 'skill_cast', x: 0, y: 0, dirX: 1, dirY: 0, castAction: 'cast' } as const;
  playBattleAudio([
    { type: 'sfx', sound: 'ef_hit2', volume: 0.3 },
    { ...cast, skillId: 'coldbolt' }, { type: 'sfx', sound: 'ef_icearrow1' },
    { ...cast, skillId: 'firebolt' }, { type: 'sfx', sound: 'ef_firearrow' },
  ], {
    player: { playSfx, muted: false }, manifest: { sounds }, pitch: new CumulativeHitPitch(), pitchEnabled: true,
    playerImpact: false, critical: false, roomTrial: true,
  });
  expect(playSfx.mock.calls).toEqual([
    ['assets/hit.wav', { volume: 0.3 }], ['assets/ice.wav', { volume: 1 }], ['assets/fire.wav', { volume: 1 }],
  ]);
});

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

it('樣板打擊音使用專屬音檔與命中時鐘，保留爆燃的尾段', () => {
  const playSfx = vi.fn(async () => {});
  const signal = new AbortController().signal;
  playBattleAudio([{ type: 'sfx', sound: 'talentGunpowderImpact', volume: 0.86, limit: 1 }], {
    player: { playSfx, muted: false }, pitch: new CumulativeHitPitch(), pitchEnabled: true,
    playerImpact: false, critical: false, audibleAtMs: 210, impactAtMs: 190, maxDurationMs: 145, signal,
  });
  expect(playSfx).toHaveBeenCalledExactlyOnceWith('battle/talent-gunpowder-impact.wav', {
    volume: 0.86, limit: 1, audibleAtMs: 190, signal,
  });
});

it('試玩劍士普攻只沿用接觸批次的劍聲，錯過排程時仍可起音', () => {
  const playSfx = vi.fn(async () => {});
  const signal = new AbortController().signal;
  const frame = {
    player: { playSfx, muted: false }, manifest: { sounds: { hit_sword: 'sounds/hit_sword.wav' } },
    pitch: new CumulativeHitPitch(), pitchEnabled: false, roomTrial: true, playerImpact: false, critical: false,
  };
  const cast = { type: 'skill_cast', skillId: 'atk_sword', x: 0, y: 0, dirX: 1, dirY: 0, castAction: 'attack' } as const;
  const hit = { type: 'damage', x: 10, y: 12, amount: 7, crit: false, skillId: 'atk_sword', isPlayerTarget: false } as const;
  const sword = { type: 'sfx', sound: 'hit_sword', volume: 0.54, limit: 3 } as const;
  playBattleAudio([cast], frame);
  expect(playSfx).not.toHaveBeenCalled();
  playBattleAudio([sword, hit, sword, hit], { ...frame, audibleAtMs: 120, signal });
  expect(playSfx).toHaveBeenCalledExactlyOnceWith('assets/sounds/hit_sword.wav',
    { volume: 0.54, limit: 2, audibleAtMs: 120, signal, allowLateStart: true });
});

it('一般模式、其他近戰技能與不同素材維持原有起音限制', () => {
  const playSfx = vi.fn(async () => {});
  const frame = {
    player: { playSfx, muted: false }, manifest: { sounds: { hit_sword: 'sword.wav', ef_hit2: 'hit.wav' } },
    pitch: new CumulativeHitPitch(), pitchEnabled: false, playerImpact: false, critical: false, audibleAtMs: 120,
  };
  const hit = { type: 'damage', x: 10, y: 12, amount: 7, crit: false, skillId: 'atk_sword', isPlayerTarget: false } as const;
  const sword = { type: 'sfx', sound: 'hit_sword', volume: 0.54, limit: 3 } as const;
  playBattleAudio([sword, hit], frame);
  playBattleAudio([sword, { ...hit, skillId: 'bash' }], { ...frame, roomTrial: true });
  playBattleAudio([{ ...sword, sound: 'ef_hit2' }, hit], { ...frame, roomTrial: true });
  const options = { volume: 0.54, limit: 2, audibleAtMs: 120 };
  expect(playSfx.mock.calls).toEqual([
    ['assets/sword.wav', options], ['assets/sword.wav', options], ['assets/hit.wav', options],
  ]);
});
