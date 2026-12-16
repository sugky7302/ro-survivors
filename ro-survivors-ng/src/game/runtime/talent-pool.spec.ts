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

it('暗影天啟須有符文、隕石術與本局選卡，十層才追加一次', () => {
  const { setup, first } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  const character = { ...first, job: 'wizard' as const, jobLevel: 6, spec: 0, equipped: { weapon: 'rod' },
    talents: { 'wizard.0.s1': 1, 'wizard.shadow': 5 } };
  const config = { ...setup, character, stageId: 'prontera', expandedContent: true,
    testInitialSkills: ['meteor_storm'] };
  sim.init(config);
  expect(sim.config.expeditionPlan?.talentPool?.['wizard.shadow']).toBeUndefined();
  const stash = { ...setup.stash, inventory: [{ uid: 'rod', itemId: 1601, cards: [], runes: ['obsidian_disaster'] }] };
  sim.init({ ...config, stash });
  const targetId = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 10, y: sim.playerY, hp: 100000 })!;
  const monster = sim.monsters.find(m => m.id === targetId)!;
  const hit = { targetId, rawDamage: 10, skillId: 'meteor_storm', isBasic: false, element: 'fire',
    fromX: sim.playerX, fromY: sim.playerY };
  sim.dealSkillDamage(hit);
  expect(monster.statuses.shadowStacks).toBeUndefined();
  const card = Array.from({ length: 24 }, () => sim.rollCurrentLevelChoices()).flat().find(c => c.targetId === 'wizard.shadow')!;
  expect(card).toBeDefined();
  sim.applyPickerChoice(card);
  sim.skills.find(slot => slot.id === 'meteor_storm')!.level = 5;
  for (let i = 0; i < 9; i++) sim.dealSkillDamage({ ...hit, hitFlags: { burn: 1 } });
  expect(monster.statuses.shadowStacks).toBe(9);
  expect(monster.statuses.burnMs).toBe(0);
  sim.drainEvents();
  sim.dealSkillDamage(hit);
  expect(sim.drainEvents().filter(event => event.type === 'skill_cast')).toHaveLength(1);
  const pulses = sim.scheduled.flatMap(task => 'atom' in task && task.atom.kind === 'areaHit' ? [task.atom.source] : []);
  expect(pulses[0]).toMatchObject({ element: 'dark', hitContext: { triggerOrigin: 'talent', suppressEquipmentProcs: true } });
  expect(pulses[0].rawDamage * sim.stats.damageMult).toBeCloseTo(sim.getSkillTooltipStats('meteor_storm')!.damagePerHit);
  expect(monster.statuses.shadowStacks).toBe(0);
  expect(sim.gearEffectState.cooldowns['wizard_shadow']).toBe(200);
  // 追加波不能再次累積破甲。內冷中的自然命中可累積，但不可再次消耗。
  sim.dealSkillDamage({ ...hit, hitContext: { suppressEquipmentProcs: true } });
  expect(monster.statuses.shadowStacks).toBe(0);
  for (let i = 0; i < 10; i++) sim.dealSkillDamage(hit);
  expect(monster.statuses.shadowStacks).toBe(10);
  const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
  sim.fromSnapshot(saved, { ...config, stash });
  expect(sim.gearEffectState.cooldowns['wizard_shadow']).toBe(200);
  expect(sim.monstersById.get(targetId)?.statuses.shadowStacks).toBe(10);
  sim.dealSkillDamage(hit);
  expect(sim.monstersById.get(targetId)?.statuses.shadowStacks).toBe(10);
  // 舊版回放沒有隕石術排程，不能先扣層數與冷卻。
  sim.skillAtomsRules = false;
  delete sim.gearEffectState.cooldowns['wizard_shadow'];
  sim.dealSkillDamage(hit);
  expect(sim.monstersById.get(targetId)?.statuses.shadowStacks).toBe(10);
  expect(sim.gearEffectState.cooldowns['wizard_shadow']).toBeUndefined();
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

it('暗影天啟的暗屬性對暗屬性魔物採用暗影相剋表', () => {
  expect(elementalMultiplier('dark', 'matyr', true)).toBe(0);
  expect(elementalMultiplier('fire', 'matyr', true)).toBe(1);
});

it('劇毒沸騰由本局選卡啟用，藥水只加速中毒，三種持續傷害各判一次暴擊', () => {
  const { setup, first } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  const character = { ...first, job: 'assassin' as const, jobLevel: 5, equipped: { weapon: 'blade' },
    talents: { 'assassin.venom': 5 } };
  const stash = { ...setup.stash, inventory: [{ uid: 'blade', itemId: 1207, cards: [], runes: ['plague_lord'] }] };
  sim.init({ ...setup, character, stash, stageId: 'prontera', testInitialSkills: ['sonic_blow'] });
  const targetId = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 100, y: sim.playerY, hp: 100000 })!;
  const status = sim.monstersById.get(targetId)!.statuses;
  status.poisonMs = status.bleedMs = status.burnMs = 2000;
  status.poisonLayers = [{ source: 'envenom', remainingMs: 2000, dps: 80, tickMs: 390 }];
  status.bleedLayers = [{ source: 'bash', remainingMs: 2000, dps: 80, tickMs: 390 }];
  status.burnTickMs = 390;
  status.burnDps = 80;
  const idle = { moveX: 0, moveY: 0 };
  sim.step(40, idle);
  expect(status.poisonLayers[0].tickMs).toBe(430);
  const card = sim.rollCurrentLevelChoices(() => 0).find(c => c.targetId === 'assassin.venom')!;
  expect(card).toBeDefined();
  sim.applyPickerChoice(card);
  sim.stats = { ...sim.stats, critChance: 1, critMult: 2, poisonVuln: 0 };
  sim.step(20, idle);
  expect(status.poisonLayers[0].tickMs).toBe(450);
  sim.runItemSlots.set('bag1', { item: 'p_regen', vals: [1], quality: 0 });
  sim.drainEvents();
  sim.step(40, idle);
  expect(status.poisonLayers[0].tickMs).toBe(10);
  expect(status.bleedLayers[0].tickMs).toBe(490);
  expect(status.burnTickMs).toBe(490);
  sim.runItemSlots.delete('bag1');
  sim.step(20, idle);
  expect(status.poisonLayers[0].tickMs).toBe(30);
  const hits = sim.drainEvents().filter(e => e.type === 'damage' && e.status);
  expect(hits).toMatchObject(['poison', 'bleed', 'burn'].map(status => ({ status, crit: true, amount: 70 })));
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

it('原火焰之心沿用原 ID，插槽與解鎖只授予資格，選取後才加成', () => {
  const { setup, first } = legacyExpedition();
  const character = { ...first, job: 'mage' as const, jobLevel: 20, equipped: { weapon: 'rod' },
    talents: { 'rune.flameHeart': 4 }, expedition: { core: 'firebolt', banished: [] } };
  const sim = new DefaultBattleSimulator();
  const stash = { ...setup.stash, inventory: [{ uid: 'rod', itemId: 1601, cards: [], runes: ['flameHeart'] }] };
  sim.init({ ...setup, character, stash, stageId: 'prontera', talentGrowthRules: true });
  expect(sim.stats.skillMods['firebolt']?.dmg ?? 0).toBe(0);
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  sim.choosePickerOption(0);
  expect(sim.pendingPicker?.choices[0].targetId).toBe('rune.flameHeart');
  sim.choosePickerOption(0);
  expect(sim.stats.skillMods['firebolt'].dmg).toBeCloseTo(0.2);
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
