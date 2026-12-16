import { describe, expect, it, vi } from 'vitest';
import type { BattleState } from '@game';
import { BattleArenaSession } from './battle-arena-session';

/** 只取場次的首領快照流程，不建立畫布。 */
const proto = BattleArenaSession.prototype as unknown as { captureBoss(simulator: unknown): void };

const mvpState = { monsters: [{ tier: 'mvp', defId: 'osiris', name: '奧西里斯', hp: 100, maxHp: 100 }], wave: { elapsedMs: 810_000 } };

/** 組出最小場次，覆寫 options 與 hooks。 */
function frame(overrides: Record<string, unknown> = {}) {
  const onBossArrive = vi.fn();
  const simulator = { training: false, toSnapshot: () => ({ stage: 'prontera' }) };
  return {
    simulator, onBossArrive,
    self: {
      bossCaptured: false, state: mvpState as unknown as BattleState, story: undefined, playback: undefined,
      options: { config: { stageId: 'prontera', isStory: false } }, hooks: { onBossArrive }, ...overrides,
    },
  };
}

describe('首領練習快照取得時機', () => {
  it('首領登場時取一次快照，之後不再取', () => {
    const { self, simulator, onBossArrive } = frame();
    proto.captureBoss.call(self, simulator);
    proto.captureBoss.call(self, simulator);
    expect(onBossArrive).toHaveBeenCalledTimes(1);
    expect(onBossArrive.mock.calls[0][0]).toMatchObject({ bossDefId: 'osiris', stageId: 'prontera', capturedAtMs: 810_000 });
  });

  it('首領已被打過、無盡塔、故事局都不取快照', () => {
    const hurt = frame({ state: { ...mvpState, monsters: [{ ...mvpState.monsters[0], hp: 60 }] } });
    proto.captureBoss.call(hurt.self, hurt.simulator);
    const tower = frame({ options: { config: { stageId: 'endless' } } });
    proto.captureBoss.call(tower.self, tower.simulator);
    const story = frame({ options: { config: { stageId: 'prontera', isStory: true } } });
    proto.captureBoss.call(story.self, story.simulator);
    for (const run of [hurt, tower, story]) expect(run.onBossArrive).not.toHaveBeenCalled();
  });
});
