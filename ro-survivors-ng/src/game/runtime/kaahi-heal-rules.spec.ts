import { expect, it } from 'vitest';
import { buildArenaTowerReplay } from '../modes/endless-tower/recording';
import { parseLocalTowerReplays } from '../modes/endless-tower/replay.rules';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { arenaVersionRules, expeditionConfigs } from '../modes/expedition/expedition-config';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

/** 用正式遠征入場並固定亂數，讓兩局的受擊條件一致。 */
function encounter() {
  const { setup, first } = legacyExpedition();
  const { initial } = expeditionConfigs({
    ...setup, stageId: 'prontera', character: { ...first, job: 'soul_linker', promotion: 'soul_linker', level: 70 },
    rng: () => 0.99,
  }, { seed: 42, rules: arenaVersionRules(), debugEvents: false, walkGrid: null, isWalkable: () => true });
  const sim = new DefaultBattleSimulator();
  sim.init(initial);
  return { initial, sim };
}

it('凱阿希在滿血受擊後回復最大生命的百分之二', () => {
  const { sim } = encounter();
  const { sim: control } = encounter();
  sim.addOrRefreshBuff('kaahi', 1, 15_000);

  expect(control.hurtPlayer(170, undefined, false)).toBe(true);
  expect(sim.hurtPlayer(170, undefined, false)).toBe(true);

  expect(sim.hp).toBeCloseTo(control.hp + sim.stats.maxHp * 0.02);
  expect(sim.drainEvents().filter(event => ['damage', 'heal'].includes(event.type)).map(event => event.type))
    .toEqual(['damage', 'heal']);
});

it('凱阿希無法救回本來會死亡的角色', () => {
  const { sim } = encounter();
  sim.hp = 120;
  sim.addOrRefreshBuff('kaahi', 1, 15_000);

  sim.hurtPlayer(170, undefined, false);

  expect(sim.dead).toBe(true);
  expect(sim.drainEvents().some(event => event.type === 'heal')).toBe(false);
});

it.each(['shield', 'dodge', 'kaupe'] as const)('沒有扣到生命時維持原回血判斷（%s）', (defense) => {
  const { sim } = encounter();
  sim.hp -= 100;
  sim.addOrRefreshBuff('kaahi', 1, 15_000);
  if (defense === 'shield') sim.shield = 300;
  if (defense === 'dodge') sim.rng = () => 0;
  if (defense === 'kaupe') sim.addOrRefreshBuff('kaupe', 1, 20_000, 3);
  const before = sim.hp;

  sim.hurtPlayer(170, undefined, false);

  expect(sim.hp).toBe(before);
  expect(sim.drainEvents().some(event => event.type === 'heal')).toBe(false);
  if (defense === 'shield') expect(sim.shield).toBeLessThan(300);
  if (defense === 'kaupe') expect(sim.getBuffSnapshot().kaupeCharges).toBe(2);
});

it.each([undefined, 1] as const)('續玩沿用快照的凱阿希規則（%s）', (version) => {
  const { sim, initial } = encounter();
  sim.addOrRefreshBuff('kaahi', 1, 15_000);
  const current = sim.toSnapshot(1);
  expect(current.kaahiPostHitHealRules).toBe(1);
  const saved = decodeRunSnapshot(encodeRunSnapshot({ ...current, kaahiPostHitHealRules: version }));
  expect(saved).not.toBeNull();
  sim.fromSnapshot(saved!, initial);

  sim.hurtPlayer(170, undefined, false);

  expect(sim.drainEvents().some(event => event.type === 'heal')).toBe(version === 1);
  expect(sim.toSnapshot(2).kaahiPostHitHealRules).toBe(version);
});

it.each([undefined, 1] as const)('塔樓錄製、開播及回跳沿用原局的凱阿希規則（%s）', (version) => {
  const { sim, initial } = encounter();
  const config = { ...initial, stageId: 'endless' as const, kaahiPostHitHealRules: version === 1 };
  sim.init(config);
  const recording = buildArenaTowerReplay(config, sim.getState(), {
    startFloor: 1, highestClearedFloor: 1, floorsNext: null, clearedFloors: 1,
    score: 10, pointsEarned: 0, bestCombo: 0, bloodSavageUnlocked: false,
  }, { seed: 42, startedAt: 1, tickRate: 60, totalTicks: 0, runs: [], picks: [] }, () => undefined);
  expect(recording.kaahiPostHitHealRules).toBe(version);
  const [replay] = parseLocalTowerReplays(JSON.stringify([recording]));
  expect(replay).toBeDefined();
  const playback = expeditionConfigs({ ...initial, stageId: 'endless' }, {
    replay, seed: 42, rules: arenaVersionRules(replay), walkGrid: null, isWalkable: () => true, debugEvents: false,
  });

  for (const entry of [playback.initial, playback.base]) {
    sim.init(entry);
    sim.addOrRefreshBuff('kaahi', 1, 15_000);
    sim.hurtPlayer(170, undefined, true);
    expect(sim.drainEvents().some(event => event.type === 'heal')).toBe(version === 1);
  }
});
