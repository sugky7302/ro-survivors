import { expect, it, vi } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { EquipmentSlotId } from '@entities/item';
import { JobId } from '@entities/job';
import { localeFixtureTranslator } from '@shared/lib/i18n/testing';
import { createBattleSimulator } from './battle-simulator';
import type { BattleInitConfig, BattlePickerChoice } from './battle-state';
import { pickerSkillEffects } from './picker-effect-rows';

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

it.each([
  ['coldbolt', 'global.runItemEffect.damage.label', '+15%', 'coldBolt', { chance: 20 }],
  ['fire_wall', 'skill.upgradeEffect.duration', '+25%', 'fireWall', undefined],
  ['thunderstorm', 'global.runItemEffect.area.label', '+12%', 'thunderstorm', { damage: 15 }],
  ['firebolt', 'global.runItemEffect.damage.label', '+15%', 'fireBolt', { bonus: 1, seconds: 4, cap: 20 }],
  ['atk_rod', 'global.runItemEffect.haste.label', '+5%', 'basic', { bonus: 5 }],
] as const)('神祇卡 %s 產生正式效果列與技能專屬說明', (skillId, label, amount, description, args) => {
  const choice: BattlePickerChoice = {
    id: 'deity:' + skillId, kind: 'deity', targetId: skillId, rarity: 4,
    titleKey: skillId, descriptionKey: 'skill.picker.chooseDeity', descriptionArgs: { n: 1 }, icon: '',
  };
  const translate = vi.fn((key: string) => key);
  const copy = pickerSkillEffects(choice, translate, 'zh-TW');
  expect(copy.effectRows).toEqual(expect.arrayContaining([expect.objectContaining({ label, amount })]));
  expect(copy.lines).toEqual(['battle.skillDeity.' + description]);
  if (args) expect(translate).toHaveBeenCalledWith('battle.skillDeity.' + description, args);
});

it('無專屬效果的技能神祇卡以數值列說明加成', () => {
  const choice: BattlePickerChoice = {
    id: 'deity:mammonite', kind: 'deity', targetId: 'mammonite', rarity: 4,
    titleKey: 'mammonite', descriptionKey: 'skill.picker.chooseDeity', descriptionArgs: { n: 3 }, icon: '',
  };
  expect(pickerSkillEffects(choice, (key) => key, 'zh-TW')).toMatchObject({
    lines: [],
    effectRows: expect.arrayContaining([expect.objectContaining({ amount: '+60%' })]),
  });
});

/** 建立可由 v1 手牌走正常選卡入口的測試戰鬥。 */
function battleWithHand(
  choice: BattlePickerChoice, source: 'level' | 'chest' = 'level', weaponItemId?: number, job: JobId = JobId.Mage,
) {
  const character = createCharacter({ name: 'QA', job, slot: 0, look: DEFAULT_CHARACTER_LOOK,
    stats: initialStats() }, { id: 'qa', createdAt: 1, characters: [] });
  const weapon = weaponItemId === undefined ? undefined : { uid: 'qa-weapon', itemId: weaponItemId, cards: [] };
  const config: BattleInitConfig = {
    character: weapon ? { ...character, equipped: { [EquipmentSlotId.Weapon]: weapon.uid } } : character,
    stash: normalizeAccountStash(weapon ? { inventory: [weapon] } : {}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    testInitialSkills: ['soul_strike', 'fire_wall'],
  };
  const sim = createBattleSimulator();
  sim.init(config);
  sim.applyCheat({ kind: 'stat', stat: 'dex', amount: 26 });
  const snapshot = sim.toSnapshot(1);
  const angular = { source, level: 1, choices: [choice], rerollsLeft: 0, banishesLeft: 0, focusesLeft: 0 };
  sim.fromSnapshot({ ...snapshot, hand: source === 'chest' ? { chest: [], angular } : { level: [], angular } }, config);
  return sim;
}

it('短劍射程卡以實際射程顯示加成和前後值，選取後沿用同一數值', () => {
  const choice = { ...upgradeChoice(undefined), id: 'up:atk_dagger:reach:1', targetId: 'atk_dagger',
    aspect: 'reach', amount: .15, rarity: 1 } as const;
  const sim = battleWithHand(choice, 'level', 1201);
  const preview = sim.previewPickerChoice(choice)!;
  const translate = localeFixtureTranslator('zh-TW');
  expect(pickerSkillEffects(choice, translate, 'zh-TW', preview).effectRows).toEqual([
    { label: '近戰攻擊範圍', amount: '+15%', current: '100%', after: '115%' },
  ]);
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('atk_dagger')).toEqual(preview.skill?.after);
});

it('短劍史詩傷害卡顯示有效倍率的差，並沿用原本的戰鬥預覽', () => {
  const choice = { ...upgradeChoice(undefined), id: 'up:atk_dagger:dmg:3', targetId: 'atk_dagger',
    aspect: 'dmg', amount: .45, rarity: 3 } as const;
  const sim = battleWithHand(choice, 'level', 1201, JobId.Swordsman);
  sim.applyCheat({ kind: 'lv', amount: 5 });
  const before = sim.toSnapshot(1);
  const preview = sim.previewPickerChoice(choice)!;
  expect(pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', preview).effectRows).toEqual([
    { label: '傷害', amount: '+51%', current: '112%', after: '163%' },
  ]);
  expect(sim.toSnapshot(1)).toEqual(before);
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('atk_dagger')).toEqual(preview.skill?.after);
});

it.each([
  [.12, .624, '162%', '+50%'],
  [.124, .628, '163%', '+51%'],
] as const)('短劍傷害加成由 %f 至 %f，以已取整的倍率相減', (before, after, displayAfter, amount) => {
  const choice = { ...upgradeChoice(undefined), id: 'up:atk_dagger:dmg:3', targetId: 'atk_dagger',
    aspect: 'dmg', amount: .45, rarity: 3 } as const;
  const skill = battleWithHand(choice, 'level', 1201).getSkillTooltipStats('atk_dagger')!;
  const copy = pickerSkillEffects(choice, (key) => key, 'en', {
    skill: { before: { ...skill, damageBonus: before }, after: { ...skill, damageBonus: after } },
  });
  expect(copy.effectRows[0]).toMatchObject({ amount, current: '112%', after: displayAfter });
});

it('神器同列顯示乘算的傷害差值和既有的加算暴擊率', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'run_item:g_war:0', kind: 'run_item', targetId: 'g_war',
    descriptionKey: 'deity', amount: 10, rarity: 0,
  };
  const sim = battleWithHand(choice, 'chest');
  sim.applyCheat({ kind: 'lv', amount: 5 });
  const copy = pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', sim.previewPickerChoice(choice));
  expect(copy.effectRows[0]).toMatchObject({ amount: '+11%', current: '12%', after: '23%' });
  expect(copy.effectRows[1]).toMatchObject({ amount: '+1%' });
});

it('聖靈召喚目標數使用實際的 1 → 2，預覽不改動目前戰鬥', () => {
  const choice = { ...upgradeChoice(undefined), targetId: 'soul_strike', aspect: 'count', amount: 1 } as const;
  const sim = battleWithHand(choice);
  const before = sim.toSnapshot(1);
  const preview = sim.previewPickerChoice(choice)!;
  const copy = pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', preview);
  expect(copy.effectRows).toEqual([{ label: '目標數', amount: '+1', current: '1', after: '2' }]);
  expect(sim.toSnapshot(1)).toEqual(before);
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('soul_strike')).toEqual(preview.skill?.after);
});

it('冷卻顯示取整後的秒差，並保留西文的小數分隔符號', () => {
  const choice = { ...upgradeChoice(undefined), targetId: 'fire_wall', aspect: 'cd', amount: .2 } as const;
  const sim = battleWithHand(choice);
  const preview = sim.previewPickerChoice(choice)!;
  const before = preview.skill!.before!.cooldownMs;
  const after = preview.skill!.after.cooldownMs;
  const copy = pickerSkillEffects(choice, localeFixtureTranslator('es'), 'es', preview);
  expect(after).toBeLessThan(before);
  const delta = (Math.round(after / 100) - Math.round(before / 100)) / 10;
  expect(copy.effectRows[0]).toMatchObject({
    amount: `${delta.toLocaleString('es-ES')} s`,
    current: expect.stringMatching(/,\d s$/),
    after: expect.stringMatching(/,\d s$/),
  });
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('fire_wall')?.cooldownMs).toBe(after);
});

it('寶箱料理比較角色的實際 DEX 並與確認後相符', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'run_item:d_dex:0', kind: 'run_item', targetId: 'd_dex',
    descriptionKey: 'dish', amount: 1, rarity: 0,
  };
  const sim = battleWithHand(choice, 'chest');
  const before = sim.getState().player.stats.dex;
  const preview = sim.previewPickerChoice(choice)!;
  const copy = pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', preview);
  expect(copy.effectRows).toEqual([{ label: 'DEX', amount: '+1', current: String(before), after: String(before + 1) }]);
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
    { label: 'global.runItemEffect.damage.label', amount: '+5%', current: '0%', after: '5%' },
    { label: 'global.runItemEffect.maxHp.label', amount: '+15', current: expect.stringMatching(/^\d+$/), after: expect.stringMatching(/^\d+$/) },
  ]);
  expect(sim.choosePickerOption(0).player.stats).toEqual(preview.player!.after.stats);
});

it('技能神祇的時間加成與實際持續時間採用同一套規則', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'deity:fire_wall', kind: 'deity', targetId: 'fire_wall', descriptionArgs: { n: 1 },
  };
  const sim = battleWithHand(choice);
  const preview = sim.previewPickerChoice(choice)!;
  const copy = pickerSkillEffects(choice, localeFixtureTranslator('zh-TW'), 'zh-TW', preview);
  const [before, after] = [preview.skill!.before!, preview.skill!.after].map((stats) => {
    const row = stats.detail.find((stat) => stat.labelKey === 'skill.tooltip.duration')!;
    return Math.round(('value' in row ? row.value : NaN) * 10);
  });
  expect(copy.effectRows).toContainEqual({
    label: '持續時間', amount: `+${(after - before) / 10} 秒`,
    current: `${(before / 10).toFixed(1)} 秒`, after: `${(after / 10).toFixed(1)} 秒`,
  });
  sim.choosePickerOption(0);
  expect(sim.getSkillTooltipStats('fire_wall')).toEqual(preview.skill?.after);
});

it.each([['p_dmg', 'damageMult'], ['p_speed', 'speedMult']] as const)(
  '寶箱 %s 比較與角色資訊一致的零基準加成', (targetId, stat) => {
    const choice: BattlePickerChoice = {
      ...upgradeChoice(undefined), id: `run_item:${targetId}:0`, kind: 'run_item', targetId,
      descriptionKey: 'potion', amount: .10, rarity: 0,
    };
    const sim = battleWithHand(choice, 'chest');
    const before = sim.statBreakdown().find(({ key }) => key === stat)!.total;
    const copy = pickerSkillEffects(choice, (key) => key, 'en', sim.previewPickerChoice(choice));
    sim.choosePickerOption(0);
    const after = sim.statBreakdown().find(({ key }) => key === stat)!.total;
    expect(copy.effectRows[0]).toMatchObject({ amount: '+10%', current: `${before}%`, after: `${after}%` });
  },
);

it('全域傷害低於基準時顯示負百分比', () => {
  const choice: BattlePickerChoice = {
    ...upgradeChoice(undefined), id: 'passive_up:pushcart:0', kind: 'passive', targetId: 'pushcart',
    passiveBonuses: { damageMult: .05, maxHp: 15 },
  };
  const { player } = battleWithHand(choice).previewPickerChoice(choice)!;
  const copy = pickerSkillEffects(choice, (key) => key, 'en', {
    player: {
      before: { ...player!.before, stats: { ...player!.before.stats, damageMult: .92 } },
      after: { ...player!.after, stats: { ...player!.after.stats, damageMult: .97 } },
    },
  });
  expect(copy.effectRows[0]).toMatchObject({ amount: '+5%', current: '-8%', after: '-3%' });
});

it('單一技能的傷害倍率以 100% 為基準', () => {
  const choice = { ...upgradeChoice(undefined), aspect: 'dmg', amount: .1 } as const;
  const sim = battleWithHand(choice);
  const template = sim.getSkillTooltipStats('soul_strike')!;
  const copy = pickerSkillEffects(choice, (key) => key, 'en', {
    skill: { before: { ...template, damageBonus: 0 }, after: { ...template, damageBonus: .1 } },
  });
  expect(copy.effectRows[0]).toMatchObject({ amount: '+10%', current: '100%', after: '110%' });
});
