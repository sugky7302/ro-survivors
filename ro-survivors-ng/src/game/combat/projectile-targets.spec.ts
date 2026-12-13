import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { normalizeAccountStash } from '../inventory/account-stash';
import { computeBattleStats } from '../characters/stats/compute-battle-stats';
import { createRuntimeSkillSlot, executeActiveSkill } from '../skills/skill-executor';
import type { SkillExecutionHost, SkillTargetRef, RuntimeSkillSlot } from '../skills/skill-execution-host';

/** 建立一個只記錄投射物參數的測試宿主；`enemies` 決定同時可瞄準的敵人。 */
function createHost(enemies: readonly SkillTargetRef[], overrides: Partial<SkillExecutionHost> = {}) {
  const base = createCharacter(
    { name: 'Mage', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'projectile-test', createdAt: 1, characters: [] },
  );
  const computed = computeBattleStats({
    character: { ...base, stats: { str: 10, agi: 15, vit: 10, int: 25, dex: 20, luk: 10 } },
    stash: normalizeAccountStash({}),
    runLevel: 1,
    passives: {},
    runItems: {},
    overflowRules: true,
  });
  const launched: { angle: number; pierce: number; damage: number }[] = [];
  const host = {
    playerX: 1000, playerY: 1000,
    playerHp: computed.stats.maxHp, playerMaxHp: computed.stats.maxHp,
    stats: { ...computed.stats, pierceChance: 0 },
    derived: computed.derived,
    buffs: undefined, easyMode: false, rng: () => 0.99,
    facingX: 1, facingY: 0, aimX: 1000, aimY: 1000,
    projectileTargetsRules: true,
    overflowRules: true,
    findNearestEnemy: (range: number) => enemies.find((enemy) =>
      Math.hypot(enemy.x - 1000, enemy.y - 1000) <= range) ?? null,
    findNearestEnemies: (count: number, range: number) => enemies
      .filter((enemy) => Math.hypot(enemy.x - 1000, enemy.y - 1000) <= range)
      .slice(0, count),
    findEnemiesInRadius: () => [], findRandomEnemies: () => [],
    dealDirectDamage: () => {}, spawnProjectile: (params: { vx: number; vy: number; pierce?: number; rawDamage: number }) => {
      launched.push({ angle: Math.atan2(params.vy, params.vx), pierce: params.pierce ?? 0, damage: params.rawDamage });
    },
    spawnZone: () => {}, applyBuff: () => {}, heal: () => {}, hurt: () => {},
    emitFx: () => {}, emitSfx: () => {}, emitSkillCast: () => {}, scheduleAction: (ms: number, fn: () => void) => { if (ms <= 0) fn(); },
    readBuff: () => 0, readPlayerPosition: () => ({ x: 1000, y: 1000 }),
    ...overrides,
  } as unknown as SkillExecutionHost;
  return { host, launched };
}

/** `RuntimeSkillSlot` 是唯讀，測試以建立新物件的方式指定升級值。 */
function withMods(slot: RuntimeSkillSlot, mods: Partial<RuntimeSkillSlot['mods']>): RuntimeSkillSlot {
  return { ...slot, mods: { ...slot.mods, ...mods } } as RuntimeSkillSlot;
}

/** 依指定角度排列 4 個敵人，距離都在射程內。 */
const enemiesAt = (count: number): SkillTargetRef[] => Array.from({ length: count }, (_, i) => ({
  id: i + 1, defId: 'poring', x: 1000 + Math.cos(i * 0.6) * 200, y: 1000 + Math.sin(i * 0.6) * 200,
  radius: 20, hp: 100, maxHp: 100, isBoss: false, isElite: false, dead: false,
}));

describe('投射物的目標數＝同時瞄準的不同敵人（原作 Gt.fire）', () => {
  it('目標數 4 時同時打 4 個不同方向，穿透為 0', () => {
    const { host, launched } = createHost(enemiesAt(4));
    const slot = withMods(createRuntimeSkillSlot('atk_rod', true), { targets: 3 });
    expect(executeActiveSkill(slot, host)).toBe(true);
    expect(launched).toHaveLength(4);
    // 四個投射物朝不同方向（彼此角度差皆大於 5 度）。
    const angles = launched.map((entry) => entry.angle);
    for (let i = 0; i < angles.length; i++) {
      for (let j = i + 1; j < angles.length; j++) {
        expect(Math.abs(angles[i]! - angles[j]!)).toBeGreaterThan(0.09);
      }
    }
    expect(launched.every((entry) => entry.pierce === 0)).toBe(true);
  });

  it('貫穿機率 100% 時穿透一次', () => {
    const { host, launched } = createHost(enemiesAt(1));
    (host as { stats: typeof host.stats }).stats = { ...host.stats, pierceChance: 1 };
    const slot = createRuntimeSkillSlot('atk_rod', true);
    executeActiveSkill(slot, host);
    expect(launched).toHaveLength(1);
    expect(launched[0]!.pierce).toBe(1);
  });

  it('發數 2 時每個目標各 2 枚', () => {
    const { host, launched } = createHost(enemiesAt(4));
    const slot = withMods(createRuntimeSkillSlot('atk_rod', true), { targets: 3, count: 1 });
    executeActiveSkill(slot, host);
    expect(launched).toHaveLength(8);
  });

  it('舊續玩與舊重播（沒有旗標）維持單一瞄準方向，目標數仍算進穿透', () => {
    const { host, launched } = createHost(enemiesAt(4), { projectileTargetsRules: false });
    const slot = withMods(createRuntimeSkillSlot('atk_rod', true), { targets: 3 });
    executeActiveSkill(slot, host);
    expect(launched).toHaveLength(1);
    // 舊規則保留目標數算進穿透，讓同種子重播的命中序列不變。
    expect(launched[0]!.pierce).toBe(3);
  });

  it('目標數 4 時每發都是完整傷害，不因目標變多而平分', () => {
    const single = createHost(enemiesAt(4));
    executeActiveSkill(withMods(createRuntimeSkillSlot('atk_rod', true), { targets: 0 }), single.host);
    const multi = createHost(enemiesAt(4));
    executeActiveSkill(withMods(createRuntimeSkillSlot('atk_rod', true), { targets: 3 }), multi.host);
    expect(single.launched).toHaveLength(1);
    expect(multi.launched).toHaveLength(4);
    // 原作的單枚傷害與目標數無關：四個目標各吃到的傷害等於單目標時的傷害。
    for (const entry of multi.launched) {
      expect(entry.damage).toBeCloseTo(single.launched[0]!.damage);
    }
  });

  it('敵人不足時只瞄準現有數量', () => {
    const { host, launched } = createHost(enemiesAt(2));
    const slot = withMods(createRuntimeSkillSlot('atk_rod', true), { targets: 3 });
    executeActiveSkill(slot, host);
    expect(launched).toHaveLength(2);
  });
});
