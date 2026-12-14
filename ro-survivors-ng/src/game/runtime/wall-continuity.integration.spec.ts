import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import { describe, expect, it } from 'vitest';
import { bossTreeSnapshotSchema } from '../bosses/boss-tree-snapshot';
import { createBattleSimulator } from './battle-simulator';
import type { BattleInitConfig } from './battle-init';
import type { BattleSimulator } from './simulator';

const IDLE = { moveX: 0, moveY: 0 };
const STEP_MS = 1000 / 60;

/** 建立可指定地形的測試關卡，讓攻擊與位移走正式的固定步。 */
function config(overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  const character = createCharacter(
    { name: 'Wall test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'wall-test', createdAt: 1, characters: [] },
  );
  return {
    character: { ...character, stats: { ...character.stats, vit: 500 } },
    stageId: 'pyramid',
    stash: normalizeAccountStash({}),
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2000, height: 2000, spawnX: 128.5, spawnY: 100 },
    seed: 1, rng: () => 0.99, ...overrides,
  };
}

/** 將實際模擬快照編解碼後交由新模擬器續玩。 */
function roundTrip(current: BattleSimulator, setup: BattleInitConfig): BattleSimulator {
  const next = createBattleSimulator();
  next.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(current.toSnapshot(0)))!, setup);
  return next;
}

describe('行走格牆面規則', () => {
  it.each(['pyramid', 'maze'] as const)('%s 的近戰怪物接觸範圍跨牆時，玩家不受傷', (stageId) => {
    for (const wall of [true, false]) {
      const initial = config({ stageId, expandedContent: true });
      const sim = createBattleSimulator();
      sim.init({ ...initial, mapBounds: { ...initial.mapBounds!, isWalkable: (x) => !wall || x < 96 || x >= 128 } });
      expect(sim.spawnTestMonster({ defId: 'mummy', x: 95.5, y: 100, hp: 80_000, bornAtSec: -1 })).not.toBeNull();
      sim.drainEvents();
      for (let step = 0; step < 42; step++) sim.step(STEP_MS, IDLE);
      expect(sim.drainEvents().some((event) => event.type === 'damage' && event.isPlayerTarget)).toBe(!wall);
    }
  });

  it('兩側正交格有牆時，玩家無法斜向進入對角的可走格', () => {
    const sim = createBattleSimulator();
    sim.init(config({ mapBounds: {
      width: 320, height: 320, spawnX: 95.5, spawnY: 95.5,
      isWalkable: (x, y) => (x < 96 && y < 96) || (x >= 96 && y >= 96),
    } }));
    const { player } = sim.step(STEP_MS, { moveX: 1, moveY: 1 });
    expect(player).toMatchObject({ x: 95.5, y: 95.5 });
  });

  it('有牆時 Deviling 的衝鋒預警縮到牆前，位移停止且沒有隔牆傷害', () => {
    const sim = createBattleSimulator();
    const setup = config({ mapBounds: {
      width: 2000, height: 2000, spawnX: 646, spawnY: 400,
      isWalkable: (x, y) => x < 480 || x >= 512 || y < 320 || y >= 480,
    } });
    sim.init(setup);
    sim.fromSnapshot({
      ...sim.toSnapshot(0), time: 361, nextBoss: 2,
      bosses: [{
        id: 'deviling', x: 350, y: 400, hp: 500_000, maxHp: 500_000,
        combat: { v: 1, gcd: 0, cooldowns: [] },
      }],
    }, setup);
    const first = sim.step(STEP_MS, IDLE);
    const attack = first.monsters.find(({ defId }) => defId === 'deviling');
    // 選到 Carga infernal 的種子依控制器配置而定。以正式快照鎖定其他招式。
    const saved = sim.toSnapshot(0);
    const tree = bossTreeSnapshotSchema.parse(saved.bosses[0]['bossTree']);
    const combat = saved.bosses[0]['combat'] as { cooldowns: { skill: string }[] };
    expect(attack).toBeDefined();
    expect(combat.cooldowns.some(({ skill }) => skill === 'Carga infernal')).toBe(true);
    sim.fromSnapshot({
      ...saved,
      bosses: [{
        ...saved.bosses[0],
        bossTree: {
          ...tree, globalReadyAt: 0,
          readyAt: combat.cooldowns.map(({ skill }) => skill === 'Carga infernal' ? 0 : tree.born + 300_000),
        },
      }],
    }, setup);
    sim.drainEvents();
    const warning = sim.step(STEP_MS, IDLE).monsters.find(({ defId }) => defId === 'deviling')?.bossTelegraphs?.[0];
    if (warning?.kind !== 'line') throw new Error('缺少衝鋒預警');
    expect(warning.x + warning.radius).toBeGreaterThanOrEqual(470);
    expect(warning.x + warning.radius).toBeLessThan(480);
    for (let step = 0; step < 85; step++) sim.step(STEP_MS, IDLE);
    const boss = sim.getState().monsters.find(({ defId }) => defId === 'deviling')!;
    expect(boss.x).toBeGreaterThanOrEqual(470);
    expect(boss.x).toBeLessThan(480);
    expect(sim.drainEvents().some((event) => event.type === 'damage' && event.skillId === 'mob_deviling')).toBe(false);
  });

  it('鏈結拉扯結束時，怪物仍留在牆前', () => {
    const sim = createBattleSimulator();
    const initial = config();
    sim.init({ ...initial, mapBounds: {
      ...initial.mapBounds!, spawnX: 160, isWalkable: (x) => x < 96 || x >= 128,
    } });
    const id = sim.spawnTestMonster({ defId: 'mummy', x: 72, y: 100, hp: 80_000, bornAtSec: -1 });
    (sim as unknown as { chainProvoked(radius: number, durationMs: number): void }).chainProvoked(100, 800);
    for (let step = 0; step < 22; step++) sim.step(STEP_MS, IDLE);
    const monster = sim.getState().monsters.find((entry) => entry.id === id)!;
    expect(monster.x).toBeGreaterThan(80);
    expect(monster.x).toBeLessThan(96);
  });

  it('點地移動即使單步可走更遠，也會停在目前路徑點', () => {
    const sim = createBattleSimulator();
    sim.init(config());
    const { player } = sim.step(STEP_MS, { moveX: 1, moveY: 0, waypointDistance: 0.5 });
    expect(player.x).toBeCloseTo(129, 6);
  });
});

describe('金字塔續玩快照', () => {
  it('地上資源的數值與兩種吸附旗標完整往返，讀檔不再次乘金幣倍率', () => {
    const sim = createBattleSimulator();
    const setup = config();
    sim.init(setup);
    const pickups = ['gem_blue', 'gem_yellow', 'gem_red', 'zeny', 'meat', 'magnet', 'loot', 'card', 'egg'].map((kind, i) => ({
      kind, x: 100 + i, y: 400, value: 41 + i,
      magnet: i % 2 === 0, vacuum: i % 3 === 0,
      ...(i >= 6 ? { ref: 4001 + i, quality: 1 } : {}),
    }));
    sim.fromSnapshot({ ...sim.toSnapshot(0), pickups }, setup);
    expect(roundTrip(sim, setup).toSnapshot(0).pickups).toEqual(pickups);
  });

  it('角色增益、武器計時與護盾完整往返，忽略舊神祇視窗', () => {
    const sim = createBattleSimulator();
    const setup = config();
    sim.init(setup);
    const initial = sim.toSnapshot(0);
    const buffs = [{ key: 'damage', value: 0.3, remaining: 4, total: 7, permanent: false, stacks: 2 }];
    sim.fromSnapshot({
      ...initial, time: 300, level: 20, pendingLevelUps: 1, skillDeityPending: 1,
      pyramidPlayer: { v: 1, buffs, weapons: [{ id: initial.weapons[0].id, ordinal: 0, timer: 1, cdTotal: 2, casts: 4 }],
        hidden: 2, hideTotal: 4, fire: 1.5, charge: 3, chargeLevel: 2,
        shield: 1.5, shieldHp: 15, bastion: { remaining: 25, absorbed: 10, remainingMs: 2000 }, deityOpen: true },
    }, setup);
    const next = roundTrip(sim, setup);
    expect(next.getState().pendingPicker?.source).toBe('level');
    expect(next.toSnapshot(0).pyramidPlayer).toMatchObject({
      buffs: expect.arrayContaining([
        ...buffs, expect.objectContaining({ key: 'igniteWeapon', remaining: 1.5 }),
        expect.objectContaining({ key: 'swordDanceCharge', remaining: 3, value: 2 }),
      ]),
      weapons: [{ timer: 1, cdTotal: 2, casts: 4 }],
      hidden: 2, hideTotal: 4, shield: 1.5, shieldHp: 15,
      bastion: { remaining: 25, absorbed: 10, remainingMs: 2000 }, deityOpen: false,
    });
    const id = next.getState().pendingPicker!.choices[0].targetId;
    expect(next.chooseSkillDeity(id).pendingPicker?.source).toBe('level');
  });

  it('詠唱中續玩保留原落點，並從剩餘時間結算', () => {
    const sim = createBattleSimulator();
    const id = 'fire_wall';
    const setup = config({ testInitialSkills: [id] });
    const { player } = sim.init(setup);
    const target = { x: player.x + 140, y: player.y };
    sim.spawnTestMonster({ defId: 'mummy', ...target, hp: 100_000, statuses: { stunMs: 10_000 } });
    for (let step = 0; step < 30; step++) sim.step(STEP_MS, IDLE);
    const savedArea = sim.getState().player.skills.find((slot) => slot.id === id)?.castVisual?.area;
    expect(savedArea).toMatchObject(target);
    for (let step = 0; step < 20; step++) sim.step(STEP_MS, { moveX: 0, moveY: 1 });

    const resumed = roundTrip(sim, setup);
    expect(resumed.getState().player.skills.find((slot) => slot.id === id)?.castVisual?.area).toEqual(savedArea);
    resumed.drainEvents();
    for (let step = 0; step < 130; step++) resumed.step(STEP_MS, IDLE);
    const zones = resumed.getState().zones.filter((zone) => zone.skillId === id);
    expect(zones.length).toBeGreaterThan(1);
    expect(zones.every(({ x }) => x === target.x)).toBe(true);
    expect(resumed.drainEvents()).not.toContainEqual(expect.objectContaining({
      type: 'sfx', sound: 'ef_beginspell',
    }));
  });

  it('頭目及詞綴單位還原狀態和圖騰脈衝，缺少排程時從下一輪開始', () => {
    const sim = createBattleSimulator();
    const setup = config({ difficulty: { ...DEFAULT_DIFFICULTY, caster: 1, totem: 1 } });
    sim.init(setup);
    const combat = {
      v: 1, hitGrace: 0.75,
      effects: {
        v: 1, clocks: { stunUntil: 0.7, freezeUntil: 0.4 }, petrified: true,
        burn: { remaining: 2.8, dps: 11, tick: 0.15, src: 'bash' },
      },
    };
    const modifier = { x: 210, y: 120, hp: 1000, maxHp: 3000, damage: 9, speedMult: 1 };
    const seed: RunSnapshotV1 = {
      ...sim.toSnapshot(0), time: 241, nextBoss: 2,
      bosses: [{ id: 'deviling', x: 260, y: 120, hp: 33_000, maxHp: 35_000, combat }],
      pyramidModifiers: { v: 1, minute: 4, nextTotemAt: 300, nextCasterAt: 360,
        totems: [{ ...modifier, id: 't3_totem', pulseIn: 6 }, { ...modifier, id: 't3_totem', pulseIn: 2 }],
        casters: [{ ...modifier, id: 't3_caster', combat }],
      },
    };
    sim.fromSnapshot(seed, setup);
    const before = sim.toSnapshot(0);
    const next = roundTrip(sim, setup);
    const restored = next.toSnapshot(0);
    expect(restored.bosses).toEqual(before.bosses);
    expect(restored.bosses[0]['combat']).toMatchObject({
      hitGrace: 0.75,
      angularStatuses: { stunMs: 700, petrifyMs: 400, burnMs: 2800, burnDps: 11, burnTickMs: 150, burnSrc: 'bash' },
    });
    expect(restored.pyramidModifiers).toEqual(before.pyramidModifiers);
    expect(restored.pyramidModifiers).toMatchObject({
      totems: [
        { id: 't3_totem', hp: 1000, maxHp: 3000, pulseIn: 6 },
        { id: 't3_totem', hp: 1000, maxHp: 3000, pulseIn: 2 },
      ],
      casters: [{ id: 't3_caster', hp: 1000, maxHp: 3000 }],
    });
    sim.fromSnapshot({ ...seed, pyramidModifiers: undefined }, setup);
    expect(sim.toSnapshot(0).pyramidModifiers).toMatchObject({ nextTotemAt: 300, nextCasterAt: 360, casters: [], totems: [] });
  });

  it('讀取原作 closeAt 後保留拾取倒數，往返後仍可勝利結算', () => {
    const sim = createBattleSimulator();
    const setup = config();
    sim.init(setup);
    sim.fromSnapshot({ ...sim.toSnapshot(0), time: 550, nextBoss: 3, closeAt: 550.05, mvpsKilled: ['osiris'] }, setup);
    const next = roundTrip(sim, setup);
    expect(next.toSnapshot(0)).toMatchObject({ time: 550, lootUntil: 550.05, closeAt: 550.05 });
    expect(next.step(51, IDLE).summary?.victory).toBe(true);
  });
});
