import { describe, expect, it, vi } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { JobId } from '../jobs/job.constants';
import { MonsterTier } from '../monsters/monster.constants';
import { petFetchStats } from '../pets/pet-training.rules';
import { PetSignatureKind } from '../pets/pet-signature.constants';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import type { BattleTestInitialSkill, BattleTestMonsterSpec } from '../runtime/battle-init';
import { createMulberry32 } from '@engine';
import { createRuntimeSkillSlot, executeActiveSkill, tickSkillSlot } from '../skills/skill-executor';

/** 建立固定地形與亂數的戰鬥。停用關卡生成，以控制目標順序。 */
function setup(
  skills: readonly BattleTestInitialSkill[] = [], seed = 237, deadTargetMultiHitRules = true, skillAtomsRules = true,
) {
  const character = createCharacter({
    name: 'Target priority', job: JobId.Mage, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'target-priority', createdAt: 1, characters: [] });
  const sim = new DefaultBattleSimulator();
  const { player } = sim.init({
    character, stash: normalizeAccountStash({ inventory: [] }), stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY, isStory: true, seed, deadTargetMultiHitRules, skillAtomsRules, rng: createMulberry32(seed), testInitialSkills: skills,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
  });
  /** 以角色為基準放置指定優先層的靜止怪物。 */
  const spawn = (dx: number, dy: number, overrides: Partial<BattleTestMonsterSpec> = {}) =>
    sim.spawnTestMonster({
      defId: 'poring', x: player.x + dx, y: player.y + dy,
      hp: 100_000, statuses: { stunMs: 20_000 }, ...overrides,
    })!;
  const host = sim['buildSkillHost'](sim['getBuffSnapshot']());
  return { sim, host, spawn, player };
}

describe('戰鬥自動鎖定', () => {
  it('單體及近戰普攻先選射程內首領。同層選最近，隱藏及射程外首領略過', () => {
    const { sim, host, spawn } = setup();
    spawn(10, 0);
    spawn(30, 0, { elite: true });
    const nearestBoss = spawn(40, 0, { tier: MonsterTier.Mvp });
    spawn(50, 0, { tier: MonsterTier.Mini });
    const hidden = spawn(20, 0, { tier: MonsterTier.Mini });
    spawn(350, 0, { tier: MonsterTier.Mvp });
    vi.spyOn(sim['bossAttacks'], 'isHidden').mockImplementation((enemy) => enemy.id === hidden);
    const damage = vi.spyOn(host, 'dealDirectDamage').mockImplementation(() => undefined);

    for (const id of ['bash', 'atk_sword']) {
      damage.mockClear();
      expect(executeActiveSkill(createRuntimeSkillSlot(id, id === 'atk_sword'), host)).toBe(true);
      expect(damage).toHaveBeenNthCalledWith(1, expect.objectContaining({ targetId: nearestBoss, skillId: id }));
    }
    expect(host.findEnemyById?.(hidden)).toBeNull();
  });

  it('自動投射物朝射程內的菁英發射，即使普通怪物更近', () => {
    const { host, spawn } = setup();
    spawn(-20, 0);
    spawn(50, 0, { elite: true });
    spawn(-1000, 0, { tier: MonsterTier.Mvp });
    const fire = vi.spyOn(host, 'spawnProjectile').mockImplementation(() => undefined);
    expect(executeActiveSkill(createRuntimeSkillSlot('atk_bow', true), host)).toBe(true);
    expect(fire.mock.calls[0]?.[0].vx).toBeGreaterThan(0);
  });

  it.each([1, 2, 5])('火箭術依層級填滿 %i 個不同目標', (count) => {
    const { host, spawn } = setup();
    const normal = [spawn(30, 0), spawn(55, 0), spawn(70, 0)];
    const elite = spawn(85, 0, { elite: true });
    const mini = spawn(90, 0, { tier: MonsterTier.Mini });
    spawn(390, 0, { tier: MonsterTier.Mvp });
    const slot = createRuntimeSkillSlot('firebolt', false);
    slot.mods = { ...slot.mods, count: count - 1 };
    const picked: number[][] = [];
    const findRandomEnemies = host.findRandomEnemies;
    vi.spyOn(host, 'findRandomEnemies').mockImplementation((size, reach) => {
      const targets = findRandomEnemies(size, reach);
      picked.push(targets.map((target) => target.id));
      return targets;
    });
    expect(executeActiveSkill(slot, host)).toBe(true);
    expect(picked).toHaveLength(1);
    const [targets] = picked;
    expect(targets).toHaveLength(count);
    expect(targets.slice(0, Math.min(count, 2))).toEqual([mini, elite].slice(0, count));
    expect(targets.slice(2).sort((a, b) => a - b)).toEqual(count === 5 ? normal : []);
    expect(new Set(targets).size).toBe(count);
  });

  it.each([
    { skillAtoms: false, rules: false, dx: 300 },
    { skillAtoms: false, rules: true, dx: 270 },
    { skillAtoms: true, rules: false, dx: 300 },
    { skillAtoms: true, rules: true, dx: 270 },
  ])('火箭術保留發射備援，技能原子 $skillAtoms，備援版本 $rules', ({ skillAtoms, rules, dx }) => {
    const { sim, host, spawn, player } = setup([], 237, rules, skillAtoms);
    const staleId = spawn(265, 0);
    const stale = host.findEnemyById?.(staleId)!;
    sim['monsters'].find((monster) => monster.id === staleId)!.dead = true;
    spawn(270, 0);
    spawn(300, 0, { elite: true });
    spawn(386, 0, { tier: MonsterTier.Mvp });
    expect(executeActiveSkill(createRuntimeSkillSlot('firebolt', false), host, undefined, stale)).toBe(true);
    expect(sim.drainEvents()).toContainEqual(expect.objectContaining({
      type: 'fx', x: player.x + dx, y: player.y, radius: 40, fx: 'fx_firebolt', durationMs: expect.any(Number),
    }));
  });

  it.each([true, false])('雷擊術保留有效目標，須改選時採用新規則 %s', (rules) => {
    const { sim, host, spawn } = setup([], 237, rules);
    const staleId = spawn(170, 0);
    const queued: Array<() => void> = [];
    vi.spyOn(host, 'scheduleAction').mockImplementation((_delay, effect) => queued.push(effect));
    const damage = vi.spyOn(host, 'dealDirectDamage').mockImplementation(() => undefined);
    expect(executeActiveSkill(createRuntimeSkillSlot('lightning', false), host)).toBe(true);
    const boss = spawn(280, 0, { tier: MonsterTier.Mvp });
    const nearest = spawn(175, 0, { elite: true });
    queued.shift()?.();
    expect(damage).toHaveBeenLastCalledWith(expect.objectContaining({ targetId: staleId }));

    const stale = host.findEnemyById?.(staleId)!;
    expect(executeActiveSkill(createRuntimeSkillSlot('lightning', false), host, undefined, stale)).toBe(true);
    sim['monsters'].find((monster) => monster.id === staleId)!.dead = true;
    queued.shift()?.();
    expect(damage).toHaveBeenLastCalledWith(expect.objectContaining({ targetId: rules ? nearest : boss }));
  });

  it('只有射程外首領時不開始詠唱', () => {
    const { host, spawn } = setup();
    const slot = createRuntimeSkillSlot('soul_strike', false);
    spawn(450, 0, { tier: MonsterTier.Mvp });
    tickSkillSlot(slot, 400, host);
    expect(slot.castingMs).toBe(0);
    spawn(150, 0);
    tickSkillSlot(slot, 150, host);
    expect(slot.castingMs).toBeGreaterThan(0);
  });

  it('目標中心技能鎖定首領，玩家中心技能仍以玩家為中心', () => {
    const { host, spawn, player } = setup();
    spawn(40, 0);
    spawn(80, 0, { elite: true });
    spawn(125, 0, { tier: MonsterTier.Mini });
    const ranged = createRuntimeSkillSlot('thunderstorm', false);
    const self = createRuntimeSkillSlot('grand_cross', false);
    tickSkillSlot(ranged, 400, host);
    tickSkillSlot(self, 400, host);
    expect(ranged.groundCast?.area).toMatchObject({ x: player.x + 125, y: player.y });
    expect(self.groundCast?.area).toMatchObject({ x: player.x, y: player.y });
  });

  it('寵物專屬攻擊使用角色技能的選取規則，範圍查詢可保留原命中順序', () => {
    const { sim, host, spawn, player } = setup();
    const ordinary = spawn(20, 0);
    const elite = spawn(60, 0, { elite: true });
    const boss = spawn(110, 0, { tier: MonsterTier.Mvp });
    const outOfRange = spawn(245, 0, { tier: MonsterTier.Mini });
    expect(host.findEnemiesInRadius(player.x, player.y, 200).map(({ id }) => id)).toEqual([ordinary, elite, boss]);
    expect(host.findEnemiesInRadius(player.x, player.y, 200, 'priority').map(({ id }) => id)).toEqual([boss, elite, ordinary]);
    const hpBefore = sim.getState().monsters.find((monster) => monster.id === boss)!.hp;
    expect(sim['castPetSignature']({
      id: 'poring', x: player.x, y: player.y, facingX: 1, facingY: 0, moving: false,
      nextSearchMs: 0, nextSkillMs: 0, options: petFetchStats({ shared: {}, signatures: {} }),
      signature: { kind: PetSignatureKind.Damage, name: 'Test', icon: 'test', cooldown: 2, growth: 0,
        rank: 1, value: 500, element: 'neutral' },
    })).toBe(true);
    expect(sim.getState().monsters.find((monster) => monster.id === boss)!.hp).toBeLessThan(hpBefore);
    expect(sim.getState().monsters.find((monster) => monster.id === outOfRange)!.hp).toBe(hpBefore);
  });

  it('固定種子與輸入重現同一批戰鬥事件及生命值', () => {
    /** 記錄同一關卡和固定站位下的箭術命中。 */
    const run = () => {
      const { sim, spawn } = setup([{ id: 'firebolt', level: 3 }, 'lightning', 'bash']);
      for (const x of [25, 35, 42, 68, 76]) spawn(x, 0);
      spawn(90, 0, { elite: true });
      spawn(104, 0, { tier: MonsterTier.Mini });
      const events = [];
      for (let step = 0; step < 180; step++) {
        sim.step(1000 / 60, { moveX: 0, moveY: 0 });
        events.push(...sim.drainEvents());
      }
      expect(events.some((event) => event.type === 'damage' && event.skillId === 'firebolt')).toBe(true);
      return { events, hp: sim.getState().monsters.map((monster) => monster.hp) };
    };
    expect(run()).toEqual(run());
  });
});
