import { expect, it } from 'vitest';
import { normalizeCharacter } from '../characters/character.rules';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { TALENT_CATALOG, talentCost } from '../talents';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

/** 導管與殘留冰霜是跨技能共享強化的天賦，轉成卡片後必須能入池、被選取並生效。 */
it('火焰導管與殘留冰霜在已學箭術後入池，選取後共享強化旗標生效', () => {
  const { setup, first } = legacyExpedition();
  const ids = ['mage.0.fire_conduit', 'mage.1.slow'];
  const character = normalizeCharacter({ ...first, job: 'mage', jobLevel: 40,
    talents: Object.fromEntries(ids.map(id => [id, talentCost(TALENT_CATALOG[id]!)])), expedition: { core: 'firebolt', banished: [] } });
  expect(Object.keys(character.talents).sort()).toEqual([...ids].sort());
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character, stageId: 'prontera' });
  sim.level = 2;
  for (const id of ['firebolt', 'coldbolt']) {
    if (!sim.skills.some(slot => slot.id === id)) sim.skills.push(createRuntimeSkillSlot(id, false));
  }
  const offered = new Set<string>();
  let seed = 7;
  const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 40; i++) {
    for (const card of sim.rollCurrentLevelChoices(rng)) if (card.kind === 'talent') offered.add(card.targetId);
  }
  expect([...offered].sort()).toEqual([...ids].sort());
  expect(sim.derived.ext['boltConduit'] ?? 0).toBe(0);
  expect(sim.derived.ext['allColdBolt'] ?? 0).toBe(0);
  for (const id of ids) {
    const card = sim.rollCurrentLevelChoices(() => 0).find(c => c.targetId === id)
      ?? { id: 'talent:' + id, kind: 'talent' as const, targetId: id, rarity: 0, icon: '', titleKey: '', descriptionKey: '' };
    sim.applyPickerChoice(card);
  }
  expect(sim.derived.ext['boltConduit']).toBe(1);
  expect(sim.derived.ext['allColdBolt']).toBe(1);
});

it('導管共享來的箭術強化也算進接收技能的強化欄', () => {
  const { setup, first } = legacyExpedition();
  const id = 'mage.0.fire_conduit';
  const character = normalizeCharacter({ ...first, job: 'mage', jobLevel: 40,
    talents: { [id]: 2 }, expedition: { core: 'firebolt', banished: [] } });
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character, stageId: 'prontera' });
  for (const sid of ['firebolt', 'coldbolt']) {
    if (!sim.skills.some(slot => slot.id === sid)) sim.skills.push(createRuntimeSkillSlot(sid, false));
  }
  const cold = sim.skills.find(slot => slot.id === 'coldbolt')!;
  cold.history.push({ aspect: 'cd', rarity: 0, amount: 0.05 });
  cold.mods = { ...cold.mods, cd: 0.05, dmg: 0.1 };
  expect(sim.getSharedSkillUpgrades('firebolt').history).toEqual([]);
  sim.applyPickerChoice({ id: 'talent:' + id, kind: 'talent', targetId: id, rarity: 0, icon: '', titleKey: '', descriptionKey: '' });
  const shared = sim.getSharedSkillUpgrades('firebolt');
  expect(shared.history.map(h => h.aspect)).toEqual(['cd']);
  expect(shared.damage).toBeCloseTo(0.1);
  expect(sim.getSharedSkillUpgrades('coldbolt').history).toEqual([]);
});

it('轉換箭術忽略角色共通與冰箭天賦，並隨共享強化更新提示', () => {
  const { setup, first } = legacyExpedition();
  const ids = ['mage.1.slow', 'mage.1.coldbolt_bolts'];
  const character = normalizeCharacter({ ...first, job: 'mage', jobLevel: 40,
    talents: Object.fromEntries(ids.map(id => [id, talentCost(TALENT_CATALOG[id]!)])), expedition: { core: 'firebolt', banished: [] } });
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character, stageId: 'prontera' });
  for (const id of ['firebolt', 'coldbolt', 'lightning']) {
    if (!sim.skills.some(slot => slot.id === id)) sim.skills.push(createRuntimeSkillSlot(id, false));
  }
  for (const id of ids) {
    sim.applyPickerChoice({ id: 'talent:' + id, kind: 'talent', targetId: id, rarity: 0, icon: '', titleKey: '', descriptionKey: '' });
  }
  const converted = sim.getSkillTooltipStats('firebolt')!;
  expect(sim.getSkillTalents('lightning').map(t => t.id)).toEqual(['mage.1.slow']);
  expect(sim.getSkillTalents('coldbolt').map(t => t.id)).toContain('mage.1.coldbolt_bolts');
  const plan = sim.config.expeditionPlan!;
  sim.config = { ...sim.config, talentGrowthRules: true, expeditionPlan: { ...plan, precision: 4 } };
  sim.recomputeStats(false);
  expect(sim.getSkillTooltipStats('firebolt')!.overflow?.critChance).toEqual(converted.overflow?.critChance);
  const host = sim.buildSkillHost(sim.getBuffSnapshot());
  expect(host.stats.critChance - host.convertedBoltPower!.stats.critChance).toBeCloseTo(0.08);
  const source = sim.skills.find(slot => slot.id === 'lightning')!;
  source.mods = { ...source.mods, dmg: 0.4 };
  expect(sim.getSkillTooltipStats('firebolt')!.damagePerHit).toBeGreaterThan(converted.damagePerHit);
});
