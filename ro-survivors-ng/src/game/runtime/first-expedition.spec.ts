import { startExpedition } from '../modes/expedition/start';
import { expect, it } from 'vitest';
import { legacyExpedition } from '../testing/legacy-expedition';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { advanceFieldRoute, createFieldRoute, FIELD_ELITES } from '../stages/first-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

const idle = { moveX: 0, moveY: 0 };

/** 建立第一張一般地圖，沿用固定角色與可儲存的種子。 */
function field(seed: number) {
  const { setup, first } = legacyExpedition();
  const config = { ...setup, character: first, stageId: 'prontera', firstExpedition: true, seed };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  return { sim, config };
}

it('一次跨越八個菁英時點及兩次事件，讀回游標後不重複生成', () => {
  const branches = new Set<string>();
  for (let seed = 0; seed < 60; seed++) {
    const route = createFieldRoute(seed);
    expect(route).toEqual(createFieldRoute(seed));
    const times: number[] = [];
    advanceFieldRoute(route, 809, (kind, at) => {
      if (kind === 'elite') times.push(at);
      else {
        branches.add(kind);
        expect(at).toBe(kind === route.first ? 300 : 690);
      }
    });
    expect(times).toEqual(FIELD_ELITES);
    advanceFieldRoute({ ...route }, 810, () => { throw new Error('重複生成'); });
  }
  expect(branches).toEqual(new Set(['altar', 'guard', 'invasion', 'mimic', 'pack']));
});

it('暫停不跨時點。祭壇前後和擊殺後續玩各只發生一次，地面寶箱不自動選卡', () => {
  const seed = Array.from({ length: 100 }, (_, i) => i).find(i => createFieldRoute(i).first === 'altar')!;
  const { sim, config } = field(seed);
  sim.elapsedMs = 299990;
  sim.setPaused(true);
  sim.step(20, idle);
  expect(sim.elapsedMs).toBe(299990);
  sim.setPaused(false);
  for (let i = 0; i < 3; i++) {
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(i)))!;
    sim.fromSnapshot(saved, { ...config, seed: 999 });
    sim.step(20, idle);
    expect(sim.waveState.fieldRoute?.first).toBe('altar');
    expect(sim.monsters.filter(m => !m.dead && m.defId === 'toad')).toHaveLength(i === 2 ? 0 : 1);
    if (i === 1) {
      const mini = sim.monsters.find(m => m.defId === 'toad')!;
      sim.killMonster(mini);
      sim.killMonster(mini);
    }
    expect(sim.pendingPicker).toBeNull();
    expect(sim.pickups.filter(p => p.kind === 'chest')).toHaveLength(i === 0 ? 0 : 1);
  }
});

it('810 秒生成 MVP，逾時保留金幣且沒有勝利或 MVP 獎勵', () => {
  const { sim, config } = field(42);
  sim.zeny = 300;
  sim.elapsedMs = 809990;
  sim.step(20, idle);
  expect(sim.monsters.filter(m => !m.dead).map(m => m.defId)).toEqual(['mastering']);
  const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
  sim.fromSnapshot(saved, config);
  sim.step(20, idle);
  expect(sim.monsters.filter(m => !m.dead && m.defId === 'mastering')).toHaveLength(1);
  sim.elapsedMs = 899990;
  sim.step(30, idle);
  expect(sim.summary).toMatchObject({ victory: false, aborted: false, elapsedMs: 900000, zenyEarned: 300, mvpsDefeated: [] });
});

it.each(['mimic', 'pack'])('690 秒分支 %s 在舊菁英仍存活時獨立生成', branch => {
  const seed = Array.from({ length: 100 }, (_, i) => i).find(i => createFieldRoute(i).second === branch)!;
  const { sim, config } = field(seed);
  sim.elapsedMs = 689990;
  sim.step(20, idle);
  expect(sim.monsters.filter(m => m.elite)).toHaveLength(branch === 'pack' ? 10 : 7);
  expect(sim.monsters.filter(m => m.defId === 'mimic')).toHaveLength(branch === 'mimic' ? 1 : 0);
  const ids = sim.monsters.filter(m => m.elite || m.defId === 'mimic').map(m => m.id);
  sim.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!, config);
  sim.step(20, idle);
  expect(sim.monsters.filter(m => m.elite || m.defId === 'mimic').map(m => m.id)).toEqual(ids);
});

it('正式入口載入普隆德拉新腳本，舊局仍照原排程', () => {
  const { setup } = legacyExpedition();
  const config = { ...setup, stageId: 'prontera' };
  const options = { seed: 42, debugEvents: false, walkGrid: null, isWalkable: () => true };
  const { simulator } = startExpedition(config, options);
  const snapshot = simulator.toSnapshot(0);
  expect(snapshot.fieldRoute).toEqual(createFieldRoute(42));
  const legacy = startExpedition(config, options, { ...snapshot, fieldRoute: undefined });
  expect(legacy.simulator.toSnapshot(1).fieldRoute).toBeUndefined();
});
