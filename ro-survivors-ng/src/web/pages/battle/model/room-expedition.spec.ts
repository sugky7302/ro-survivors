import { describe, expect, it } from 'vitest';
import { normalizeCharacter } from '@game/characters';
import { resolveRoomSkills, roomSkillPool } from '@game/equipment';
import { normalizeAccountStash } from '@game/inventory';
import { DEFAULT_DIFFICULTY, DefaultBattleSimulator, prepareExpedition, type BattleState, type BattleSummary } from '@game/stages';
import { RoomExpedition, roomSettlement } from './room-expedition';

/** 測試用固定第一房為寶箱，其餘六房為商品房。 */
function expedition(): RoomExpedition {
  return new RoomExpedition(['coldbolt', 'firebolt', 'lightning', 'fire_wall', 'soul_strike'],
    { designated: ['coldbolt', 'firebolt'], banished: ['lightning'] }, () => 0);
}

/** 只交付已完成的房間與原生拾取金額，避免透過模擬器修改測試狀態。 */
function clear(run: RoomExpedition, kind: 'fight' | 'pursuit' | 'boss', index: number): void {
  run.observe({ roomCombat: { kind, index, cleared: true }, loot: { zeny: 3 } } as BattleState);
}

/**
 * 從指定的一般房一路選技能到目標岔路。已領取的技能留在軌道中。
 */
function reach(run: RoomExpedition, from: number, to: number): void {
  for (let index = from; index <= to; index++) {
    clear(run, 'fight', index);
    if (index === to) break;
    run.chooseDoor('skill');
    run.take(run.choices()[0]);
    expect(run.proceed()).toMatchObject({ kind: 'fight', index: index + 1 });
  }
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
  it('法師放逐五招後可開局，首間技能房保證指定技能，整個技能池只剩五招', () => {
    const banished = ['firebolt', 'lightning', 'soul_strike', 'napalm', 'fire_wall'];
    const character = normalizeCharacter({
      id: 'mage', name: 'Mage', slot: 0, job: 'mage', record: {},
      look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
      expedition: { core: 'coldbolt', designated: ['coldbolt'], banished },
    });
    const config = prepareExpedition({
      character, stash: normalizeAccountStash({}), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
      roomTrial: true, expandedContent: true, resuming: false, gearScore: 0,
    })!;
    const pool = roomSkillPool(config.character);
    expect(pool).toHaveLength(10);
    const run = new RoomExpedition(pool, resolveRoomSkills(pool, config.character.expedition));
    const sim = new DefaultBattleSimulator();
    sim.init({ ...config, officialTalents: true, seed: 42 });
    expect(sim.getState().roomCombat).toMatchObject({ kind: 'fight', index: 0 });
    for (let tick = 0; tick < 1800 && !sim.roomCombat?.view.cleared && !sim.summary; tick++) {
      sim.stepIntermediate(1000 / 60, { moveX: 0, moveY: 0 });
    }
    run.observe(sim.getState());
    expect(run.screen()).toBe('doors');
    run.chooseDoor('skill');
    expect(run.choices()).toHaveLength(3);
    expect(run.choices()[0].offer?.id).toBe('coldbolt');

    // 將每次抽到的第一招升滿並移出候選，避免依賴隨機抽牌順序。
    const learned = new Set<string>();
    for (let index = 0; index < 5; index++) {
      const card = run.tracks.offers('skill')[0];
      learned.add(card.id);
      for (let level = 1; level <= 5; level++) expect(run.tracks.take(card)).toBe(true);
    }
    expect(learned).toEqual(new Set(pool.filter(id => !banished.includes(id))));
    expect(run.tracks.offers('skill')).toEqual([]);
  });

  it('清房、開寶箱與領取都只計算一次。繞路兩次後先擊退追兵才能開店', () => {
    const run = expedition();
    clear(run, 'fight', 0);
    clear(run, 'fight', 0);
    expect(run.wallet()).toBe(13);
    expect(run.visitSide()).toBeUndefined();
    expect(run.distance()).toBe(1);
    expect(run.doorCount('fight')).toBe(3);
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
    reach(run, 0, 1);
    run.chooseDoor('gear');
    expect(run.choices()).toHaveLength(2);
    run.take(run.choices()[0]);
    run.proceed();
    clear(run, 'fight', 2);
    run.chooseDoor('material');
    run.take(run.choices()[0]);
    expect(run.proceed()).toMatchObject({ kind: 'fight', index: 3 });
    expect(run.route()).toEqual([1, 2, 4, 7]);
    const defeat = roomSettlement(result(false), -4, run.prizes);
    expect(defeat.baseExpGained).toBe(50);
    expect(defeat.jobExpGained).toBe(0);
    expect(defeat.zenyEarned).toBe(11);
    expect(defeat.lootGear).toHaveLength(2);
    expect(defeat.lootCards).toEqual([4001]);
    expect(defeat.fieldRewards).toEqual({ salvaged: 0, materials: { 984: 1, 985: 1 }, affixShards: { str: 1 }, baseStones: {} });
  });

  it('同區繞回裝備路線時，同款獎勵具有不同的物件編號', () => {
    const run = expedition();
    reach(run, 0, 1);
    run.chooseDoor('gear');
    run.take(run.choices()[0]);
    run.proceed();
    reach(run, 2, 3);
    run.chooseDoor('gear');
    run.take(run.choices()[0]);
    run.proceed();
    const [a, b] = run.prizes.map(prize => prize.equipment!);
    expect(a.itemId).toBe(b.itemId);
    expect(a.uid).not.toBe(b.uid);
  });

  it('另一側的門不能越過岔路選取，過期清房畫面也不能重複領錢', () => {
    const run = expedition();
    clear(run, 'fight', 0);
    run.chooseDoor('boost');
    run.take(run.choices()[0]);
    run.proceed();
    clear(run, 'fight', 0);
    expect(run.wallet()).toBe(13);
    expect(run.route()).toEqual([1, 3]);
    clear(run, 'fight', 1);
    run.chooseDoor('gear');
    expect(run.screen()).toBe('doors');
    run.chooseDoor('skill');
    expect(run.choices()[0].offer?.id).toBe('coldbolt');
  });

  it('王房前繞路被追上時先擊退追兵，返回同一岔路後才能入王房', () => {
    const run = expedition();
    clear(run, 'fight', 0);
    run.visitSide();
    run.proceed();
    run.chooseDoor('skill');
    run.take(run.choices()[0]);
    run.proceed();
    reach(run, 1, 6);
    const route = run.route();
    expect(run.doorCount('fight')).toBe(2);
    expect(run.visitSide()).toEqual({ kind: 'pursuit', index: 7, threat: 1 });
    expect(run.doorCount('pursuit')).toBe(1);
    clear(run, 'boss', 7);
    run.chooseDoor('skill');
    expect(run.screen()).toBe('combat');
    clear(run, 'pursuit', 7);
    run.proceed();
    expect(run.route()).toEqual(route);
    run.chooseDoor('skill');
    run.take(run.choices()[0]);
    expect(run.proceed()).toEqual({ kind: 'boss', index: 7, threat: 2 });
    expect(run.route().at(-1)).toBe(18);
    expect(run.doorCount('boss')).toBe(0);
  });

  it('王房必給擴充。跨關保留軌道、道具與追兵距離，原野獎勵不能被洞穴死亡回扣或重領', () => {
    const run = expedition();
    expect(run.cross()).toBe(false);
    run.use(0, () => false);
    expect(run.items()[0]).toBe('heal');
    run.use(0, () => true);
    reach(run, 0, 6);
    run.visitSide();
    run.proceed();
    run.chooseDoor('skill');
    run.take(run.choices()[0]);
    expect(run.proceed()).toMatchObject({ kind: 'boss', index: 7 });
    clear(run, 'boss', 7);
    expect(run.reward()).toBe('expand');
    run.take(run.choices().find(c => c.offer?.id === 'new')!);
    run.proceed();
    if (run.reward() === 'awaken' && run.choices().length) {
      run.take(run.choices()[0]);
      run.proceed();
    }
    expect(run.screen()).toBe('checkpoint');
    const safe = roomSettlement(result(true), run.balance());
    run.settle(safe);
    run.settle(safe);
    expect(run.cross()).toBe(true);
    expect(run.cross()).toBe(false);
    run.ready();
    expect(run.route()).toEqual([1]);
    expect(run.doors().map(door => door.reward)).toEqual(['skill', 'boost']);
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
