import { expect, it } from 'vitest';
import { elementalMultiplier } from '../combat/battle-constants';
import { normalizeCharacter } from '../characters/character.rules';
import { previewExpedition } from '../equipment/loadouts/expedition-pool';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { earnedTalentDraws } from '../progression/talent-cards';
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
  // 技能資訊的「天賦」區塊：只列出作用在該技能上的已選天賦。
  expect(sim.getSkillTalents('frost_diver').map(t => t.id)).toEqual([id]);
  expect(sim.getSkillTalents('firebolt')).toEqual([]);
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

it('學會技能後，下一次升級的三選一保底放一張天賦卡，不再另開第二個畫面', () => {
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
  // 選完技能卡直接回到戰鬥，沒有第二個天賦畫面。
  expect(sim.phase).toBe('running');
  expect(sim.pendingPicker).toBeNull();

  sim.level = 3;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  const hand = sim.pendingPicker!.choices;
  expect(hand).toHaveLength(3);
  expect(hand.filter(c => c.kind === 'talent').map(c => c.targetId)).toEqual(['mage.1.glaciation']);

  sim.perksLeft.reroll = 1;
  sim.rerollPicker();
  const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
  sim.fromSnapshot(snapshot, config);
  const talent = sim.pendingPicker!.choices.findIndex(c => c.kind === 'talent');
  expect(talent).toBeGreaterThanOrEqual(0);
  sim.choosePickerOption(talent);
  expect(sim.pendingLevelUps).toBe(0);
  expect(sim.phase).toBe('running');
  expect(sim.derived.skillHitMods['frost_diver'].freeze).toBe(0.3);

  // 名額用掉後，下一次升級不再保底天賦卡。
  sim.level = 4;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  expect(sim.pendingPicker!.choices.some(c => c.kind === 'talent')).toBe(false);
});

it.each([5, 10, 15])('技能總等級跨過 %i 時多出一個天賦名額', threshold => {
  const slot = createRuntimeSkillSlot('firebolt', false);
  slot.level = threshold - 1;
  const before = earnedTalentDraws([slot], { firebolt: 0 });
  slot.level = threshold;
  expect(earnedTalentDraws([slot], { firebolt: 0 })).toBe(before + 1);
  // 裝備加級也算。
  slot.level = threshold - 1;
  expect(earnedTalentDraws([slot], { firebolt: 1 })).toBe(before + 1);
  const basic = createRuntimeSkillSlot('atk_sword', true);
  expect(earnedTalentDraws([basic], {})).toBe(0);
});

it('沒有已解鎖的職業卡時，名額改出通用精通，續玩不重複累加', () => {
  const { setup, first } = legacyExpedition();
  const config = { ...setup, character: { ...first, talents: {} }, stageId: 'prontera',
    talentGrowthRules: true, skillPoolRules: true };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  sim.choosePickerOption(0);
  expect(sim.phase).toBe('running');
  sim.level = 3;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  sim.pendingPicker = { ...sim.pendingPicker!, choices: sim.rollCurrentLevelChoices(() => 0) };
  const card = sim.pendingPicker!.choices.find(c => c.kind === 'talent')!;
  expect(card.id).toBe('talent:mastery');
  expect(sim.pendingPicker!.choices.filter(c => c.kind === 'talent')).toHaveLength(1);
  sim.choosePickerOption(sim.pendingPicker!.choices.indexOf(card));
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
  sim.level = 3;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  // 取亂數落在第 index 張通用天賦（0 精通、1 精準、2 凶猛）。
  const choices = sim.rollCurrentLevelChoices(() => (index + 0.5) / 3);
  const card = choices.find(c => c.kind === 'talent')!;
  expect(['mastery', 'precision', 'ferocity'][index]).toBe(card.targetId);
  sim.pendingPicker = { ...sim.pendingPicker!, choices };
  sim.choosePickerOption(choices.indexOf(card));
  sim.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!, config);
  expect(sim.stats.critChance).toBeCloseTo(before.critChance + (index === 1 ? 0.02 : 0));
  expect(sim.stats.critMult).toBeCloseTo(before.critMult + (index === 2 ? 0.1 : 0));
  expect(sim.stats.masteryBonus).toBe(0);
});

it('技能都選完後，三選一改出天賦卡，不受每次 1 張的限制', () => {
  const { setup, first } = legacyExpedition();
  const character = normalizeCharacter({ ...first, job: 'mage', jobLevel: 21,
    talents: { 'mage.1.glaciation': 1, 'mage.0.firebolt_bolts': 2, 'mage.0.fire_infusion': 1 },
    expedition: { core: 'frost_diver', banished: [] } });
  const config = { ...setup, character, stageId: 'prontera', talentGrowthRules: true, skillPoolRules: true };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  sim.choosePickerOption(0);
  // 再學火箭術，並把技能格填滿，模擬沒有新技能可學。
  for (const id of ['firebolt', 'coldbolt', 'lightning', 'napalm', 'soul_strike', 'fire_wall', 'thunderstorm', 'safety_wall', 'stone_curse', 'sight']) {
    sim.skills.push(createRuntimeSkillSlot(id, false));
    sim.skillSlots.push(id);
  }
  sim.level = 3;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  const talents = sim.pendingPicker!.choices.filter(c => c.kind === 'talent');
  expect(talents.length).toBeGreaterThanOrEqual(2);
});

it('沒綁定單一技能的天賦與通用天賦列在普攻的技能資訊裡，元素天賦列在同元素技能上', () => {
  const { setup, first } = legacyExpedition();
  const character = { ...first, job: 'mage' as const, jobLevel: 3, talents: { 'swordsman.0.sword_mastery': 1, 'mage.1.freeze': 1 } };
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character, stageId: 'prontera', testInitialSkills: ['firebolt', 'frost_diver'] });
  const plan = sim.config.expeditionPlan!;
  sim.config = { ...sim.config, expeditionPlan: { ...plan, mastery: 2,
    pickedTalents: { 'swordsman.0.sword_mastery': 1, 'mage.1.freeze': 1 } } };
  const basic = sim.getSkillTalents(sim.loadout.basicSkillId).map(t => t.id);
  expect(basic).toContain('swordsman.0.sword_mastery');
  expect(basic).toContain('mastery');
  expect(sim.getSkillTalents(sim.loadout.basicSkillId).find(t => t.id === 'mastery')?.count).toBe(2);
  expect(sim.getSkillTalents('firebolt').map(t => t.id)).not.toContain('swordsman.0.sword_mastery');
  expect(sim.getSkillTalents('frost_diver').map(t => t.id)).toContain('mage.1.freeze');
});
