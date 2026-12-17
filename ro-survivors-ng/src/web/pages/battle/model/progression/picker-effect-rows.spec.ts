import { expect, it, vi } from 'vitest';
import { normalizeAccountStash } from '@game/inventory';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import {
  DEFAULT_DIFFICULTY, type BattleInitConfig, type BattlePickerChoice, createBattleSimulator,
} from '@game/stages';
import { EquipmentSlotId } from '@game/items';
import { JobId } from '@game/jobs';
import type { RunSnapshotV1 } from '@game';
import { localeFixtureTranslator } from '@web/adapters/locale/testing';
import { pickerActualValues, pickerSkillEffects } from './picker-effect-rows';

/** 建立只含效果描述與目前加成的火箭術升級卡。 */
function upgradeChoice(lines: BattlePickerChoice['lines']): BattlePickerChoice {
  return { id: 'up:firebolt:targets:2', kind: 'upgrade_skill', targetId: 'firebolt', rarity: 2,
    titleKey: 'Fire Bolt', descriptionKey: 'skill.picker.level', icon: 'mg_firebolt', lines };
}

it('缺少戰鬥預覽時保留各項加成，略過快照累計值', () => {
  const choice = upgradeChoice([
    { part: { aspect: 'targets', amount: 2 }, current: 0, base: 0 },
    { part: { aspect: 'dmg', amount: 0.25 }, current: 0.18, base: 0 },
  ]);
  expect(pickerSkillEffects(choice, (key) => key, 'zh-TW')).toEqual({
    effectRows: [
      { label: 'skill.tooltip.targets', amount: '+2' },
      { label: 'global.runItemEffect.damage.label', amount: '+25%' },
    ],
    lines: [],
  });
});

it('舊快照若缺少數值行，從升級欄位恢復，複合片段分列', () => {
  const persisted = { ...upgradeChoice(undefined), aspect: 'count', amount: 1 } as const;
  expect(pickerSkillEffects(persisted, (key) => key, 'en').effectRows).toEqual([
    { label: 'skill.tooltip.targets', amount: '+1' },
  ]);
  const composite = upgradeChoice([{
    part: { aspect: 'targets', amount: 0, parts: [
      { aspect: 'targets', amount: 1 },
      { aspect: 'dmg', amount: 0.18 },
      { aspect: 'effect', amount: 0, text: 'Efecto más fuerte' },
    ] },
    current: 2, base: 0,
  }]);
  expect(pickerSkillEffects(composite, (key) => key, 'en')).toEqual({
    effectRows: [
      { label: 'skill.tooltip.targets', amount: '+1' },
      { label: 'global.runItemEffect.damage.label', amount: '+18%' },
    ],
    lines: ['Efecto más fuerte'],
  });
});

/** 建立可由 v1 手牌走正常選卡入口的測試戰鬥。 */
function battleWithHand(
  choice: BattlePickerChoice, source: 'level' | 'chest' = 'level', weaponItemId?: number, job: JobId = JobId.Mage,
  run?: (snapshot: RunSnapshotV1) => Partial<RunSnapshotV1>,
) {
  const character = createCharacter({ name: 'QA', job, slot: 0, look: DEFAULT_CHARACTER_LOOK,
    stats: initialStats() }, { id: 'qa', createdAt: 1, characters: [] });
  const weapon = weaponItemId === undefined ? undefined : { uid: 'qa-weapon', itemId: weaponItemId, cards: [] };
  const config: BattleInitConfig = {
    character: weapon ? { ...character, equipped: { [EquipmentSlotId.Weapon]: weapon.uid } } : character,
    stash: normalizeAccountStash(weapon ? { inventory: [weapon] } : {}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    testInitialSkills: ['soul_strike', 'fire_wall', 'coldbolt'],
  };
  const sim = createBattleSimulator();
  sim.init(config);
  sim.applyCheat({ kind: 'stat', stat: 'dex', amount: 26 });
  const snapshot = sim.toSnapshot(1);
  const angular = { source, level: 1, choices: [choice], rerollsLeft: 0, banishesLeft: 0, focusesLeft: 0 };
  sim.fromSnapshot({ ...snapshot, ...run?.(snapshot), hand: source === 'chest' ? { chest: [], angular } : { level: [], angular } }, config);
  return sim;
}

it('冰箭術優秀傷害卡以局內傷害卡為基準，即使技能已有有效傷害倍率', () => {
  const choice = { ...upgradeChoice(undefined), targetId: 'coldbolt', aspect: 'dmg', amount: .15, rarity: 1 } as const;
  const sim = battleWithHand(choice);
  const before = sim.toSnapshot(1);
  const preview = sim.previewPickerChoice(choice)!;
  expect(pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', preview).effectRows).toEqual([
    { label: '傷害', amount: '+15%', current: '+0%', after: '+15%' },
  ]);
  expect(sim.toSnapshot(1)).toEqual(before);
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('coldbolt')).toEqual(preview.skill?.after);
});

it('短劍射程卡從局內零加成起算，選取後沿用原有的戰鬥數值', () => {
  const choice = { ...upgradeChoice(undefined), id: 'up:atk_dagger:reach:1', targetId: 'atk_dagger',
    aspect: 'reach', amount: .15, rarity: 1 } as const;
  const sim = battleWithHand(choice, 'level', 1201);
  const preview = sim.previewPickerChoice(choice)!;
  const translate = localeFixtureTranslator('zh-TW');
  expect(pickerSkillEffects(choice, translate, 'zh-TW', preview).effectRows).toEqual([
    { label: '近戰攻擊範圍', amount: '+15%', current: '+0%', after: '+15%' },
  ]);
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('atk_dagger')).toEqual(preview.skill?.after);
});

it('短劍史詩傷害卡顯示卡片面額，並沿用原本的戰鬥預覽', () => {
  const choice = { ...upgradeChoice(undefined), id: 'up:atk_dagger:dmg:3', targetId: 'atk_dagger',
    aspect: 'dmg', amount: .45, rarity: 3 } as const;
  const sim = battleWithHand(choice, 'level', 1201, JobId.Swordsman);
  sim.applyCheat({ kind: 'lv', amount: 5 });
  const before = sim.toSnapshot(1);
  const preview = sim.previewPickerChoice(choice)!;
  expect(pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', preview).effectRows).toEqual([
    { label: '傷害', amount: '+45%', current: '+0%', after: '+45%' },
  ]);
  expect(sim.toSnapshot(1)).toEqual(before);
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('atk_dagger')).toEqual(preview.skill?.after);
});

it.each([
  [.60, '+60%', '+75%', undefined],
  [2.10, '+210%', '+225%', '實際 +222%'],
] as const)('冰箭術已有 %f 局內傷害，選卡顯示原始累計及遞減值', (raw, current, after, annotation) => {
  const choice = { ...upgradeChoice(undefined), targetId: 'coldbolt', aspect: 'dmg', amount: .15, rarity: 1 } as const;
  const sim = battleWithHand(choice, 'level', undefined, JobId.Mage, (snapshot) => ({
    weapons: snapshot.weapons.map((weapon) => weapon.id === 'coldbolt'
      ? { ...weapon, history: [{ aspect: 'dmg', amount: raw, rarity: 1 }] } : weapon),
  }));
  const copy = pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', sim.previewPickerChoice(choice));
  expect(copy.effectRows).toEqual([{ label: '傷害', amount: '+15%', current, after, ...(annotation && { annotation }) }]);
});

it('舊寶箱僅剩神器時直接恢復戰鬥', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'run_item:g_war:0', kind: 'run_item', targetId: 'g_war',
    descriptionKey: 'deity', amount: 10, rarity: 0,
  };
  const sim = battleWithHand(choice, 'chest');
  expect(sim.getState().pendingPicker).toBeNull();
  expect(sim.getState().phase).toBe('running');
  expect(sim.previewPickerChoice(choice)).toBeFalsy();
});

it('普通聖靈召喚卡不顯示每擊傷害，也不將零面額當作額外詞綴', () => {
  const choice = { ...upgradeChoice(undefined), targetId: 'soul_strike', rarity: 0, aspect: 'dmg', amount: 0 } as const;
  const sim = battleWithHand(choice);
  const preview = sim.previewPickerChoice(choice)!;
  const t = localeFixtureTranslator('zh-TW');
  const before = preview.skill!.before!.damagePerHit;
  const after = preview.skill!.after.damagePerHit;
  expect(after).toBeCloseTo(before);
  const format = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 });
  void format;
  expect(pickerActualValues(choice, t, 'zh-TW', preview)).toEqual([]);
  expect(pickerSkillEffects(choice, t, 'zh-TW', preview).effectRows).toEqual([]);
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('soul_strike')).toEqual(preview.skill!.after);
});

it('聖靈召喚目標數使用卡片累計 0 → 1，預覽不改動目前戰鬥', () => {
  const choice = { ...upgradeChoice(undefined), targetId: 'soul_strike', aspect: 'count', amount: 1 } as const;
  const sim = battleWithHand(choice);
  const before = sim.toSnapshot(1);
  const preview = sim.previewPickerChoice(choice)!;
  const copy = pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', preview);
  expect(pickerActualValues(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', preview)).not.toContain('目標數 1 → 2');
  expect(copy.effectRows).toEqual([{ label: '目標數', amount: '+1', current: '0', after: '1' }]);
  expect(sim.toSnapshot(1)).toEqual(before);
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('soul_strike')).toEqual(preview.skill?.after);
});

it('西文投射物卡只在括號外顯示正號，並使用續玩卡片累計', () => {
  const choice = { ...upgradeChoice(undefined), targetId: 'shield_bash', aspect: 'count', amount: 1 } as const;
  const sim = battleWithHand(choice, 'level', undefined, JobId.Swordsman, (snapshot) => ({
    slots: [...snapshot.slots, 'shield_bash'],
    weapons: [
      ...snapshot.weapons,
      { id: 'shield_bash', history: [{ aspect: 'count', amount: 2, rarity: 1 }] },
    ],
  }));
  const copy = pickerSkillEffects(choice, localeFixtureTranslator('es'), 'es', sim.previewPickerChoice(choice));
  expect(copy.effectRows).toEqual([{ label: 'Proyectiles', amount: '+1', current: '2', after: '3' }]);
});

it('被動技能的額外投射物採無正號的累計格式', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'passive_up:making_arrow:0', kind: 'passive', targetId: 'making_arrow',
    passiveBonuses: { extraProjectiles: 1 },
  };
  const sim = battleWithHand(choice);
  const copy = pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', sim.previewPickerChoice(choice));
  expect(copy.effectRows).toEqual([{ label: '投射物數', amount: '+1', current: '0', after: '1' }]);
});

it('技能冷卻顯示局內冷卻百分點，選取後仍以毫秒計算戰鬥冷卻', () => {
  const choice = { ...upgradeChoice(undefined), targetId: 'fire_wall', aspect: 'cd', amount: .06 } as const;
  const sim = battleWithHand(choice, 'level', undefined, JobId.Mage, (snapshot) => ({
    weapons: snapshot.weapons.map((weapon) => weapon.id === 'fire_wall'
      ? { ...weapon, history: [{ aspect: 'cd', amount: .06, rarity: 1 }] } : weapon),
  }));
  const preview = sim.previewPickerChoice(choice)!;
  const before = preview.skill!.before!.cooldownMs;
  const after = preview.skill!.after.cooldownMs;
  const copy = pickerSkillEffects(choice, (key) => key, 'en', preview);
  expect(copy.effectRows[0]).toMatchObject({ amount: '+6%', current: '6%', after: '12%' });
  expect(after).toBeLessThan(before);
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('fire_wall')?.cooldownMs).toBe(after);
});

it('寶箱料理只比較本局 DEX 卡片的點數', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'run_item:d_dex:0', kind: 'run_item', targetId: 'd_dex',
    descriptionKey: 'dish', amount: 1, rarity: 0,
  };
  const sim = battleWithHand(choice, 'chest');
  const before = sim.getState().player.stats.dex;
  const preview = sim.previewPickerChoice(choice)!;
  const copy = pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', preview);
  expect(copy.effectRows).toEqual([{ label: 'DEX', amount: '+1', current: '0', after: '1' }]);
  expect(sim.getState().player.stats.dex).toBe(before);
  expect(sim.choosePickerOption(0).player.stats.dex).toBe(preview.player?.after.stats.dex);
});

it('新學技能直接顯示初始目標數和每目標發數', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'new:firebolt', kind: 'new_skill', targetId: 'firebolt',
  };
  const sim = battleWithHand(choice);
  const copy = pickerSkillEffects(choice, (key) => key, 'en', sim.previewPickerChoice(choice));
  expect(copy.effectRows).toEqual([
    { label: 'skill.tooltip.targets', amount: '1' },
    { label: 'skill.tooltip.hitsPerTarget', amount: '1' },
  ]);
});

it('複合被動效果比較全域傷害加成與最大生命，並與確認後數值相符', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'passive_up:pushcart:0', kind: 'passive', targetId: 'pushcart',
    passiveBonuses: { damageMult: .05, maxHp: 15 },
  };
  const sim = battleWithHand(choice);
  const preview = sim.previewPickerChoice(choice)!;
  const copy = pickerSkillEffects(choice, (key) => key, 'zh-TW', preview);
  expect(copy.effectRows).toEqual([
    { label: 'global.runItemEffect.damage.label', amount: '+5%', current: '+0%', after: '+5%' },
    { label: 'global.runItemEffect.maxHp.label', amount: '+15', current: '0', after: '15' },
  ]);
  expect(sim.choosePickerOption(0).player.stats).toEqual(preview.player!.after.stats);
});

it('普通吸血祝福保留每瓶與既有祝福的百分點小數', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'run_item:b_lifesteal:0', kind: 'run_item', targetId: 'b_lifesteal',
    descriptionKey: 'blessing', amount: .001, rarity: 0,
  };
  const sim = battleWithHand(choice, 'chest', undefined, JobId.Mage, () => ({
    runItems: [['blessing', { item: 'b_lifesteal', vals: [.0015], quality: 1 }]],
  }));
  const copy = pickerSkillEffects(choice, (key) => key, 'zh-TW', sim.previewPickerChoice(choice));
  expect(copy.effectRows[0]).toMatchObject({ amount: '+0.1%', current: '+0.15%', after: '+0.25%' });
});

it('全域傷害合計舊版被動與已選的寶箱卡，排除神器', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'run_item:p_dmg:0', kind: 'run_item', targetId: 'p_dmg',
    descriptionKey: 'potion', amount: .10, rarity: 0,
  };
  const sim = battleWithHand(choice, 'chest', undefined, JobId.Swordsman, () => ({
    passives: [['sword_mastery', 2]],
    runItems: [
      ['blessing', { item: 'b_dmg', vals: [.20, .25], quality: 1 }],
      ['deity', { item: 'g_war', vals: [15], quality: 1 }],
    ],
  }));
  const copy = pickerSkillEffects(choice, (key) => key, 'en', sim.previewPickerChoice(choice));
  expect(copy.effectRows[0]).toMatchObject({ amount: '+10%', current: '+61%', after: '+71%' });
});

it.each([
  ['p_cd', .06, '+6', '6', '12'],
  ['p_pickup', 2, '+2 公尺', '2 公尺', '4 公尺'],
  ['p_speed', .10, '+10%', '+10%', '+20%'],
  ['e_crit', .05, '+5%', '+5%', '+10%'],
  ['e_armor', .05, '-5%', '-5%', '-10%'],
] as const)('寶箱 %s 以卡片原有單位比較前後累計', (item, amount, display, current, after) => {
  const slot = item.startsWith('p_') ? 'potion' : 'elixir';
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: `run_item:${item}:0`, kind: 'run_item', targetId: item,
    descriptionKey: slot, amount, rarity: 0,
  };
  const sim = battleWithHand(choice, 'chest', undefined, JobId.Mage, () => ({
    runItems: [[slot, { item, vals: [amount], quality: 0 }]],
  }));
  const copy = pickerSkillEffects(choice, (key) => key, 'zh-TW', sim.previewPickerChoice(choice));
  expect(copy.effectRows[0]).toMatchObject({ amount: display, current, after });
});

it.each([
  { vals: [], current: '+0%', after: '+10%' },
  { vals: [.1], current: '+10%', after: '+20%' },
  { vals: [.15, .15], current: '+30%', after: '+40%' },
])('貪婪祕藥從 $current 預覽本局卡片累計至 $after', ({ vals, current, after }) => {
  const item = 'elixir_greed';
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: `run_item:${item}:0`, kind: 'run_item', targetId: item,
    descriptionKey: 'bag1', amount: .1, rarity: 0,
  };
  const sim = battleWithHand(choice, 'chest', undefined, JobId.Mage, () => ({
    runItems: vals.length ? [['bag1', { item, vals, quality: 1 }]] : [],
  }));
  const copy = pickerSkillEffects(choice, (key) => key, 'zh-TW', sim.previewPickerChoice(choice));
  expect(copy.effectRows[0]).toMatchObject({ amount: '+10%', current, after });
});

it.each([
  { vals: [], current: '+0%', after: '+8%' },
  { vals: [.05], current: '+5%', after: '+13%' },
  { vals: [.075, .075], current: '+16%', after: '+24%' },
])('崇高祕藥從 $current 預覽本局卡片累計至 $after', ({ vals, current, after }) => {
  const item = 'elixir_exalted';
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: `run_item:${item}:1`, kind: 'run_item', targetId: item,
    descriptionKey: 'bag1', amount: .075, rarity: 1,
  };
  const sim = battleWithHand(choice, 'chest', undefined, JobId.Mage, () => ({
    runItems: vals.length ? [['bag1', { item, vals, quality: 1 }]] : [],
  }));
  const copy = pickerSkillEffects(choice, (key) => key, 'zh-TW', sim.previewPickerChoice(choice));
  expect(copy.effectRows[0]).toMatchObject({ amount: '+8%', current, after });
});
