import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { PerkId } from '@entities/achievement';

import { createBattleSimulator } from './battle-simulator';
import { canBanishUpgrade, canRerollCard, pickerChoiceFlags } from './picker-system';

function initSim(perks: readonly PerkId[] = ['reroll', 'banish', 'focus', 'reroll_card', 'banish_up']) {
  const sim = createBattleSimulator();
  const character = createCharacter(
    { name: 'PickerTester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'picker-controller', createdAt: 1, characters: [] },
  );
  const cfg = {
    character,
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    activePerks: perks,
  };
  sim.init(cfg);
  return { sim, cfg };
}

function reachPicker(sim: ReturnType<typeof createBattleSimulator>) {
  (sim as unknown as { gainRunExp: (exp: number) => void }).gainRunExp(1_000_000);
  sim.step(50, { moveX: 0, moveY: 0 });
  return sim.getState().pendingPicker;
}

describe('選卡控制器（reroll_card / banish_up / autoSkills）', () => {
  it('單卡重抽換掉該卡並扣 reroll_card（非 reroll）', () => {
    const { sim } = initSim();
    const picker = reachPicker(sim);
    expect(picker).not.toBeNull();
    const idx = picker!.choices.findIndex((c) => canRerollCard(c));
    if (idx < 0) return;
    const before = picker!.choices[idx]!;
    const beforeCount = picker!.rerollCardsLeft;
    const after = sim.rerollCard(idx).pendingPicker!;
    expect(after.rerollCardsLeft).toBe(beforeCount - 1);
    expect(after.choices[idx]!.id).not.toBe(before.id);
  });

  it('新卡（new_skill）不可重抽', () => {
    const { sim } = initSim();
    const picker = reachPicker(sim)!;
    const newIdx = picker.choices.findIndex((c) => c.kind === 'new_skill');
    if (newIdx < 0) return; // 本局未抽到新技能卡則略過
    expect(canRerollCard(picker.choices[newIdx]!)).toBe(false);
  });

  it('單項強化放逐後該強化不再出現並扣 banish_up', () => {
    const { sim } = initSim();
    const picker = reachPicker(sim)!;
    const upIdx = picker.choices.findIndex((c) => c.aspect !== undefined && canBanishUpgrade(c));
    if (upIdx < 0) return;
    const target = picker.choices[upIdx]!;
    const after = sim.banishUpgrade(upIdx).pendingPicker!;
    expect(after.banishUpsLeft).toBe(0);
    expect(after.choices[upIdx]!.aspect).not.toBe(target.aspect);
  });

  it('傳奇（rarity>=4）不可放逐強化', () => {
    expect(canBanishUpgrade({ kind: 'upgrade_skill', targetId: 'bash', rarity: 4, aspect: 'dmg', id: 'x', titleKey: 'x', descriptionKey: 'x', icon: '' })).toBe(false);
  });

  it('開啟自動技能後升級選卡自動選第一張（單次升級）', () => {
    const { sim } = initSim();
    // 只升一級（不觸發 Lv20 Deity 選單）
    (sim as unknown as { gainRunExp: (exp: number) => void }).gainRunExp(20);
    sim.step(50, { moveX: 0, moveY: 0 });
    sim.setAutoSelectSkills(true);
    const state = sim.getState();
    expect(state.phase).toBe('running');
    expect(state.pendingPicker).toBeNull();
  });
});

describe('續戰舊快照相容與自動技能範圍', () => {
  it('讀取沒有 rerollCardsLeft/banishUpsLeft 的舊快照後，次數預設自 perksLeft 且可重抽', () => {
    const { sim, cfg } = initSim();
    // 注入寶箱選卡（run_item 永遠可重抽）
    const internal = sim as unknown as {
      pendingPicker: { source: string; choices: Array<{ id: string; kind: string; targetId: string; rarity: number; titleKey: string; descriptionKey: string; icon: string; aspect?: string; amount?: number }>; chestCost?: number; rerollsLeft: number; rerollCardsLeft: number; banishesLeft: number; banishUpsLeft: number; focusesLeft: number; focusedIds: string[]; banishedIds: string[] };
      phase: string;
    };
    internal.pendingPicker = {
      source: 'chest',
      choices: [{ id: 'run_item:p_regen:1', kind: 'run_item', targetId: 'p_regen', rarity: 1, titleKey: 'p', descriptionKey: 'p', icon: '1' }],
      rerollsLeft: 0, rerollCardsLeft: 1, banishesLeft: 0, banishUpsLeft: 1, focusesLeft: 0, focusedIds: [], banishedIds: [],
    };
    internal.phase = 'picker';
    // 模擬舊快照：移除新欄位
    const snap = sim.toSnapshot(0);
    const angular = (snap.hand as { angular: Record<string, unknown> }).angular;
    delete angular['rerollCardsLeft'];
    delete angular['banishUpsLeft'];
    sim.fromSnapshot(snap, cfg);
    const restored = sim.getState().pendingPicker!;
    expect(restored.rerollCardsLeft).toBe(1);
    expect(restored.banishUpsLeft).toBe(1);
    const after = sim.rerollCard(0).pendingPicker!;
    expect(after.rerollCardsLeft).toBe(0);
  });

  it('開啟自動技能時，寶箱選卡（source=chest）不會自動選擇', () => {
    const { sim } = initSim();
    // 直接注入寶箱選卡
    (sim as unknown as {
      pendingPicker: { source: string; choices: unknown[]; level?: number; chestCost?: number; rerollsLeft: number; rerollCardsLeft: number; banishesLeft: number; banishUpsLeft: number; focusesLeft: number; focusedIds: string[]; banishedIds: string[] };
      phase: string;
    }).pendingPicker = {
      source: 'chest', choices: [{ id: 'run_item:p_regen:1', kind: 'run_item', targetId: 'p_regen', rarity: 1, titleKey: 'p', descriptionKey: 'p', icon: '1' }],
      rerollsLeft: 0, rerollCardsLeft: 0, banishesLeft: 0, banishUpsLeft: 0, focusesLeft: 0, focusedIds: [], banishedIds: [],
    };
    (sim as unknown as { phase: string }).phase = 'picker';
    sim.setAutoSelectSkills(true);
    expect(sim.getState().phase).toBe('picker');
  });
});

describe('pickerChoiceFlags／noBanUpgrade（原作 canRerollCard/canBanishUpgrade/rollTower）', () => {
  it('新卡不可重抽／放逐，noBanUp 為 false', () => {
    const flags = pickerChoiceFlags({ id: 'x', kind: 'new_skill', targetId: 'bash', rarity: 0, titleKey: 'x', descriptionKey: 'x', icon: '' });
    expect(flags).toEqual({ canReroll: false, canBanishUpgrade: false, noBanUp: false });
  });

  it('可重抽／放逐的強化卡（有 aspect 且非傳奇）', () => {
    const flags = pickerChoiceFlags({ id: 'x', kind: 'upgrade_skill', targetId: 'bash', rarity: 1, aspect: 'dmg', titleKey: 'x', descriptionKey: 'x', icon: '' }, { id: 'bash', mods: { dmg: 0, cd: 0 } as never });
    expect(flags.canReroll).toBe(true);
    expect(flags.canBanishUpgrade).toBe(true);
  });

  it('傳奇（rarity>=4）不可放逐強化', () => {
    const flags = pickerChoiceFlags({ id: 'x', kind: 'upgrade_skill', targetId: 'bash', rarity: 4, aspect: 'dmg', titleKey: 'x', descriptionKey: 'x', icon: '' }, { id: 'bash', mods: { dmg: 0 } as never });
    expect(flags.canBanishUpgrade).toBe(false);
  });
});
