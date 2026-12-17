import { expect, it } from 'vitest';
import { normalizeCharacter } from '../characters/character.rules';
import {
  deleteTalentLoadout, expeditionTalents, saveTalentLoadout, validTalentLoadout,
} from '../characters/talent-loadouts';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

const bolt = { 'mage.0.firebolt_bolts': 2 };
const meteor = { 'mage.0.meteor': 5 };

it('重讀角色後只將指定配置加入新局，保留目前配點及其他角色', () => {
  const { first, setup } = legacyExpedition();
  const hero = saveTalentLoadout({ ...first, job: 'mage', jobLevel: 10, talents: meteor }, ' 流星 ');
  const next = saveTalentLoadout({ ...hero, talents: bolt }, '火箭');
  const character = normalizeCharacter(JSON.parse(JSON.stringify({
    ...next, expedition: { talentLoadout: '流星', core: null, banished: [] },
  })));
  expect(character.talentLoadouts).toHaveLength(2);
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character, stageId: 'prontera' });
  expect(sim.config.expeditionPlan?.talentPool).toEqual(meteor);
  expect(character.talents).toEqual(bolt);
  expect(first.talentLoadouts).toBeUndefined();
  const cleared = deleteTalentLoadout(character, '流星');
  expect(cleared.expedition).toEqual({ core: null, banished: [] });
  expect(cleared.talentLoadouts).toEqual([{ name: '火箭', talents: bolt }]);
  expect(saveTalentLoadout({ ...cleared, talents: meteor }, '火箭').talentLoadouts)
    .toEqual([{ name: '火箭', talents: meteor }]);
});

it('點數不足、費用變動或職業不符時不部分套用配置', () => {
  const { first } = legacyExpedition();
  const item = { name: '法師', talents: { ...bolt, ...meteor } };
  const hero = { ...first, job: 'mage' as const, jobLevel: 5, talentLoadouts: [item] };
  expect(validTalentLoadout(first, item)).toBe(false);
  expect(validTalentLoadout(hero, item)).toBe(false);
  expect(validTalentLoadout(hero, { ...item, talents: { 'mage.0.meteor': 1 } })).toBe(false);
  expect(expeditionTalents(hero, item.name)).toEqual({});
  expect(saveTalentLoadout(hero, '  ')).toBe(hero);
});
