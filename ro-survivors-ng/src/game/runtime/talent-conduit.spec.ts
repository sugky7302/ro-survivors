import { expect, it } from 'vitest';
import { normalizeCharacter } from '../characters/character.rules';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

/** 導管與殘留冰霜是跨技能共享強化的天賦，轉成卡片後必須能入池、被選取並生效。 */
it('火焰導管與殘留冰霜在已學箭術後入池，選取後共享強化旗標生效', () => {
  const { setup, first } = legacyExpedition();
  const ids = ['mage.0.fire_conduit', 'mage.1.slow'];
  const character = normalizeCharacter({ ...first, job: 'mage', jobLevel: 40,
    talents: Object.fromEntries(ids.map(id => [id, 1])), expedition: { core: 'firebolt', banished: [] } });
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
