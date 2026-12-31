import { describe, expect, it } from 'vitest';
import { GameLoop } from '@web/adapters/game-session';
import { decodeRunSnapshot, encodeRunSnapshot, type BattleState } from '@game';
import { BattleInterpolation } from '@renderer';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { normalizeAccountStash } from '@game/inventory';
import {
  DEFAULT_DIFFICULTY, DIFFICULTY_PACE_OPTIONS, clonePracticeConfig, practiceBattleConfig, prepareExpedition, startExpedition,
} from '@game/stages';
import { BattleArenaSession } from './battle-arena-session';

const character = createCharacter({
  name: 'Checkpoint', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'checkpoint', createdAt: 1, characters: [] });
const stageId = 'prontera';
const options = { seed: 40701, debugEvents: false, walkGrid: null, isWalkable: () => true };

describe('戰鬥場次的續玩與存檔時鐘', () => {
  it('商品房凍結戰鬥時鐘，走到中央停下後每個渲染比例都應停在同一位置', () => {
    const config = prepareExpedition({
      character, stash: normalizeAccountStash(), stageId, expandedContent: true, gearScore: 0,
      resuming: false, difficulty: DEFAULT_DIFFICULTY, roomTrial: true,
    })!;
    const { simulator } = startExpedition(config, options);
    simulator.setRoomTracks!([{ id: 'double_strafe', level: 5, extraCount: 0, extraTargets: 2,
      burst: 2, extraBurst: 1, area: .1, cooldownFactor: 1 }]);
    const idle = { moveX: 0, moveY: 0 };
    for (let i = 0; i < 90 && !simulator.getState().roomCombat?.cleared; i++) {
      for (let tick = 0; tick < 20; tick++) simulator.stepIntermediate!(50, idle);
      simulator.drainEvents();
    }
    const before = simulator.getState();
    expect(before.roomCombat?.cleared).toBe(true);
    const session = BattleArenaSession.prototype as unknown as { step: () => void };
    const frame = {
      simulator, state: before, previousBattleState: undefined as BattleState | undefined,
      stageId, lastCheckpoint: before.wave.elapsedMs, step: session.step, activeReplay: () => null,
      input: { applyPointer: () => {}, readIntent: () => ({ move: { x: 0, y: 0 } }) },
      clickPath: [] as { x: number; y: number }[],
      hooks: {
        readOverlays: () => ({ compactDrops: true }),
        onState: () => {
          simulator.drainEvents();
          // 模擬結束追兵戰後，由頁面在戰況回報內直接切換至商品房。
          if (!frame.state.roomCombat?.shop) frame.state = simulator.enterRoom!('fight', 1, 1, 3, { shop: true });
        },
      },
    };
    const interpolation = new BattleInterpolation();
    frame.step();
    expect(frame.previousBattleState).toBeUndefined();
    const entry = frame.state;
    frame.clickPath = [{ x: before.player.x, y: before.player.y + 48 }];
    frame.step();
    const halfway = interpolation.sample(frame.previousBattleState, frame.state, .5);
    expect(halfway.player.y).toBeCloseTo((entry.player.y + frame.state.player.y) / 2);
    for (let i = 0; i < 120; i++) frame.step();
    expect(frame.state.roomCombat?.shop?.active).toBe(false);
    expect(frame.state.wave.elapsedMs).toBe(entry.wave.elapsedMs);
    expect(frame.state.player.moving).toBe(false);
    expect(Math.abs(frame.state.player.y - before.player.y - 48)).toBeLessThan(6);
    for (const alpha of [0, 0.25, 0.75, 1]) {
      const view = interpolation.sample(frame.previousBattleState, frame.state, alpha);
      expect(view.player.y).toBe(frame.state.player.y);
    }
  });

  it('訓練局跨過十秒後繼續推進，不通知頁面寫入快照', () => {
    const config = clonePracticeConfig(character, normalizeAccountStash(), { pets: {} }, {}, false);
    const { simulator, state } = startExpedition(practiceBattleConfig(config), options);
    const session = BattleArenaSession.prototype as unknown as { step: () => void };
    const frame = {
      simulator, state, stageId, lastCheckpoint: 0, step: session.step, activeReplay: () => null,
      input: { applyPointer: () => {}, readIntent: () => ({ move: { x: 0, y: 0 } }) },
      hooks: {
        readOverlays: () => ({ compactDrops: true }),
        onState: () => simulator.drainEvents(),
        onCheckpoint: () => { throw new Error('訓練場不可要求寫入快照。'); },
      },
    };
    for (let i = 0; i < 660; i++) frame.step();
    expect(frame.state.wave.elapsedMs).toBe(11_000);
    expect(frame.lastCheckpoint).toBe(0);
  });

  for (const hz of [30, 60, 120]) {
    it.each(DIFFICULTY_PACE_OPTIONS)(hz + ' Hz 下以 %s 倍速續玩，暫停不補算，滿十秒才存檔', pace => {
      const config = prepareExpedition({
        character, stash: normalizeAccountStash(), stageId, expandedContent: false, gearScore: 0,
        resuming: false, difficulty: { ...DEFAULT_DIFFICULTY, pace },
      })!;
      const live = startExpedition(config, options);
      for (let i = 0; i < 60; i++) live.simulator.step(1000 / 60, { moveX: 0, moveY: 0 });
      const snapshot = decodeRunSnapshot(encodeRunSnapshot(live.simulator.toSnapshot(123)))!;
      const { simulator, state } = startExpedition(config, options, snapshot);
      expect(state.wave.elapsedMs).toBe(1000);
      expect(state.difficulty.pace ?? 1).toBe(pace);

      // 使用場次的正式步進與存檔通知。此處由合成時間戳驅動，不建立畫布或讀取瀏覽器儲存。
      const checkpoints: number[] = [];
      const session = BattleArenaSession.prototype as unknown as { step: () => void };
      const frame = {
        simulator, state, stageId, lastCheckpoint: state.wave.elapsedMs,
        step: session.step, activeReplay: () => null,
        input: { applyPointer: () => {}, readIntent: () => ({ move: { x: 0, y: 0 } }) },
        hooks: {
          readOverlays: () => ({ compactDrops: true }),
          onState: () => simulator.drainEvents(),
          onCheckpoint: () => checkpoints.push(simulator.toSnapshot(456).time),
        },
      };
      const loop = new GameLoop({
        requestFrame: () => 1, cancelFrame: () => {}, onUpdate: () => frame.step(),
      });
      loop.start();
      try {
        loop.advance(0);
        loop.pause();
        loop.advance(30_000);
        loop.resume();
        loop.advance(60_000);
        expect(frame.state.wave.elapsedMs).toBe(1000);
        const frames = 10 * hz / pace;
        for (let i = 1; i <= frames; i++) loop.advance(60_000 + i * 1000 / hz);
      } finally {
        loop.stop();
      }
      expect(frame.state.wave.elapsedMs).toBe(11_000);
      expect(checkpoints).toEqual([11]);
    });
  }
});
