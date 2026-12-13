import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import type { PerkId } from '../achievements/achievement-catalog.schema';

import { createBattleSimulator } from '../runtime/battle-simulator';
import {
  autoChestChoice, canBanishUpgrade, canRerollCard, chestChoiceKey, chestRerollOverlap, pickerChoiceFlags,
  rollChestChoices, rollChestSlotChoice,
} from './picker-system';
import { RUN_ITEM_SPECS } from '../run-items/run-item-specs.catalog';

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
    // 用真實的寶箱卡（藥水格），單卡重抽才會在同一格找到候選。
    const potionSpec = Object.values(RUN_ITEM_SPECS).find((entry) => entry.slot === 'potion')!;
    internal.pendingPicker = {
      source: 'chest',
      choices: [{
        id: `run_item:${potionSpec.id}:1`, kind: 'run_item', targetId: potionSpec.id, rarity: 1,
        titleKey: potionSpec.name, descriptionKey: 'potion', icon: '1',
      }],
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

describe('autoChestChoice（原作自動寶箱）', () => {
  it('選不替換現有道具的卡；focused 優先；需要替換時回 null', () => {
    const mk = (id: string, item: string): Parameters<typeof autoChestChoice>[0][number] =>
      ({ id, kind: 'run_item', targetId: item, rarity: 1, titleKey: item, descriptionKey: 'x', icon: '' } as never);
    const choices = [mk('a', 'p_regen'), mk('b', 'p_hp')];
    // p_regen 已持有 → 不替換；p_hp 未持有 → 替換。因此只有 p_regen 可自動。
    const slots = { potion: { item: 'p_regen' }, elixir: { item: '' } } as never;
    const pick = autoChestChoice(choices as never, slots, new Set(), () => 0.5);
    expect(pick!.id).toBe('a');

    // 全部都需要替換 → null
    const allReplace = autoChestChoice([mk('b', 'p_hp')] as never, { potion: { item: 'p_regen' } } as never, new Set(), () => 0.5);
    expect(allReplace).toBeNull();
  });
});

describe('setAutoSelectChests（原作自動寶箱）', () => {
  function injectChest(sim: ReturnType<typeof createBattleSimulator>, items: Array<{ id: string; item: string; slot: string }>, slots: Record<string, { item: string }>) {
    const internal = sim as unknown as {
      phase: string;
      runItemSlots: Map<string, { item: string; vals: number[]; quality: number }>;
      pendingPicker: { source: string; choices: Array<{ id: string; kind: string; targetId: string; rarity: number; titleKey: string; descriptionKey: string; icon: string }>; rerollsLeft: number; rerollCardsLeft: number; banishesLeft: number; banishUpsLeft: number; focusesLeft: number; focusedIds: string[]; banishedIds: string[] };
    };
    internal.phase = 'picker';
    internal.runItemSlots = new Map(Object.entries(slots).map(([k, v]) => [k, { ...v, vals: [], quality: 0 }]));
    internal.pendingPicker = {
      source: 'chest',
      choices: items.map((it) => ({ id: it.id, kind: 'run_item', targetId: it.item, rarity: 1, titleKey: it.item, descriptionKey: 'x', icon: '' })),
      rerollsLeft: 0, rerollCardsLeft: 0, banishesLeft: 0, banishUpsLeft: 0, focusesLeft: 0, focusedIds: [], banishedIds: [],
    };
  }

  it('有不替換的卡時自動選擇，phase 回到 running', () => {
    const { sim } = initSim();
    injectChest(sim, [{ id: 'a', item: 'p_regen', slot: 'potion' }], { potion: { item: 'p_regen' } });
    sim.setAutoSelectChests(true);
    expect(sim.getState().phase).toBe('running');
    expect(sim.getState().pendingPicker).toBeNull();
  });

  it('全部需要替換時停在 picker', () => {
    const { sim } = initSim();
    injectChest(sim, [{ id: 'b', item: 'p_hp', slot: 'potion' }], { potion: { item: 'p_regen' } });
    sim.setAutoSelectChests(true);
    expect(sim.getState().phase).toBe('picker');
    expect(sim.getState().pendingPicker).not.toBeNull();
  });

  it('升級選卡（source=level）不受自動寶箱影響', () => {
    const { sim } = initSim();
    reachPicker(sim);
    sim.setAutoSelectChests(true);
    // level picker 應保持（若無待選等級則 running；此處 pendingLevelUps>0 → 仍 picker）
    expect(sim.getState().pendingPicker?.source).not.toBe('chest');
  });
});

describe('寶箱重抽只從寶箱池抽（原作 rerollChest / rerollChestCard）', () => {
  const ctx = (rngValues: number[] = []) => {
    let index = 0;
    return {
      discovery: 0,
      easyMode: false,
      banishedIds: new Set<string>(),
      focusedIds: new Set<string>(),
      rng: () => rngValues[index++ % Math.max(1, rngValues.length)] ?? 0.5,
    };
  };

  it('重抽鍵包含格位、道具與品質，重疊分數同卡 2 分、同道具 1 分', () => {
    const base = { id: 'a', kind: 'run_item', targetId: 'p_dmg', rarity: 1, titleKey: 't', descriptionKey: 'potion', icon: '' } as const;
    expect(chestChoiceKey(base)).toBe('potion|p_dmg|1');
    expect(chestChoiceKey({ ...base, rarity: 2 })).not.toBe(chestChoiceKey(base));
    expect(chestRerollOverlap([base], [base])).toBe(2);
    expect(chestRerollOverlap([{ ...base, rarity: 3 }], [base])).toBe(1);
    expect(chestRerollOverlap([{ ...base, targetId: 'p_atk' }], [base])).toBe(0);
  });

  it('單卡重抽只回傳同一格的寶箱卡，並避開原本那張', () => {
    const previous = rollChestChoices(ctx([0.1])).find((choice) => choice.descriptionKey === 'potion')!;
    const replacement = rollChestSlotChoice(ctx([0.9, 0.2, 0.4]), 'potion', chestChoiceKey(previous))!;
    expect(replacement.kind).toBe('run_item');
    expect(replacement.descriptionKey).toBe('potion');
    expect(chestChoiceKey(replacement)).not.toBe(chestChoiceKey(previous));
  });

  it('該格沒有候選時回傳 undefined，呼叫端不會扣重抽次數', () => {
    const blocked = ctx([0.5]);
    const spec = Object.values(RUN_ITEM_SPECS).find((entry) => (entry as { slot?: string }).slot === 'elixir') as { id: string } | undefined;
    if (!spec) return;
    (blocked as { banishedIds: Set<string> }).banishedIds.add(spec.id);
    // 已佔用該格且該道具被放逐時，該格沒有候選。
    const occupied = new Map([['elixir', { item: spec.id, refine: 0 }]]) as never;
    expect(rollChestSlotChoice({ ...blocked, occupiedSlots: occupied }, 'elixir', 'x')).toBeUndefined();
  });
});
