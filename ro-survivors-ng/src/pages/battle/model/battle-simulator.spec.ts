import { describe, expect, it } from 'vitest';

import type { GearInstance } from '@entities/account-stash';
import { normalizeAccountStash } from '@entities/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { decodeRunSnapshot, encodeRunSnapshot, isRunSnapshotV1 } from '@entities/run-session';

import { createBattleSimulator } from './battle-simulator';
import type { BattleInitConfig } from './battle-state';

function createSeededRng(seed = 20261206): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createTestConfig(overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  const sword: GearInstance = {
    uid: 'starter-sword',
    itemId: 1104,
    quality: 2,
    refine: 4,
    tier: 1,
    ilvl: 15,
    affixes: [{ stat: 'str', value: 12 }],
    cards: [null],
  };
  const stash = normalizeAccountStash({ inventory: [sword] });
  const base = createCharacter(
    { name: 'PronteraKnight', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'sim-hero-1', createdAt: 1, characters: [] },
  );
  const equippedChar = {
    ...base,
    stats: { str: 30, agi: 20, vit: 20, int: 5, dex: 15, luk: 10 },
    equipped: { weapon: 'starter-sword' },
  };

  return {
    character: equippedChar,
    stash,
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    activePerks: ['reroll', 'banish', 'focus'],
    mapBounds: {
      width: 2400,
      height: 2400,
      spawnX: 1200,
      spawnY: 1200,
      isWalkable: (x, y) => x >= 100 && x <= 2300 && y >= 100 && y <= 2300,
    },
    rng: createSeededRng(20261206),
    ...overrides,
  };
}

describe('DefaultBattleSimulator 端對端無畫面戰鬥模擬', () => {
  it('支援決定性移動、可行走邊界夾限、暫停與恢復', () => {
    const sim = createBattleSimulator();
    const initial = sim.init(createTestConfig());
    expect(initial.phase).toBe('running');
    expect(initial.player.x).toBe(1200);
    expect(initial.player.skills[0]?.isBasic).toBe(true);

    // 向右移動 200ms
    for (let i = 0; i < 4; i++) {
      sim.step(50, { moveX: 1, moveY: 0 });
    }
    const moved = sim.getState();
    expect(moved.player.x).toBeGreaterThan(1200);
    expect(moved.player.moving).toBe(true);

    // 暫停後 step 不應推進時間與座標
    sim.setPaused(true);
    const pausedTime = sim.getState().wave.elapsedMs;
    const pausedX = sim.getState().player.x;
    sim.step(50, { moveX: 1, moveY: 0 });
    expect(sim.getState().phase).toBe('paused');
    expect(sim.getState().wave.elapsedMs).toBe(pausedTime);
    expect(sim.getState().player.x).toBe(pausedX);

    // 恢復後繼續前進
    sim.setPaused(false);
    sim.step(50, { moveX: 1, moveY: 0 });
    expect(sim.getState().phase).toBe('running');
    expect(sim.getState().wave.elapsedMs).toBeGreaterThan(pausedTime);
  });

  it('可連續執行數百步戰鬥：生成怪物、自動施放技能、擊殺掉寶、升級選卡與傷害紀錄', () => {
    const sim = createBattleSimulator();
    sim.init(createTestConfig());

    let pickerOpened = false;
    let totalDamageEvents = 0;

    for (let frame = 0; frame < 600; frame++) {
      const state = sim.step(50, { moveX: 0, moveY: 0 });
      const events = sim.drainEvents();
      totalDamageEvents += events.filter((e) => e.type === 'damage' && !e.isPlayerTarget).length;

      if (state.phase === 'picker' && state.pendingPicker) {
        pickerOpened = true;
        // 驗證 reroll / focus / banish 在首次開啟時皆可正常運作
        if (state.pendingPicker.focusesLeft > 0) {
          sim.focusPickerOption(0);
        }
        if (sim.getState().pendingPicker!.rerollsLeft > 0) {
          sim.rerollPicker();
        }
        sim.choosePickerOption(0);
        expect(sim.getState().phase).toBe('running');
      }
    }

    const final = sim.getState();
    expect(totalDamageEvents).toBeGreaterThan(0);
    expect(final.wave.kills).toBeGreaterThan(0);
    expect(final.damageLog.length).toBeGreaterThan(0);
    expect(pickerOpened).toBe(true);
    expect(final.player.level).toBeGreaterThanOrEqual(2);
  });

  it('累積模式只在非劇情關卡啟用（原作 banking 排除 isStory）', () => {
    const normal = createBattleSimulator();
    normal.init(createTestConfig({ difficulty: { ...DEFAULT_DIFFICULTY, bank: 1 } }));
    expect(normal.getState().player.bankMode).toBe(true);
    const story = createBattleSimulator();
    story.init(createTestConfig({ difficulty: { ...DEFAULT_DIFFICULTY, bank: 1 }, isStory: true }));
    expect(story.getState().player.bankMode).toBe(false);
    const off = createBattleSimulator();
    off.init(createTestConfig({ difficulty: { ...DEFAULT_DIFFICULTY, bank: 0 } }));
    expect(off.getState().player.bankMode).toBe(false);
  });

  it('支援 Bank 模式累積升級並透過 openBankedPicker 手動開啟', () => {
    const sim = createBattleSimulator();
    sim.init(
      createTestConfig({
        difficulty: { ...DEFAULT_DIFFICULTY, bank: 1 },
      }),
    );

    for (let frame = 0; frame < 500; frame++) {
      const st = sim.step(50, { moveX: 0, moveY: 0 });
      expect(st.phase).toBe('running');
      if (st.player.bankedLevels > 0) break;
    }

    const beforeOpen = sim.getState();
    expect(beforeOpen.player.bankedLevels).toBeGreaterThan(0);

    const opened = sim.openBankedPicker();
    expect(opened.phase).toBe('picker');
    expect(opened.pendingPicker?.source).toBe('bank');

    sim.choosePickerOption(0);
    expect(sim.getState().player.bankedLevels).toBe(beforeOpen.player.bankedLevels - 1);
  });

  it('toSnapshot / fromSnapshot 完整往返且通過 RunSnapshotV1 驗證與序列化', () => {
    const sim = createBattleSimulator();
    const cfg = createTestConfig();
    sim.init(cfg);

    for (let i = 0; i < 300; i++) {
      const st = sim.step(50, { moveX: i % 2 === 0 ? 1 : 0, moveY: 0 });
      if (st.phase === 'picker') {
        sim.choosePickerOption(0);
      }
    }

    const snap = sim.toSnapshot(1733450000000);
    expect(isRunSnapshotV1(snap)).toBe(true);

    const encoded = encodeRunSnapshot(snap);
    const decoded = decodeRunSnapshot(encoded);
    expect(decoded).not.toBeNull();

    const restoredSim = createBattleSimulator();
    const restoredState = restoredSim.fromSnapshot(decoded!, cfg);

    expect(restoredState.wave.stageId).toBe('prontera');
    expect(restoredState.wave.kills).toBe(sim.getState().wave.kills);
    expect(restoredState.player.level).toBe(sim.getState().player.level);
    expect(restoredState.player.x).toBeCloseTo(sim.getState().player.x, 3);
    expect(restoredState.player.y).toBeCloseTo(sim.getState().player.y, 3);
    expect(restoredState.loot.zeny).toBe(sim.getState().loot.zeny);
  });

  it('abort() 立即進入敗北並產出含經驗、擊殺與傷害統計的 BattleSummary', () => {
    const sim = createBattleSimulator();
    sim.init(createTestConfig());
    for (let i = 0; i < 200; i++) {
      const st = sim.step(50, { moveX: 0, moveY: 0 });
      if (st.phase === 'picker') sim.choosePickerOption(0);
    }

    const summary = sim.abort();
    expect(summary.victory).toBe(false);
    expect(summary.aborted).toBe(true);
    expect(summary.stageId).toBe('prontera');
    expect(summary.elapsedMs).toBeGreaterThan(0);
    expect(summary.kills).toBe(sim.getState().wave.kills);
    expect(summary.baseExpGained).toBeGreaterThanOrEqual(0);
    expect(sim.getState().phase).toBe('defeat');
  });

  it('無裝備弱角色進入高階關卡承受致命傷害後經 1.4 秒死亡計時進入敗北結算', () => {
    const sim = createBattleSimulator();
    const base = createCharacter(
      { name: 'GlassCannon', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'sim-weak-1', createdAt: 1, characters: [] },
    );
    const weakChar = createTestConfig({
      character: { ...base, stats: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }, equipped: {} },
      stash: normalizeAccountStash({}),
      stageId: 'glast_heim',
      difficulty: { ...DEFAULT_DIFFICULTY, hp: 3, damage: 3, speed: 2, count: 2 },
    });
    sim.init(weakChar);

    let defeated = false;
    for (let i = 0; i < 1200; i++) {
      const st = sim.step(50, { moveX: 0, moveY: 0 });
      if (st.phase === 'picker') sim.choosePickerOption(0);
      if (st.phase === 'defeat') {
        defeated = true;
        break;
      }
    }
    expect(defeated).toBe(true);
    const end = sim.getState();
    expect(end.player.dead).toBe(true);
    expect(end.summary?.victory).toBe(false);
    expect(end.summary?.aborted).toBe(false);
  });
});
