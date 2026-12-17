import { expect, it } from 'vitest';
import { elementalMultiplier } from '../combat/battle-constants';
import { normalizeCharacter } from '../characters/character.rules';
import { previewExpedition } from '../equipment/loadouts/expedition-pool';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { commonTalentChoice, talentCards } from '../progression/talent-cards';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

it('舊檔退還純數值卡點數，新局與舊局後續抽卡均排除已移除的卡', () => {
  const { setup, first } = legacyExpedition();
  const retired = 'mage.0.firebolt_dmg';
  const kept = 'mage.0.firebolt_bolts';
  const talents = { [retired]: 1, [kept]: 2 };
  const character = { ...first, job: 'mage' as const, jobLevel: 2, talents };
  expect(normalizeCharacter(character).talents).toEqual({ [kept]: 2 });
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character, stageId: 'prontera', testInitialSkills: ['firebolt'] });
  const plan = sim.config.expeditionPlan!;
  expect(plan.talentPool).toEqual({ [kept]: 2 });
  expect(talentCards({ ...plan, talentPool: talents }, sim.skills, undefined, false)
    .map(card => card.targetId)).toEqual([kept]);
});

it('傳說天賦花五點解鎖，選取後只套用一級效果，續玩保留兩者', () => {
  const { setup, first } = legacyExpedition();
  const id = 'mage.0.meteor';
  const character = { ...first, job: 'mage' as const, jobLevel: 5, talents: { [id]: 5 } };
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character, stageId: 'prontera', testInitialSkills: ['firebolt'] });
  const card = talentCards(sim.config.expeditionPlan!, sim.skills, undefined, false)[0]!;
  expect(card.rarity).toBe(4);
  sim.applyPickerChoice(card);
  const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
  expect(saved.expeditionPlan).toMatchObject({ talentPool: { [id]: 5 }, pickedTalents: { [id]: 1 } });
});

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

const fillSkillSlots = (sim: DefaultBattleSimulator) => {
  for (const id of ['firebolt', 'coldbolt', 'lightning', 'napalm', 'soul_strike', 'fire_wall', 'thunderstorm', 'safety_wall', 'stone_curse', 'sight']) {
    sim.skills.push(createRuntimeSkillSlot(id, false));
    sim.skillSlots.push(id);
  }
};

it('抽卡流程：技能下一級是 3 的倍數才抽天賦卡，來源是符文池，選了之後該技能升一級', () => {
  const { setup, first } = legacyExpedition();
  const character = normalizeCharacter({ ...first, job: 'mage', jobLevel: 21,
    talents: { 'mage.1.glaciation': 1 },
    expedition: { core: 'frost_diver', banished: [] } });
  const config = { ...setup, character, stageId: 'prontera', talentGrowthRules: true, skillPoolRules: true };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  sim.choosePickerOption(0);
  const slot = sim.skills.find(skill => skill.id === 'frost_diver')!;

  // 下一級是 2：強化卡，沒有天賦卡。
  slot.level = 1;
  sim.level = 3;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  expect(sim.pendingPicker!.choices.some(c => c.kind === 'talent')).toBe(false);
  expect(sim.pendingPicker!.choices.find(c => c.targetId === 'frost_diver')?.aspect).not.toBe('effect');
  sim.pendingPicker = null;

  // 下一級是 3：從符文池抽出作用在這一招的天賦卡。
  slot.level = 2;
  sim.level = 4;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  const card = sim.pendingPicker!.choices.find(c => c.kind === 'talent')!;
  expect(card.targetId).toBe('mage.1.glaciation');
  sim.applyPickerChoice(card);
  expect(sim.config.expeditionPlan?.pickedTalents?.['mage.1.glaciation']).toBeDefined();
  expect(slot.level).toBe(3);
});

it('舊手牌全為下架天賦時，續玩重新產生可選的卡片', () => {
  const { setup, first } = legacyExpedition();
  const config = { ...setup, character: first, stageId: 'prontera',
    talentGrowthRules: true, skillPoolRules: true };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  sim.pendingPicker = { ...sim.pendingPicker!, choices: [
    commonTalentChoice('mastery'),
    { ...commonTalentChoice('precision'), id: 'talent:swordsman.0.tempered', targetId: 'swordsman.0.tempered' },
  ] };
  sim.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!, config);
  expect(sim.pendingPicker!.choices.length).toBeGreaterThan(0);
  expect(sim.pendingPicker!.choices.some(card => card.kind === 'talent')).toBe(false);
});

it('通用天賦卡只套用一次，續玩不重複累加', () => {
  const { setup, first } = legacyExpedition();
  const config = { ...setup, character: { ...first, talents: {} }, stageId: 'prontera',
    talentGrowthRules: true, skillPoolRules: true };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.applyPickerChoice(commonTalentChoice('mastery'));
  expect(sim.stats.masteryBonus).toBe(0.05);
  sim.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!, config);
  expect(sim.stats.masteryBonus).toBe(0.05);
});

it.each([1, 2])('通用天賦第 %i 張只套用所選效果，讀檔後仍保留', index => {
  const { setup, first } = legacyExpedition();
  const config = { ...setup, character: { ...first, talents: {} }, stageId: 'prontera',
    talentGrowthRules: true, skillPoolRules: true };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  const before = sim.stats;
  sim.applyPickerChoice(commonTalentChoice((['mastery', 'precision', 'ferocity'] as const)[index]!));
  sim.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!, config);
  expect(sim.stats.critChance).toBeCloseTo(before.critChance + (index === 1 ? 0.02 : 0));
  expect(sim.stats.critMult).toBeCloseTo(before.critMult + (index === 2 ? 0.1 : 0));
  expect(sim.stats.masteryBonus).toBe(0);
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
