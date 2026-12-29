import { describe, expect, it, vi } from 'vitest';

import { normalizeAccountStash } from '@game/inventory';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { DEFAULT_DIFFICULTY, createBattleSimulator } from '@game/stages';
import { DEFAULT_PREFERENCES } from '@web/adapters/player-settings';
import { SessionEvents, type TickState } from '@web/adapters/game-session';
import { BattleInterpolation } from '@renderer';
import { CumulativeHitPitch } from '@web/adapters/audio/battle';
import { BattleArenaSession } from './battle-arena-session';
import { MeleeContactTimeline } from './lib/melee-contact-timeline';
import { BattleLootPresentation } from './lib/battle-loot-presentation';

const frame: TickState = { alpha: 0.5, elapsedMs: 10, deltaMs: 10, renderDeltaMs: 10, fixedSteps: 0, running: true };

/** 建立實際戰鬥模擬器與可觀察的畫面及播放接點。 */
function setUp(expandedContent = false) {
  const simulator = createBattleSimulator();
  const base = createCharacter(
    { name: 'HitTester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'hit-test', createdAt: 1, characters: [] },
  );
  const initial = simulator.init({
    character: { ...base, stats: { ...base.stats, vit: 40 } },
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    expandedContent,
    isStory: true,
    rng: () => 0.9,
  });
  const renderScene = vi.fn();
  const playSfx = vi.fn(async () => {});
  const page = Object.assign(Object.create(BattleArenaSession.prototype) as {
    /** 驗證同一批受擊事件只交付一次。 */
    render(tick: TickState): void;
    state: ReturnType<typeof simulator.getState>;
  }, {
    state: initial, driver: new AbortController(), events: new SessionEvents(), melee: new MeleeContactTimeline(),
    loot: new BattleLootPresentation(),
    simulator,
    scene: { render: renderScene },
    battleSfx: { playSfx },
    cumulativeHitPitch: new CumulativeHitPitch(),
    preferences: () => DEFAULT_PREFERENCES,
    options: { debugEvents: false, config: { stageId: 'prontera' } },
    hooks: {
      readOverlays: () => ({ reward: false, dropReveal: false }),
      onBattleEvents: vi.fn(),
      onPresentationEvents: vi.fn(),
      onPaint: vi.fn(),
    },
    activeReplay: () => null,
    interpolation: new BattleInterpolation(),
  });
  return { simulator, page, renderScene, playSfx };
}

describe('玩家受傷回饋', () => {
  it.each([false, true])('擴充模式為 %s 時，怪物命中扣血後播放一次玩家受傷音效', (expandedContent) => {
    const { simulator, page, renderScene, playSfx } = setUp(expandedContent);
    const { x, y, hp } = page.state.player;
    simulator.spawnTestMonster({ defId: 'marine_sphere', x: x + 40, y, hp: 50_000, bornAtSec: -10 });
    page.state = simulator.step(100, { moveX: 0, moveY: 0 });
    expect(page.state.player.hp).toBeLessThan(hp);
    page.render(frame);
    expect(renderScene).toHaveBeenCalledWith(page.state, expect.arrayContaining([
      expect.objectContaining({ type: 'damage', isPlayerTarget: true }),
    ]), undefined, { deltaMs: frame.renderDeltaMs, speed: 1, visibleFrameMs: frame.renderDeltaMs, alpha: frame.alpha });
    page.render(frame);
    expect(playSfx).toHaveBeenCalledExactlyOnceWith('battle/player-impact.wav', { volume: 0.45, limit: 1 });
  });

  it('無敵時沒有玩家受傷回饋', () => {
    const { simulator, page, renderScene, playSfx } = setUp();
    Object.assign(simulator, { invulnMs: 1000 });
    const { x, y, hp } = page.state.player;
    simulator.spawnTestMonster({ defId: 'marine_sphere', x: x + 40, y, hp: 50_000, bornAtSec: -10 });
    page.state = simulator.step(100, { moveX: 0, moveY: 0 });
    expect(page.state.player.hp).toBe(hp);
    page.render(frame);
    expect(renderScene.mock.calls[0]?.[1]).not.toContainEqual(expect.objectContaining({
      type: 'damage', isPlayerTarget: true,
    }));
    expect(playSfx).not.toHaveBeenCalled();
  });
});

it('每畫面只送出兩次結晶音效，共用素材的頭目音效仍播放', () => {
  const { simulator, page, playSfx } = setUp();
  Object.assign(page, { manifest: { sounds: { ef_coin2: 'sounds/ef_coin2.wav' } } });
  const gem = { type: 'sfx', sound: 'ef_coin2', volume: 0.2, limit: 2, minIntervalMs: 40 } as const;
  const boss = { type: 'sfx', sound: 'ef_coin2', volume: 0.5, limit: 2 } as const;
  vi.spyOn(simulator, 'drainEvents').mockReturnValueOnce([gem, gem, gem, boss]).mockReturnValueOnce([gem]);

  page.render(frame);
  expect(playSfx.mock.calls).toEqual([
    ['assets/sounds/ef_coin2.wav', { voiceKey: 'gem-pickup', volume: 0.2, limit: 2, minIntervalMs: 40 }],
    ['assets/sounds/ef_coin2.wav', { voiceKey: 'gem-pickup', volume: 0.2, limit: 2, minIntervalMs: 40 }],
    ['assets/sounds/ef_coin2.wav', { volume: 0.5, limit: 2 }],
  ]);
  page.render(frame);
  expect(playSfx).toHaveBeenCalledTimes(4);
});

it('金幣入袋的同幀節流與結晶和共用素材的寶箱各自計算', () => {
  const { simulator, page, playSfx } = setUp();
  Object.assign(page, { manifest: { sounds: { ef_coin: 'sounds/ef_coin.wav', ef_coin2: 'sounds/ef_coin2.wav' } } });
  const coin = { type: 'sfx', sound: 'ef_coin', volume: 0.25, limit: 2, minIntervalMs: 40 } as const;
  const gem = { type: 'sfx', sound: 'ef_coin2', volume: 0.2, limit: 2, minIntervalMs: 40 } as const;
  const chest = { type: 'sfx', sound: 'ef_coin', volume: 0.5 } as const;
  vi.spyOn(simulator, 'drainEvents').mockReturnValueOnce([coin, gem, coin, coin, chest]).mockReturnValueOnce([coin]);

  page.render(frame);
  expect(playSfx.mock.calls).toEqual([
    ['assets/sounds/ef_coin.wav', { voiceKey: 'zeny-pickup', volume: 0.25, limit: 2, minIntervalMs: 40 }],
    ['assets/sounds/ef_coin2.wav', { voiceKey: 'gem-pickup', volume: 0.2, limit: 2, minIntervalMs: 40 }],
    ['assets/sounds/ef_coin.wav', { voiceKey: 'zeny-pickup', volume: 0.25, limit: 2, minIntervalMs: 40 }],
    ['assets/sounds/ef_coin.wav', { volume: 0.5 }],
  ]);
  page.render(frame);
  expect(playSfx).toHaveBeenCalledTimes(5);
});

it('把短劍的起音間隔與聲部上限送到播放器，共用素材的拳擊維持原設定', () => {
  const { simulator, page, playSfx } = setUp();
  Object.assign(page, { manifest: { sounds: { hit_fist1: 'sounds/hit_fist1.wav' } } });
  const fist = { type: 'sfx', sound: 'hit_fist1', volume: 0.3, limit: 4 } as const;
  const dagger = { ...fist, limit: 3, minIntervalMs: 50, voiceKey: 'dagger-hit' };
  vi.spyOn(simulator, 'drainEvents').mockReturnValueOnce([dagger, fist]);

  page.render(frame);

  expect(playSfx.mock.calls).toEqual([
    ['assets/sounds/hit_fist1.wav', { volume: 0.3, limit: 3, minIntervalMs: 50, voiceKey: 'dagger-hit' }],
    ['assets/sounds/hit_fist1.wav', { volume: 0.3, limit: 4 }],
  ]);
});

it('每幀的普通攻擊與技能暴擊共用原作音效和起音上限', () => {
  const { simulator, page, renderScene, playSfx } = setUp();
  Object.assign(page, { manifest: { sounds: { ef_hit2: 'sounds/ef_hit2.wav', ef_hit4: 'sounds/ef_hit4.wav' } } });
  const basic = { type: 'damage', x: 100, y: 200, amount: 25, crit: true, skillId: 'atk_sword', isPlayerTarget: false } as const;
  const skill = { ...basic, skillId: 'firebolt', critTier: 2 };
  vi.spyOn(simulator, 'drainEvents').mockReturnValueOnce([basic, skill, skill])
    .mockReturnValueOnce([{ ...basic, crit: false }]).mockReturnValueOnce([skill]);
  page.render(frame);
  expect(playSfx).toHaveBeenCalledTimes(1);
  expect(renderScene.mock.calls[0]?.[1]).toEqual([basic, skill, skill]);
  page.render(frame);
  expect(playSfx).toHaveBeenCalledTimes(1);
  page.render(frame);
  expect(playSfx).toHaveBeenCalledTimes(2);
  for (const [url, options] of playSfx.mock.calls as unknown[][]) {
    expect(url).toMatch(/^assets\/sounds\/ef_hit[24]\.wav$/);
    expect(options).toEqual({ volume: 0.5, limit: 3, minIntervalMs: 50, voiceKey: 'battle-critical-hit' });
  }
});
