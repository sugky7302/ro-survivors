import { expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { legacyExpedition } from './legacy-expedition';
import { simulateExpedition } from './expedition-simulation';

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
  expect(result).toMatchObject({ outcome: 'victory', thresholdMs: 103050, bossMs: 812400,
    damage: { atk_sword: 444243, sword_dance: 371309, bash: 274525, demoralizing_shout: 103166 } });
  expect(result.choices).toHaveLength(44);
});

it('未達入場條件時不開局也不發獎', () => {
  const { first, setup } = legacyExpedition();
  const result = simulateExpedition({ ...setup, character: first });
  expect(result.outcome).toBe('rejected');
  expect(result.reasons?.length).toBeGreaterThan(0);
  expect(result).not.toHaveProperty('gold');
});
