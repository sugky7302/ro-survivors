import { describe, expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../../characters/character.rules';
import { initialStats } from '../../characters/character-growth.rules';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { parseCheatCommand } from '../commands/cheat-commands';
import { prepareExpedition } from '../expedition/entry';
import { startExpedition } from '../expedition/start';
import { BattlePhase } from '../../runtime/battle-input';
import { captureBossPractice, practiceBoss, resolveBossPracticeResult } from './boss-practice';

const character = createCharacter({
  name: 'Practice', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'boss-practice', createdAt: 1, characters: [] });
const options = { seed: 5001, debugEvents: false, walkGrid: null, isWalkable: () => true };

describe('首領練習快照', () => {
  it('MVP 登場時取得快照，並能從快照重打直到結算', () => {
    const config = prepareExpedition({
      character, stash: normalizeAccountStash(), stageId: 'prontera', expandedContent: false, gearScore: 0,
      resuming: false, difficulty: DEFAULT_DIFFICULTY,
    })!;
    const live = startExpedition(config, options);
    // 跳到首領登場前並保持存活，只驗證快照流程。
    for (const text of ['/god', '/time 13:25']) {
      const parsed = parseCheatCommand(text, true);
      if (parsed.kind !== 'command') throw new Error(text);
      live.simulator.applyCheat(parsed.command);
    }
    let capture: ReturnType<typeof captureBossPractice>;
    let state = live.state;
    for (let i = 0; i < 20_000 && !capture && state.phase === BattlePhase.Running; i++) {
      state = live.simulator.step(1000 / 60, { moveX: 0, moveY: 0 });
      capture = captureBossPractice(live.simulator, state, config);
    }
    expect(capture, '應在 15 分鐘內遇到 MVP').toBeDefined();
    expect(capture!.capturedAtMs).toBeGreaterThan(600_000);

    // 練習局：還原快照，不再取快照，直到時間或生命結束。
    const practice = startExpedition(capture!.config, options, capture!.snapshot);
    expect(practiceBoss(practice.state, capture!)?.hp).toBeGreaterThan(0);
    expect(practice.state.wave.elapsedMs).toBe(capture!.capturedAtMs);
    let current = practice.state;
    let ratio = 1;
    for (let i = 0; i < 20_000 && !current.summary; i++) {
      current = practice.simulator.step(1000 / 60, { moveX: 0, moveY: 0 });
      const boss = practiceBoss(current, capture!);
      if (boss) ratio = boss.hp / boss.maxHp;
    }
    const result = resolveBossPracticeResult(current, capture!, ratio);
    expect(result).toBeDefined();
    expect(['victory', 'dead', 'timeout']).toContain(result!.outcome);
    expect(result!.elapsedSec).toBeLessThanOrEqual(95);
  }, 120_000);
});
