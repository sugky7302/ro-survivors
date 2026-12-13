import { describe, expect, it } from 'vitest';
import { GameLoop } from '@web/adapters/game-session';
import { decodeRunSnapshot, encodeRunSnapshot } from '@game';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { normalizeAccountStash } from '@game/inventory';
import { DEFAULT_DIFFICULTY, DIFFICULTY_PACE_OPTIONS, prepareExpedition, startExpedition } from '@game/stages';
import { BattleArenaSession } from './battle-arena-session';

const character = createCharacter({
  name: 'Checkpoint', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'checkpoint', createdAt: 1, characters: [] });
const stageId = 'prontera';
const options = { seed: 40701, debugEvents: false, walkGrid: null, isWalkable: () => true };

describe('正式戰鬥的續玩與存檔時鐘', () => {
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
