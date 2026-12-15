import { parseLocalTowerReplays } from '../modes/endless-tower/replay.rules';
import { expect, it } from 'vitest';
import { arenaVersionRules, expeditionConfigs } from '../modes/expedition/expedition-config';
import { MonsterTier } from '../monsters/monster.constants';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { counterPlayerHit, createRuntimeSkillSlot, executeActiveSkill, tickSkillSlot } from '../skills/skill-executor';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

/** 固定角色及亂數，避免把素質差、波次或暴擊誤算成職業倍率。 */
function encounter(job: 'star_gladiator' | 'alchemist' | 'blacksmith' | 'soul_linker', tier: MonsterTier, easy = false, defId = 'poring') {
  const { setup, first } = legacyExpedition();
  const config = expeditionConfigs({ ...setup, stageId: 'prontera', character: { ...first, job, promotion: job },
    difficulty: { ...setup.difficulty, easy: easy ? 1 : 0 }, rng: () => 0.5 },
  { seed: 42, rules: arenaVersionRules(), debugEvents: false, walkGrid: null, isWalkable: () => true }).initial;
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  const targetId = sim.spawnTestMonster({ defId, tier, x: sim.playerX + 25, y: sim.playerY, hp: 1000000 })!;
  const target = sim.monstersById.get(targetId)!;
  /** 直接讀取實際扣血，保留命中後狀態供下一擊驗證。 */
  function hit(skillId: string) {
    // 續玩重建怪物物件，必須按 ID 重新取得本局的實體。
    const current = sim.monstersById.get(targetId)!;
    const before = current.hp;
    sim.dealSkillDamage({ targetId, skillId, isBasic: skillId === 'atk_axe', element: 'neutral', rawDamage: 1000,
      fromX: sim.playerX, fromY: sim.playerY, hitFlags: ACTIVE_SKILL_SPECS[skillId].hit });
    return before - current.hp;
  }
  return { config, sim, target, hit };
}

it('拳聖踢技只在非簡易 MVP 場合取代原倍率，小頭目與一般目標維持原值', () => {
  const normal = encounter('star_gladiator', MonsterTier.Normal).hit('heel_drop');
  expect(encounter('star_gladiator', MonsterTier.Mini).hit('heel_drop')).toBeCloseTo(normal * 0.35, -1);
  expect(encounter('star_gladiator', MonsterTier.Mvp).hit('heel_drop')).toBeCloseTo(normal * 1.75, -1);
  expect(encounter('star_gladiator', MonsterTier.Mvp, true).hit('heel_drop')).toBe(normal);
});

it('鍊金術師強酸的易傷仍為五秒 15%，不重複套用破甲，金錢攻擊不加成', () => {
  const { hit, target } = encounter('alchemist', MonsterTier.Mvp);
  const base = hit('mammonite');
  const normal = encounter('alchemist', MonsterTier.Normal);
  expect(base).toBeCloseTo(normal.hit('mammonite') * 0.65, -1);
  expect(hit('acid_terror')).toBeCloseTo(normal.hit('acid_terror') * 3, -1);
  expect(target.statuses).toMatchObject({ vulnMult: 0.15, vulnMs: 5000 });
  expect(target.statuses.shadowStacks ?? 0).toBe(0);
  expect(hit('mammonite')).toBeCloseTo(base * 1.15, -1);
  expect(encounter('blacksmith', MonsterTier.Mvp).hit('vending'))
    .toBe(encounter('blacksmith', MonsterTier.Normal).hit('vending'));
});

it('還擊踢等待受擊，冷卻期間不能連續反擊', () => {
  const { sim, target } = encounter('star_gladiator', MonsterTier.Mvp);
  const host = sim.buildSkillHost(sim.getBuffSnapshot());
  const slot = createRuntimeSkillSlot('counter_kick', false);
  const attacker = sim.toSkillTargetRef(target);
  tickSkillSlot(slot, 10000, host);
  expect(target.hp).toBe(target.maxHp);
  counterPlayerHit(slot, attacker, host);
  const remaining = target.hp;
  expect(remaining).toBeLessThan(target.maxHp);
  counterPlayerHit(slot, attacker, host);
  expect(target.hp).toBe(remaining);
  tickSkillSlot(slot, slot.cooldownMs + 1, host);
  counterPlayerHit(slot, attacker, host);
  expect(target.hp).toBeLessThan(remaining);
});

it('新版續玩保留倍率，舊存檔缺省時不可追溯套用', () => {
  const { sim, config } = encounter('star_gladiator', MonsterTier.Mvp);
  expect(encounter('alchemist', MonsterTier.Mvp).config.dodgeCounterRules).toBe(false);
  const saved = sim.toSnapshot(1);
  expect(saved.starSkillRules).toBe(1);
  expect(saved.dodgeCounterRules).toBe(1);
  expect(saved.mvpSkillRules).toBe(1);
  sim.fromSnapshot(saved, config);
  expect(sim.getState().starSkillRules).toBe(1);
  expect(sim.getState().mvpSkillRules).toBe(1);
  sim.fromSnapshot({ ...saved, mvpSkillRules: undefined, dodgeCounterRules: undefined, starSkillRules: undefined }, config);
  expect(sim.toSnapshot(2).starSkillRules).toBeUndefined();
  expect(sim.toSnapshot(2).dodgeCounterRules).toBeUndefined();
  expect(sim.toSnapshot(2).mvpSkillRules).toBeUndefined();
});

it('同一拳聖角色重播新舊塔樓時各自沿用錄製版本', () => {
  const { config } = encounter('star_gladiator', MonsterTier.Mvp);
  const recording = {
    id: 'tower', characterId: config.character.id, characterName: 'Tower', job: 'star_gladiator',
    startedAt: 1700000000000, startFloor: 1, maxFloor: 60, floorReached: 1, score: 0,
    seed: 42, totalTicks: 1, runs: [{ moveX: 0, moveY: 0, ticks: 1 }], picks: [],
    build: { level: 40, jobLevel: 10, stats: config.character.stats, talents: {}, skills: [], towerUps: {}, equippedItemIds: [] },
  };
  for (const version of [undefined, 1]) {
    const [replay] = parseLocalTowerReplays(JSON.stringify([{ ...recording, mvpSkillRules: version, dodgeCounterRules: version, starSkillRules: version }]));
    expect(replay).toBeDefined();
    const { base, initial } = expeditionConfigs({ ...config, stageId: 'endless' }, {
      replay, seed: 42, rules: arenaVersionRules(replay), debugEvents: false, walkGrid: null, isWalkable: () => true,
    });
    expect(base.mvpSkillRules).toBe(version === 1);
    expect(initial.starSkillRules).toBe(version === 1);
    expect(initial.dodgeCounterRules).toBe(version === 1);
    expect(initial.mvpSkillRules).toBe(version === 1);
  }
});

it.each([true, false])('太陽的溫暖僅在新版區域脈衝扣血，啟用規則 %s', enabled => {
  const { sim, target, hit } = encounter('star_gladiator', MonsterTier.Normal);
  sim.config = { ...sim.config, starSkillRules: enabled };
  expect(hit('warmth_sun')).toBe(0);
  const host = sim.buildSkillHost(sim.getBuffSnapshot());
  expect(executeActiveSkill(createRuntimeSkillSlot('warmth_sun', false), host)).toBe(true);
  sim.updateZones(0.499, 499);
  expect(target.hp).toBe(target.maxHp);
  sim.updateZones(0.001, 1);
  expect(target.hp < target.maxHp).toBe(enabled);
  expect(hit('frost_diver')).toBe(0);
});

it.each([
  ['blacksmith', 'atk_axe', 1, 1.35],
  ['blacksmith', 'axe_tornado', 0.55, 1.25],
  ['blacksmith', 'axe_boomerang', 1, 1.65],
  ['blacksmith', 'rush_quake', 0.55, 1.25],
  ['blacksmith', 'cart_rush', 1, 1.6],
  ['blacksmith', 'cart_revolution', 0.8, 1.5],
  ['blacksmith', 'ore_discovery', 0.55, 1.15],
  ['blacksmith', 'greed', 0.55, 1.1],
  ['blacksmith', 'zeny_rain', 0.55, 0.9],
  ['blacksmith', 'mammonite', 0.65, 0.65],
  ['soul_linker', 'esma', 1, 2.5],
  ['soul_linker', 'estun', 1, 2],
  ['soul_linker', 'heel_drop', 0.35, 0.6],
  ['soul_linker', 'tornado_kick', 0.4, 0.7],
  ['soul_linker', 'roundhouse', 0.4, 0.7],
  ['soul_linker', 'estin', 1, 1],
  ['soul_linker', 'counter_kick', 1, 1],
] as const)('%s 的 %s 只對非簡易 MVP 使用職業倍率，舊存檔保留原值', (job, id, original, current) => {
  const normal = encounter(job, MonsterTier.Normal).hit(id);
  expect(normal).toBeGreaterThan(0);
  expect(encounter(job, MonsterTier.Mini).hit(id)).toBeCloseTo(normal * original, -1);
  expect(encounter(job, MonsterTier.Mvp, true).hit(id)).toBe(normal);
  // 讀檔會從怪物圖鑑還原階級。使用實際 MVP，避免波利的測試階級被重設。
  const { sim, config, hit } = encounter(job, MonsterTier.Mvp, false, 'mastering');
  const saved = sim.toSnapshot(1);
  expect(saved.mvpSkillRules).toBe(1);
  const unscaled = encounter(job, MonsterTier.Mvp, true, 'mastering').hit(id);
  expect(hit(id)).toBeCloseTo(unscaled * current, -1);
  const legacy = encounter(job, MonsterTier.Mvp, false, 'mastering');
  legacy.sim.fromSnapshot({ ...saved, mvpSkillRules: undefined }, config);
  expect(legacy.sim.config.mvpSkillRules).toBe(false);
  expect(legacy.hit(id)).toBeCloseTo(unscaled * original, -1);
});
