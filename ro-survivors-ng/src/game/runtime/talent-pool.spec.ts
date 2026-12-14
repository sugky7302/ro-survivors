import { expect, it } from 'vitest';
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
  for (let i = 0; i < 9; i++) sim.dealSkillDamage({ ...hit, hitFlags: { burn: 1 } });
  expect(monster.statuses.shadowStacks).toBe(9);
  expect(monster.statuses.burnMs).toBe(0);
  sim.dealSkillDamage(hit);
  expect(monster.statuses.shadowStacks).toBe(0);
  expect(sim.gearEffectState.cooldowns['wizard_shadow']).toBe(200);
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
