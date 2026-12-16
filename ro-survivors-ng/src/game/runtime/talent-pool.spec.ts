import { expect, it } from 'vitest';
import { elementalMultiplier } from '../combat/battle-constants';
import { normalizeCharacter } from '../characters/character.rules';
import { previewExpedition } from '../equipment/loadouts/expedition-pool';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

it('冰河化只在習得冰凍術後入池，選取一次才延長冰凍，續玩保留且下一局清除', () => {
  const { setup, first } = legacyExpedition();
  const id = 'mage.1.glaciation';
  const character = normalizeCharacter({ ...first, job: 'mage', jobLevel: 21, talents: { [id]: 5 },
    expedition: { core: 'frost_diver', banished: [] } });
  const config = { ...setup, character, stageId: 'prontera' };
  expect(character.talents).toEqual({ [id]: 1 });
  expect(previewExpedition(character, setup.stash).spent).toBe(1);
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.level = 2;
  const firstHand = sim.rollCurrentLevelChoices(() => 0);
  expect(firstHand[0].targetId).toBe('frost_diver');
  expect(firstHand.every(c => c.kind !== 'talent')).toBe(true);
  expect(sim.derived.skillHitMods['frost_diver']?.freeze).toBeUndefined();
  sim.applyPickerChoice(firstHand[0]);
  const card = sim.rollCurrentLevelChoices(() => 0).find(c => c.kind === 'talent')!;
  expect(card.targetId).toBe(id);
  expect(sim.derived.skillHitMods['frost_diver']?.freeze).toBeUndefined();
  sim.applyPickerChoice(card);
  sim.applyPickerChoice(card);
  expect(sim.derived.skillHitMods['frost_diver'].freeze).toBe(0.3);
  expect(sim.skillSlots).toEqual(['frost_diver']);
  expect(sim.rollCurrentLevelChoices(() => 0).some(c => c.kind === 'talent')).toBe(false);
  expect(sim.rollCurrentChestChoices().every(c => c.kind !== 'talent')).toBe(true);
  const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
  sim.fromSnapshot(saved, { ...config, character: { ...character, talents: {} } });
  expect(sim.derived.skillHitMods['frost_diver'].freeze).toBe(0.3);
  sim.init(config);
  expect(sim.derived.skillHitMods['frost_diver']?.freeze).toBeUndefined();
  sim.skills.push(createRuntimeSkillSlot('firebolt', false));
  sim.applyPickerChoice(card);
  expect(sim.derived.skillHitMods['frost_diver']?.freeze).toBeUndefined();
  expect(character.talents).toEqual({ [id]: 1 });
});

it('元素共鳴需要火水兩系，火擊冰凍目標只對附近其他敵人濺射一次', () => {
  const { setup, first } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  const character = { ...first, job: 'mage' as const, jobLevel: 3, talents: { 'mage.2.resonance': 3 } };
  sim.init({ ...setup, character, stageId: 'prontera', testInitialSkills: ['firebolt'] });
  expect(sim.rollCurrentLevelChoices(() => 0).some(c => c.kind === 'talent')).toBe(false);
  sim.skills.push(createRuntimeSkillSlot('frost_diver', false));
  const card = sim.rollCurrentLevelChoices(() => 0).find(c => c.kind === 'talent')!;
  sim.applyPickerChoice(card);
  const x = sim.playerX + 12;
  const y = sim.playerY;
  const targetId = sim.spawnTestMonster({ defId: 'poring', x, y, hp: 10000 })!;
  const otherId = sim.spawnTestMonster({ defId: 'poring', x: x + 30, y, hp: 10000 })!;
  const target = sim.monsters.find(m => m.id === targetId)!;
  const other = sim.monsters.find(m => m.id === otherId)!;
  const hit = { targetId, rawDamage: 100, skillId: 'firebolt', isBasic: false, element: 'fire',
    fromX: sim.playerX, fromY: sim.playerY };
  const before = other.hp;
  sim.dealSkillDamage(hit);
  expect(other.hp).toBe(before);
  target.statuses.freezeMs = 1000;
  sim.dealSkillDamage(hit);
  expect(other.hp).toBeLessThan(before);
  const after = other.hp;
  sim.dealSkillDamage(hit);
  expect(other.hp).toBe(after);
});

it('學會技能立即選天賦，重抽與續玩保持同池，選完只扣一次角色升級', () => {
  const { setup, first } = legacyExpedition();
  const character = normalizeCharacter({ ...first, job: 'mage', jobLevel: 21,
    talents: { 'mage.1.glaciation': 1, 'mage.0.firebolt_bolts': 2 },
    expedition: { core: 'frost_diver', banished: [] } });
  const config = { ...setup, character, stageId: 'prontera', talentGrowthRules: true, skillPoolRules: true };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  sim.choosePickerOption(0);
  expect(sim.pendingPicker?.choices.map(c => c.targetId)).toEqual(['mage.1.glaciation', 'mastery', 'precision']);
  sim.perksLeft.reroll = 1;
  sim.rerollPicker();
  const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
  sim.fromSnapshot(snapshot, config);
  expect(sim.config.expeditionPlan?.talentDraws).toBe(1);
  expect(sim.pendingPicker?.choices[0].kind).toBe('talent');
  sim.choosePickerOption(0);
  expect(sim.pendingLevelUps).toBe(0);
  expect(sim.phase).toBe('running');
  expect(sim.config.expeditionPlan?.talentDraws).toBe(0);
  expect(sim.derived.skillHitMods['frost_diver'].freeze).toBe(0.3);
});

it.each([5, 10, 15])('技能總等級跨過 %i 時只開一次天賦選擇', threshold => {
  const { first, setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character: { ...first, job: 'mage', jobLevel: 20, talents: { 'mage.0.firebolt_bolts': 2 } },
    stageId: 'prontera', talentGrowthRules: true, testInitialSkills: ['firebolt'] });
  const slot = sim.skills.find(s => s.id === 'firebolt')!;
  slot.level = threshold - 4;
  sim.derived = { ...sim.derived, skillLevelSources: { firebolt: 1 } };
  sim.pendingLevelUps = 2;
  sim.openLevelPicker('level');
  const hand = sim.pendingPicker!;
  const card = hand.choices[0];
  sim.pendingPicker = { ...hand, choices: [{ ...card, kind: 'upgrade_skill', targetId: 'firebolt',
    aspect: 'dmg', amount: 0, levels: 3, rarity: 4 }] };
  sim.choosePickerOption(0);
  expect(sim.pendingPicker?.choices.map(c => c.kind)).toEqual(['talent', 'talent', 'talent']);
  sim.choosePickerOption(0);
  expect(sim.pendingLevelUps).toBe(1);
  expect(sim.pendingPicker?.choices.some(c => c.kind === 'talent')).toBe(false);
});

it('沒有已解鎖的職業卡時獲得通用精通，續玩不重複累加', () => {
  const { setup, first } = legacyExpedition();
  const config = { ...setup, character: { ...first, talents: {} }, stageId: 'prontera',
    talentGrowthRules: true, skillPoolRules: true };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  sim.choosePickerOption(0);
  expect(sim.pendingPicker?.choices[0].id).toBe('talent:mastery');
  sim.choosePickerOption(0);
  expect(sim.stats.masteryBonus).toBe(0.05);
  sim.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!, config);
  expect(sim.stats.masteryBonus).toBe(0.05);
});

it.each([1, 2])('空池的第 %i 個替補只套用所選效果，讀檔後仍保留', index => {
  const { setup, first } = legacyExpedition();
  const config = { ...setup, character: { ...first, talents: {} }, stageId: 'prontera',
    talentGrowthRules: true, skillPoolRules: true };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  const before = sim.stats;
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  sim.choosePickerOption(0);
  expect(sim.pendingPicker?.choices.map(c => c.targetId)).toEqual(['mastery', 'precision', 'ferocity']);
  sim.choosePickerOption(index);
  sim.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!, config);
  expect(sim.stats.critChance).toBeCloseTo(before.critChance + (index === 1 ? 0.02 : 0));
  expect(sim.stats.critMult).toBeCloseTo(before.critMult + (index === 2 ? 0.1 : 0));
  expect(sim.stats.masteryBonus).toBe(0);
});
