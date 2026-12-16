import { expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { simulateExpedition } from './expedition-simulation';
import { legacyExpedition } from './legacy-expedition';

it('固定種子只省略畫面投影，T17 結算、傷害、選卡和掉落一致', { timeout: 60000 }, () => {
  const { first, setup } = legacyExpedition();
  const config = {
    ...setup, stageId: 'prontera', firstExpedition: true, phasedSkills: true, seed: 42,
    character: { ...first, equipped: { weapon: 'training' }, level: 5000,
      expedition: { core: 'bash', banished: [] },
      stats: { ...first.stats, str: 2500, vit: 500, agi: 190 } },
    stash: normalizeAccountStash({ inventory: [{ itemId: 1104, uid: 'training', tier: 1, quality: 2,
      refine: 4, ilvl: 15, cards: [null], affixes: [] }] }),
  };
  const options = { stepMs: 50, priority: ['bash'] };
  const result = simulateExpedition(config, options);
  expect(result).toEqual(simulateExpedition(config, { ...options, fullView: true }));
  expect(result).toMatchObject({ outcome: 'victory', thresholdMs: null, firstSkillFiveMs: 86300, bossMs: 811850,
    damage: { atk_sword: 468729, sword_dance: 520288, bash: 177211, demoralizing_shout: 86899 } });
  expect(result.choices).toHaveLength(45);
});

it('分開記錄出征解鎖、局內候選及選取後生效的天賦', { timeout: 60000 }, () => {
  const { first, setup } = legacyExpedition();
  const id = 'swordsman.0.tempered';
  const result = simulateExpedition({
    ...setup, stageId: 'prontera', firstExpedition: true, phasedSkills: true, seed: 42,
    character: { ...first, level: 5000, talents: { [id]: 1 },
      stats: { ...first.stats, str: 2500, vit: 500, agi: 190 } },
  }, { stepMs: 50, priority: [id] });
  expect(result.thresholdMs).toBeGreaterThan(0);
  expect(result.talents).toEqual({ [id]: 1 });
  expect(result.talentOffers).toEqual({ [id]: 1 });
  expect(result.pickedTalents).toEqual({ [id]: 1 });
  expect(result.choices?.filter(card => card.startsWith('talent:'))).toEqual(['talent:' + id]);
});

it('未達入場條件時不開局也不發獎', () => {
  const { first, setup } = legacyExpedition();
  const result = simulateExpedition({ ...setup, character: first });
  expect(result.outcome).toBe('rejected');
  expect(result.reasons?.length).toBeGreaterThan(0);
  expect(result).not.toHaveProperty('gold');
});
