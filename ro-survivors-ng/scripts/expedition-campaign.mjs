import { sample } from './simulate-expedition.mjs';
import { strict as assert } from 'node:assert';

// 對照角色只改一項初始投資。沿用上一場正式結算的角色及倉庫，不換裝、不花費新點數。
for (const stat of ['dex', 'luk']) {
  const campaign = { target: 1702 };
  const runs = [];
  let elapsedMs = 0;
  let first = null;
  for (let seed = 1; seed <= 100 && (seed <= 20 || !first); seed++) {
    const result = sample({ job: 'hunter', spec: 0, tier: 2, difficulty: 'normal', strategy: 'basic', stat, seed }, campaign);
    assert.notEqual(result.outcome, 'rejected');
    elapsedMs += result.elapsedMs;
    const { inventory } = campaign.stash;
    assert.equal(new Set(inventory.map(item => item.uid)).size, inventory.length);
    if (!first && inventory.some(item => item.itemId === campaign.target)) {
      assert.ok(result.targetFound);
      first = { seed, elapsedMs };
    }
    runs.push({ seed, elapsedMs, outcome: result.outcome, gold: result.gold, rewards: result.rewards,
      level: campaign.roster[0].level, inventory: inventory.length, drops: result.itemIds });
  }
  console.log(JSON.stringify({ stat, target: campaign.target, first, runs }));
}
