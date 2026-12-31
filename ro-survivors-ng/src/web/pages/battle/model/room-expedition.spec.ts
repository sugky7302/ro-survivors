import { describe, expect, it } from 'vitest';
import { normalizeCharacter } from '@game/characters';
import { resolveRoomSkills, roomSkillPool } from '@game/equipment';
import { normalizeAccountStash } from '@game/inventory';
import { DEFAULT_DIFFICULTY, DefaultBattleSimulator, prepareExpedition, type BattleState, type BattleSummary } from '@game/stages';
import { routeDoors } from './room-route';
import { RoomExpedition, roomSettlement } from './room-expedition';

/** 固定第一岔為寶箱，其餘岔路為商店。 */
function expedition(): RoomExpedition {
  return new RoomExpedition(['coldbolt', 'firebolt', 'lightning', 'fire_wall', 'soul_strike'],
    { designated: ['coldbolt', 'firebolt'], banished: ['lightning'] }, () => 0);
}

/** 沿用模擬器的完整欄位。各測試只更換位置、房序、時間與拾取金額。 */
function firstFrame(): BattleState {
  const sim = new DefaultBattleSimulator();
  return sim.init({
    character: normalizeCharacter({
      id: 'mage', name: 'Mage', slot: 0, job: 'mage', record: {},
      look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
    }),
    stash: normalizeAccountStash({}), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    roomTrial: true, seed: 42,
  });
}

const initial = firstFrame();
const center = { x: 640, y: 640 };
const chest = { x: 704, y: 640 };

/** 模擬十五列的房間。北牆位於 y=192，門檻在其下第一格，寶箱靠近角色。 */
function frame(index: number, elapsedMs = 0, player = center, kind: 'fight' | 'pursuit' | 'boss' = 'fight'): BattleState {
  const north = index === 3 ? '#####D#####' : '#D###D###D#';
  return {
    ...initial, monsters: [],
    // 測試房間位於 (640,640)，與正式模擬器原先的地圖中心不同。
    mapBounds: { ...initial.mapBounds, isWalkable: (x, y) => x >= 352 && x <= 928 && y >= 240 && y <= 1040 },
    roomCombat: { kind, index, cleared: true, remaining: 0, radius: 480, centerX: center.x, centerY: center.y,
      layout: { tileSize: 64, theme: 'field', rows: [north, ...Array<string>(13).fill('#.........#'), '#####E#####'] } },
    player: { ...initial.player, ...player }, wave: { ...initial.wave, elapsedMs }, loot: { ...initial.loot, zeny: 3 },
  };
}

/** 商品房一進場即可看價格或選擇出口，不會另行發放當房寶箱。 */
function visitShop(run: RoomExpedition, index: number, zeny: number): void {
  const base = frame(index);
  const shop = { merchant: center, smith: center, dummy: center, radius: 80, damage: 0, elapsedMs: 0, dps: 0, active: false };
  const state = { ...base, roomCombat: { ...base.roomCombat!, shop }, loot: { ...base.loot, zeny } };
  run.observe(state);
  const stock = run.choices();
  run.observe(state);
  expect(run.choices()).toBe(stock);
  expect(run.shopping()).toBe(true);
  expect(run.screen()).toBe('doors');
  expect(run.chestVisible()).toBe(false);
  expect(run.exitReady()).toBe(true);
}

/** 清房後移動到身旁的寶箱，直接檢查當房選項。 */
function openChest(run: RoomExpedition, index: number, zeny = 3): void {
  /** 提供戰鬥已累計的擊殺金額，選單開關不會產生新的金幣。 */
  const observe = (elapsedMs: number, player = center) => {
    const state = frame(index, elapsedMs, player);
    run.observe({ ...state, loot: { ...state.loot, zeny } });
  };
  observe(0);
  expect(run.screen()).toBe('doors');
  expect(run.destination(0)).toEqual(chest);
  observe(300, chest);
  expect(run.screen()).toBe('choose');
  expect(run.chestVisible()).toBe(false);
}

/** 領取第一個免費獎勵並解鎖出口。必須另選門才會進入下一場戰鬥。 */
function claimFree(run: RoomExpedition, index: number, zeny = 3): void {
  openChest(run, index, zeny);
  const choice = run.choices()[0];
  expect(choice.cost).toBe(0);
  run.take(choice);
  expect(run.proceed()).toBeUndefined();
  expect(run.exitReady()).toBe(true);
  expect(run.screen()).toBe('doors');
}

/** 從首房開始沿技能路線到指定房間，停在已領獎的出口前。 */
function reach(run: RoomExpedition, last: number): void {
  for (let index = 0; index <= last; index++) {
    if (index) expect(run.chooseDoor('skill')).toMatchObject({ kind: 'fight', index });
    claimFree(run, index);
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
    for (let tick = 0; tick < 180 * 60 && !sim.roomCombat?.view.cleared && !sim.summary; tick++) {
      sim.stepIntermediate(1000 / 60, { moveX: 0, moveY: 0 });
    }
    expect(sim.kills).toBe(50);
    run.observe(sim.getState());
    expect(run.screen()).toBe('doors');
    const target = run.destination(0)!;
    const cleared = sim.getState();
    const player = { ...cleared.player, ...target };
    run.observe({ ...cleared, player });
    run.observe({ ...cleared, player, wave: { ...cleared.wave, elapsedMs: cleared.wave.elapsedMs + 360 } });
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

  it('無空位時寶箱落在腳下，等待落地才自動拾取', () => {
    const run = expedition();
    const state = frame(0);
    run.observe({ ...state, mapBounds: { ...state.mapBounds, isWalkable: () => false } });
    expect(run.chest).toEqual(center);
    run.observe(frame(0, 359));
    expect(run.screen()).toBe('doors');
    run.observe(frame(0, 360));
    expect(run.screen()).toBe('choose');
  });

  it('清房後走進寶箱範圍即拾取一次，不必點擊或等落地動畫', () => {
    const run = expedition();
    run.observe(frame(0));
    expect(run.wallet()).toBe(3);
    expect(run.chestVisible()).toBe(true);
    expect(run.choices()).toEqual([]);
    expect(run.doorCount('fight')).toBe(3);
    expect([0, 1, 2].map(i => run.destination(i))).toEqual([chest, chest, chest]);
    expect(run.destination(3)).toBeUndefined();
    expect(run.chooseDoor('gear')).toBeUndefined();
    expect(run.route()).toEqual([1]);
    run.observe(frame(0, 100, center));
    expect(run.screen()).toBe('doors');
    run.observe(frame(0, 120, { x: 640, y: 256 }));
    expect(run.chestVisible()).toBe(true);
    expect(run.destination(2)).toEqual(chest);
    const inside = frame(0, 180, { x: chest.x - 40, y: chest.y });
    run.observe({ ...inside, roomCombat: { ...inside.roomCombat!, cleared: false } });
    expect(run.chestVisible()).toBe(true);
    run.observe(inside);
    expect(run.chestVisible()).toBe(false);
    expect(run.screen()).toBe('choose');
    expect(run.reward()).toBe('skill');
    const options = run.choices();
    run.observe(frame(0, 9999, chest));
    expect(run.choices()).toBe(options);
    run.proceed();
    expect(run.screen()).toBe('choose');
    run.take(options[0]);
    run.take(options[0]);
    expect(run.tracks.active()).toMatchObject([{ id: 'coldbolt', level: 1 }]);
    expect(run.proceed()).toBeUndefined();
    expect(run.screen()).toBe('doors');
    expect(run.cleared()).toBe(1);
    expect(run.wallet()).toBe(3);
    expect(run.destination(1)).toEqual({ x: 640, y: 256 });
    expect(run.observe(frame(0, 11000, chest))).toBeUndefined();
    expect(run.chestVisible()).toBe(false);
    expect(run.observe(frame(0, 11200, { x: 640, y: 256 }))).toEqual({ kind: 'fight', index: 1, threat: 1 });
    expect(run.reward()).toBe('boost');
    expect(run.screen()).toBe('combat');
    expect(run.choices()).toEqual([]);
    expect(run.route()).toEqual([1, 3]);
  });

  it('地圖開啟、暫停或角色死亡時，不會因停在寶箱上而領獎', () => {
    const run = expedition();
    run.observe(frame(0));
    run.mapOpen.set(true);
    run.observe(frame(0, 1000, chest));
    expect(run.chestVisible()).toBe(true);
    run.mapOpen.set(false);
    const near = frame(0, 1200, center);
    run.observe(near);
    expect(run.chestVisible()).toBe(true);
    const landed = frame(0, 1560, chest);
    run.observe({ ...landed, phase: 'paused' });
    run.observe({ ...landed, player: { ...near.player, dead: true } });
    expect(run.screen()).toBe('doors');
    run.observe(landed);
    expect(run.screen()).toBe('choose');
  });

  it('金幣不足時不能尋路或走進稀有房，仍可走免費主線', () => {
    const run = expedition();
    claimFree(run, 0, 9);
    expect(run.destination(2)).toBeUndefined();
    expect(run.chooseDoor('chest')).toBeUndefined();
    const atDoor = frame(0, 400, { x: 896, y: 256 });
    expect(run.observe({ ...atDoor, loot: { ...atDoor.loot, zeny: 9 } })).toBeUndefined();
    expect(run.wallet()).toBe(9);
    expect(run.pathHistory()).toEqual([1]);
    expect(run.distance()).toBe(2);
    expect(run.chooseDoor('skill')).toMatchObject({ kind: 'fight' });
  });

  it('預覽與尋路不扣錢，到門檻才收費，恢復戰鬥與重複事件不重扣', () => {
    const run = expedition();
    claimFree(run, 0, 10);
    run.mapOpen.set(true);
    const target = run.destination(2)!;
    expect(target).toEqual({ x: 896, y: 256 });
    const base = frame(0, 500, target);
    const atDoor = { ...base, loot: { ...base.loot, zeny: 10 } };
    expect(run.observe(atDoor)).toBeUndefined();
    expect(run.wallet()).toBe(10);
    run.mapOpen.set(false);
    expect(run.observe(atDoor)).toEqual({ kind: 'fight', index: 1, threat: 1 });
    expect(run.wallet()).toBe(0);
    run.ready();
    expect(run.observe(atDoor)).toBeUndefined();
    expect(run.chooseDoor('chest')).toBeUndefined();
    expect(run.balance()).toBe(-10);
    expect(roomSettlement(result(true), run.balance()).zenyEarned).toBe(17);
    expect(roomSettlement(result(false), run.balance()).zenyEarned).toBe(8);
  });

  it('追兵攔截時不扣入場費，擊退後進入稀有房才收一次', () => {
    const run = expedition();
    claimFree(run, 0, 10);
    run.distance.set(1);
    expect(run.chooseDoor('chest')?.kind).toBe('pursuit');
    expect(run.balance()).toBe(0);
    const state = frame(1, 500, center, 'pursuit');
    const chase = { ...state, loot: { ...state.loot, zeny: 12 } };
    expect(run.observe({ ...chase, phase: 'paused' })).toBeUndefined();
    expect(run.balance()).toBe(0);
    expect(run.observe(chase)?.kind).toBe('fight');
    expect(run.observe(chase)).toBeUndefined();
    expect(run.wallet()).toBe(2);
    openChest(run, 1, 12);
    expect(run.wallet()).toBe(2);
  });

  it('付費房保留免費主線，連選兩次先擊退追兵再進商店房，商品與寶箱都只扣款一次', () => {
    const run = expedition();
    claimFree(run, 0, 10);
    expect(run.chooseDoor('chest')).toEqual({ kind: 'fight', index: 1, threat: 1 });
    expect(run.distance()).toBe(1);
    expect(run.choices()).toEqual([]);
    openChest(run, 1, 23);
    expect(run.reward()).toBe('chest');
    expect(new Set(run.choices().map(choice => choice.offer?.id)).size).toBe(3);
    for (const choice of run.choices()) expect(choice).toMatchObject({ cost: 0, offer: { kind: 'boost', level: 2 } });
    run.proceed();
    expect(run.screen()).toBe('choose');
    expect(run.wallet()).toBe(13);
    const prize = run.choices()[0];
    expect(prize.offer).toMatchObject({ level: 2, kind: 'boost' });
    run.take(prize);
    run.take(prize);
    expect(run.tracks.rows()[0].cards).toHaveLength(2);
    expect(run.proceed()).toBeUndefined();
    expect(run.exitReady()).toBe(true);
    expect(run.chooseDoor('shop')).toBeUndefined();
    expect(run.pathHistory()).toEqual([1, 4]);
    expect(run.knownDoors(4)).toEqual(run.knownDoors(1).slice(0, 2));
    expect(run.chooseDoor('boost')).toMatchObject({ index: 1 });
    expect(run.pathHistory()).toEqual([1, 4, 3]);
    expect(run.route()).toEqual([1, 3]);
    openChest(run, 1, 23);
    run.take(run.choices()[0]);
    run.proceed();
    expect(run.chooseDoor('shop')).toEqual({ kind: 'pursuit', index: 2, threat: 1 });
    expect(run.distance()).toBe(0);
    expect(run.doorCount('pursuit')).toBe(0);
    const coins = run.wallet();
    const path = run.route();
    const stale = frame(2);
    run.observe({ ...stale, loot: { ...stale.loot, zeny: 23 } });
    expect(run.cleared()).toBe(2);
    expect(run.screen()).toBe('combat');
    const incoming = frame(2, 3000, center, 'pursuit');
    const chase = { ...incoming, loot: { ...incoming.loot, zeny: 23 } };
    expect(run.observe(chase)).toEqual({ kind: 'fight', index: 2, threat: 2 });
    expect(run.observe(chase)).toBeUndefined();
    expect(run.distance()).toBe(2);
    expect(run.threat()).toBe(2);
    expect(run.wallet()).toBe(coins);
    expect(run.route()).toEqual(path);
    expect(run.choices()).toEqual([]);
    visitShop(run, 2, 23);
    expect(run.reward()).toBe('shop');
    expect(run.choices().every(choice => choice.cost > 0 && choice.cost <= 10)).toBe(true);
    const speed = run.choices().find(choice => choice.item === 'speed')!;
    run.take(speed);
    expect(run.replacing()).toBe(speed);
    expect(run.wallet()).toBe(coins);
    run.take(speed, 0);
    run.take(speed, 0);
    expect(run.items()).toEqual(['speed', 'freeze']);
    expect(run.wallet()).toBe(coins - 5);
    expect(run.proceed()).toBeUndefined();
    expect(run.chooseDoor('skill')).toEqual({ kind: 'fight', index: 2, threat: 2 });
    openChest(run, 2, 23);
    expect(run.choices()[0].offer?.id).toBe('firebolt');
    expect(run.choices().some(c => c.offer?.id === 'lightning')).toBe(false);
  });

  it('第三與第四房的裝備、碎片延後入帳。死亡只影響本區，折半為零的材料不送倉庫', () => {
    const run = expedition();
    reach(run, 1);
    expect(run.chooseDoor('gear')).toMatchObject({ kind: 'fight', index: 2 });
    openChest(run, 2);
    expect(run.choices().map(c => c.equipment?.itemId)).toEqual([2102, 2262, 2301]);
    expect(run.choices().every(c => c.equipment && !c.cost)).toBe(true);
    run.take(run.choices()[0]);
    run.take(run.choices()[0]);
    expect(run.prizes).toHaveLength(1);
    run.proceed();
    expect(run.chooseDoor('material')).toMatchObject({ kind: 'fight', index: 3 });
    claimFree(run, 3);
    expect(run.route()).toEqual([1, 2, 5, 9]);
    const defeat = roomSettlement(result(false), -4, run.prizes);
    expect(defeat.baseExpGained).toBe(50);
    expect(defeat.jobExpGained).toBe(0);
    expect(defeat.zenyEarned).toBe(11);
    expect(defeat.lootGear).toHaveLength(2);
    expect(defeat.lootCards).toEqual([4001]);
    expect(defeat.fieldRewards).toEqual({ salvaged: 0, materials: { 984: 1, 985: 1 }, affixShards: { str: 1 }, baseStones: {} });
  });

  it('另一側的門不能越過岔路選取，過期清房畫面也不能重複領錢', () => {
    const run = expedition();
    claimFree(run, 0);
    run.chooseDoor('boost');
    run.observe(frame(0));
    expect(run.wallet()).toBe(3);
    expect(run.route()).toEqual([1, 3]);
    claimFree(run, 1);
    expect(run.chooseDoor('gear')).toBeUndefined();
    expect(run.screen()).toBe('doors');
    expect(run.chooseDoor('skill')).toMatchObject({ index: 2 });
    openChest(run, 2);
    expect(run.choices()[0].offer?.id).toBe('firebolt');
  });

  it('連選兩次付費房先擊退追兵。通過商店後，再由單門進王房', () => {
    const run = expedition();
    claimFree(run, 0, 10);
    for (let i = 1; i <= 2; i++) {
      const reward = i === 1 ? 'chest' : 'shop';
      const next = run.chooseDoor(reward);
      expect(next).toMatchObject({ kind: i % 2 ? 'fight' : 'pursuit', index: i });
      if (i % 2 === 0) {
        expect(run.chooseDoor(null)).toBeUndefined();
        expect(run.observe(frame(i, 0, center, 'pursuit'))).toEqual({ kind: 'fight', index: i, threat: 1 + i / 2 });
      }
      if (reward === 'shop') visitShop(run, i, i * 10);
      else openChest(run, i, i * 10);
      expect(run.reward()).toBe(reward);
      run.take(reward === 'chest' ? run.choices()[0] : run.choices().find(c => c.cost === 10)!);
      expect(run.proceed()).toBeUndefined();
      expect(run.balance()).toBe(-10 * i);
      expect(run.wallet()).toBe(0);
      expect(run.cleared()).toBe(i);
      expect(run.doors()).toHaveLength(2);
      expect(run.chooseDoor('skill')).toMatchObject({ index: i });
      claimFree(run, i, i * 10);
    }
    run.chooseDoor('material');
    claimFree(run, 3, 20);
    expect(run.doorCount('fight')).toBe(1);
    expect(run.doors().map(door => door.reward)).toEqual([null]);
    expect(run.chooseDoor('shop')).toBeUndefined();
    expect(run.chooseDoor(null)).toEqual({ kind: 'boss', index: 4, threat: 2 });
    expect(run.route().at(-1)).toBe(13);
    expect(run.doorCount('boss')).toBe(0);
    expect(run.observe(frame(4, 0, center, 'pursuit'))).toBeUndefined();
    expect(run.threat()).toBe(2);
    run.observe(frame(4, 0, center, 'boss'));
    expect(run.reward()).toBe('expand');
    expect(run.chestVisible()).toBe(false);
    expect(run.balance()).toBe(-20);
  });

  it('王房必給擴充。跨區保留軌道、道具與追兵距離，原野獎勵不能被洞穴死亡回扣或重領', () => {
    const run = expedition();
    expect(run.cross()).toBe(false);
    run.use(0, () => false);
    expect(run.items()[0]).toBe('heal');
    run.use(0, () => true);
    reach(run, 1);
    expect(run.chooseDoor('shop')).toMatchObject({ kind: 'fight', index: 2 });
    visitShop(run, 2, 3);
    run.chooseDoor('gear');
    claimFree(run, 2);
    run.chooseDoor('material');
    claimFree(run, 3);
    expect(run.proceed()).toBeUndefined();
    expect(run.chooseDoor(null)).toMatchObject({ kind: 'boss', index: 4 });
    run.observe(frame(4, 0, center, 'boss'));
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
    expect(run.doors().map(door => door.reward)).toEqual(['skill', 'boost', 'chest']);
    expect(run.distance()).toBe(1);
    expect(run.tracks.rows().map(row => row.capacity)).toEqual([3, 3, 2, 4]);
    expect(run.tracks.active()[0]?.id).toBe('coldbolt');
    expect(run.items()).toEqual([null, 'freeze']);
    expect(run.wallet()).toBe(0);
    expect(run.reward()).toBe('skill');
    claimFree(run, 0, 10);
    expect(run.chooseDoor('chest')).toEqual({ kind: 'pursuit', index: 1, threat: 1 });
    expect(run.balance()).toBe(0);
    run.settle(roomSettlement(result(false), run.balance()));
    expect(run.history().map(row => row.exp)).toEqual([101, 50]);
    expect(run.cross()).toBe(false);
  });

  it('連續五層各重抽一次。獎勵只入帳一次，末層返回城鎮', () => {
    let seed = 0;
    const run = new RoomExpedition(['coldbolt', 'firebolt'], { designated: [], banished: [] },
      () => seed, { area: 1, floor: 1 });
    const gear = new Set<string>();
    for (let floor = 1; floor <= 5; floor++) {
      expect(run.floor()).toBe(floor);
      expect(run.routeSeed()).toBe(seed);
      expect(run.pathHistory()).toEqual([1]);
      seed += .15;
      const doors = run.doors();
      expect(run.knownDoors(1)).toEqual(doors);
      claimFree(run, 0);
      const branch = doors.find(node => node.lane !== 2 &&
        run.nodes().some(next => next.reward === 'material' && routeDoors(run.nodes(), node.id, run.routeSeed()).includes(next)))!;
      run.chooseDoor(branch.reward);
      claimFree(run, 1);
      run.chooseDoor('material');
      claimFree(run, 2);
      run.chooseDoor('gear');
      claimFree(run, 3);
      gear.add(run.prizes.find(choice => choice.equipment)!.equipment!.uid);
      expect(run.chooseDoor(null)).toMatchObject({ kind: 'boss', index: 4 });
      run.observe(frame(4, 0, center, 'boss'));
      for (let i = 0; i < 2 && run.screen() === 'choose'; i++) {
        run.take(run.choices()[0]);
        run.proceed();
      }
      expect(run.screen()).toBe('checkpoint');
      const summary = { ...result(true), stageId: 'payon_cave' };
      run.settle(summary);
      run.settle(summary);
      expect(run.history()).toHaveLength(floor);
      expect(run.cross()).toBe(floor < 5);
      if (floor < 5) run.ready();
    }
    expect(gear.size).toBe(5);
    expect(run.canCross()).toBe(false);
    expect(run.screen()).toBe('summary');
  });
});
