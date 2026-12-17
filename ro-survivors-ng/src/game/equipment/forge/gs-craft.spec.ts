import { expect, it } from 'vitest';
import { computeGearInstanceScore } from '../stats/gear-score';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { beginTieredForgeReroll, finishTieredForgeReroll } from '../tiered-forge-craft.rules';
import { craftWithFp, fpOffers } from './fp-craft';

it('史詩鑄造：新增與升階詞綴後 GS 逐次上升', () => {
  let stash = normalizeAccountStash({ inventory: [{ uid: 't', itemId: 1604, quality: 3, baseProgress: { tier: 1, fp: 6 }, cards: [null] }], affixShards: { str: 6 } });
  const scores = [computeGearInstanceScore(stash.inventory[0]!, 'swordman' as never)];
  for (const action of ['add', 'upgrade', 'upgrade', 'upgrade', 'upgrade'] as const) {
    const gear = stash.inventory[0]!;
    const offer = fpOffers(stash, gear).find(q => q.action === action && q.shard === 'str')!;
    stash = craftWithFp(stash, gear, offer, 'h', [], () => 0.999)!;
    scores.push(computeGearInstanceScore(stash.inventory[0]!, 'swordman' as never));
  }
  for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeGreaterThan(scores[i - 1]!);
  expect(scores.at(-1)! - scores[0]!).toBeGreaterThanOrEqual(8);
});

it('傳說鑄造：重擲到較高數值後 GS 重算', () => {
  const gear: any = { uid: 'l', itemId: 1604, quality: 4, tier: 1, cards: [null], affixes: [{ stat: 'str', tier: 3, value: 5 }],
    qualityUpgrade: { version: 1, fixedCount: 0, randomCount: 1 } };
  const pending = beginTieredForgeReroll(gear, 0, () => 0.999);
  const done = pending && finishTieredForgeReroll(pending, 0, 0);
  expect(done).toBeDefined();
  const before = computeGearInstanceScore(gear, 'swordman' as never);
  const after = computeGearInstanceScore(done!, 'swordman' as never);
  expect((done as any).affixes[0].value).toBeGreaterThan(5);
  expect(after).toBeGreaterThan(before);
});
