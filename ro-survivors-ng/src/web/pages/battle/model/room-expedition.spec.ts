import { describe, expect, it } from 'vitest';
import type { BattleState, BattleSummary } from '@game/stages';
import { RoomExpedition, roomSettlement } from './room-expedition';

/** 測試用固定第一房為寶箱，其餘兩房為商品房。 */
function expedition(): RoomExpedition {
  return new RoomExpedition(['coldbolt', 'firebolt', 'lightning', 'fire_wall', 'soul_strike'],
    { designated: ['coldbolt', 'firebolt'], banished: ['lightning'] }, () => 0);
}

/** 只交付已完成的房間與原生拾取金額，避免透過模擬器修改測試狀態。 */
function clear(run: RoomExpedition, kind: 'fight' | 'pursuit' | 'boss', index: number): void {
  run.observe({ roomCombat: { kind, index, cleared: true }, loot: { zeny: 3 } } as BattleState);
}

/** 打完一區時，保留裝備、卡片、掉落材料、經驗與當局金幣。 */
function result(victory: boolean): BattleSummary {
  return {
    victory, stageId: victory ? 'prontera' : 'payon_cave', jobExpGained: 19, baseExpGained: 101, zenyEarned: 27,
    lootGear: [{ uid: 'coat', itemId: 2301 }], lootCards: [4001], kills: 19,
    fieldRewards: { salvaged: 0, materials: { 984: 3 }, affixShards: { agi: 1 }, baseStones: { 2: 1 } },
  } as unknown as BattleSummary;
}

describe('兩關房間制遠征', () => {
  it('清房、開寶箱與領取都只計算一次。繞路兩次後先擊退追兵才能開店', () => {
    const run = expedition();
    clear(run, 'fight', 0);
    clear(run, 'fight', 0);
    expect(run.wallet()).toBe(13);
    expect(run.visitSide()).toBeUndefined();
    expect(run.distance()).toBe(1);
    const chest = run.choices()[0]!;
    run.take(chest);
    run.take(chest);
    expect(run.wallet()).toBe(3);
    const reward = run.choices()[0]!;
    expect(reward.offer?.level).toBe(2);
    run.take(reward);
    run.take(reward);
    expect(run.tracks.rows()[0].cards).toHaveLength(1);
    run.proceed();
    expect(run.visitSide()).toBeUndefined();
    expect(run.screen()).toBe('doors');
    run.chooseDoor('skill');
    expect(run.choices()[0]?.offer?.id).toBe('coldbolt');
    run.take(run.choices()[0]);
    expect(run.proceed()).toEqual({ kind: 'fight', index: 1, threat: 1 });
    clear(run, 'fight', 1);
    const coins = run.wallet();
    expect(run.visitSide()).toEqual({ kind: 'pursuit', index: 2, threat: 1 });
    run.chooseDoor('skill');
    expect(run.screen()).toBe('combat');
    clear(run, 'pursuit', 2);
    expect(run.wallet()).toBe(coins);
    expect(run.distance()).toBe(2);
    expect(run.threat()).toBe(2);
    expect(run.reward()).toBe('shop');
    const speed = run.choices().find(c => c.item === 'speed')!;
    run.take(speed);
    expect(run.wallet()).toBe(coins);
    run.take(speed, 0);
    expect(run.items()).toEqual(['speed', 'freeze']);
    expect(run.wallet()).toBe(coins - 5);
    run.proceed();
    run.chooseDoor('skill');
    expect(run.choices()[0]?.offer?.id).toBe('firebolt');
    expect(run.choices().some(c => c.offer?.id === 'lightning')).toBe(false);
  });

  it('第二與第三房的裝備、碎片延後入帳。死亡只影響本區，折半為零的材料不送倉庫', () => {
    const run = expedition();
    clear(run, 'fight', 1);
    run.chooseDoor('gear');
    expect(run.choices()).toHaveLength(2);
    run.take(run.choices()[0]);
    run.proceed();
    clear(run, 'fight', 2);
    run.chooseDoor('material');
    run.take(run.choices()[0]);
    expect(run.proceed()?.kind).toBe('boss');
    const defeat = roomSettlement(result(false), -4, run.prizes);
    expect(defeat.baseExpGained).toBe(50);
    expect(defeat.jobExpGained).toBe(0);
    expect(defeat.zenyEarned).toBe(11);
    expect(defeat.lootGear).toHaveLength(2);
    expect(defeat.lootCards).toEqual([4001]);
    expect(defeat.fieldRewards).toEqual({ salvaged: 0, materials: { 984: 1, 985: 1 }, affixShards: { str: 1 }, baseStones: {} });
  });

  it('王房必給擴充。跨關保留軌道、道具與追兵距離，原野獎勵不能被洞穴死亡回扣或重領', () => {
    const run = expedition();
    expect(run.cross()).toBe(false);
    run.use(0, () => false);
    expect(run.items()[0]).toBe('heal');
    run.use(0, () => true);
    clear(run, 'fight', 2);
    run.visitSide();
    run.proceed();
    run.chooseDoor('skill');
    run.take(run.choices()[0]);
    run.proceed();
    clear(run, 'boss', 3);
    expect(run.reward()).toBe('expand');
    run.take(run.choices().find(c => c.offer?.id === 'new')!);
    run.proceed();
    expect(run.screen()).toBe('checkpoint');
    const safe = roomSettlement(result(true), run.balance());
    run.settle(safe);
    run.settle(safe);
    expect(run.cross()).toBe(true);
    expect(run.cross()).toBe(false);
    run.ready();
    expect(run.distance()).toBe(1);
    expect(run.tracks.rows().map(row => row.capacity)).toEqual([3, 3, 2, 4]);
    expect(run.tracks.active()[0]?.id).toBe('coldbolt');
    expect(run.items()).toEqual([null, 'freeze']);
    expect(run.wallet()).toBe(0);
    run.settle(roomSettlement(result(false), 0));
    expect(run.history().map(row => row.exp)).toEqual([101, 50]);
    expect(run.cross()).toBe(false);
  });
});
