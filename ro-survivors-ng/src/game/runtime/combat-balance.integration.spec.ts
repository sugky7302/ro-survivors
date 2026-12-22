import { describe, expect, it } from 'vitest';
import { computeBattleStats } from '../characters/stats/compute-battle-stats';
import { arenaVersionRules, expeditionConfigs } from '../modes/expedition/expedition-config';
import { MonsterTier } from '../monsters/monster.constants';
import { skillCardDamageBonus } from '../skills/rules/skill-card-damage';
import { hitAreaPulse } from '../skills/skill-area-atoms';
import type { SkillAtomTask } from '../skills/skill-atom-types';
import { createRuntimeSkillSlot, executeActiveSkill } from '../skills/skill-executor';
import { applySkillUpgrade } from '../skills/skill-upgrades';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

/** 固定亂數與角色，只以新舊規則旗標區分兩局。 */
function encounter(combatBalanceRules: boolean) {
  const { setup, first } = legacyExpedition();
  const config = expeditionConfigs({ ...setup, stageId: 'prontera',
    character: { ...first, job: 'wizard', promotion: 'wizard' }, rng: () => 0.5 },
  { seed: 42, rules: arenaVersionRules(), debugEvents: false, walkGrid: null, isWalkable: () => true }).initial;
  const sim = new DefaultBattleSimulator();
  sim.init({ ...config, combatBalanceRules });
  /** 在玩家右側指定距離放置高生命木樁。 */
  function dummy(dx: number) {
    const id = sim.spawnTestMonster({ defId: 'poring', tier: MonsterTier.Normal,
      x: sim.playerX + dx, y: sim.playerY, hp: 1_000_000 })!;
    return sim.monstersById.get(id)!;
  }
  return { sim, dummy };
}

/** 取得持有指定張數升級卡的技能槽。卡片不帶詞綴，只計張數。 */
function slotWithCards(id: string, cards: number) {
  const slot = createRuntimeSkillSlot(id, false);
  for (let i = 0; i < cards; i++) applySkillUpgrade(slot, { rarity: 0, aspect: 'dmg', amount: 0 });
  return slot;
}

/** 以固定原始傷害結算一次，回傳實際扣血。 */
function damage(rules: boolean, skillId: string, cards: number): number {
  const { sim, dummy } = encounter(rules);
  const target = dummy(25);
  sim.skills.push(slotWithCards(skillId, cards));
  sim.dealSkillDamage({ targetId: target.id, skillId, isBasic: false, element: 'neutral', rawDamage: 10_000,
    fromX: sim.playerX, fromY: sim.playerY });
  return 1_000_000 - target.hp;
}

describe('升級卡增傷', () => {
  it.each([
    ['bowling_bash', 0, 0.05], ['bowling_bash', 5, 0.15], ['bowling_bash', 10, 0.25], ['bowling_bash', 15, 0.25],
    ['advanced_spiral', 0, 0.1], ['advanced_spiral', 5, 0.3], ['advanced_spiral', 10, 0.5], ['firebolt', 10, 0],
  ])('%s 持有 %i 張卡時增傷 %f，舊局維持原傷害', (id, cards, bonus) => {
    expect(skillCardDamageBonus(id, cards)).toBe(bonus);
    const before = damage(false, id, cards);
    expect(Math.abs(damage(true, id, cards) - before * (1 + bonus))).toBeLessThanOrEqual(1);
  });

  it('技能提示的每擊傷害與加成和結算一致', () => {
    const { sim } = encounter(true);
    sim.skills.push(slotWithCards('bowling_bash', 5));
    const info = sim.getSkillTooltipStats('bowling_bash')!;
    const old = encounter(false);
    old.sim.skills.push(slotWithCards('bowling_bash', 5));
    const base = old.sim.getSkillTooltipStats('bowling_bash')!;
    expect(info.upgradeDamage).toBe(0.15);
    expect(info.damagePerHit).toBeCloseTo(base.damagePerHit * 1.15);
    expect(base.upgradeDamage).toBeUndefined();
  });

  it('續玩快照保存規則版本，舊快照不寫入', () => {
    expect(encounter(true).sim.toSnapshot(1).combatBalanceRules).toBe(1);
    expect(encounter(false).sim.toSnapshot(1).combatBalanceRules).toBeUndefined();
  });
});

describe('地面技能全範圍命中', () => {
  it.each(['storm_gust', 'lord_of_vermilion', 'meteor_storm'])('%s 每一擊涵蓋施放範圍，中途進入者從下一擊受傷', (id) => {
    const { sim, dummy } = encounter(true);
    const target = dummy(25);
    const tasks: Extract<SkillAtomTask, { kind: 'areaHit' }>[] = [];
    const host = sim.buildSkillHost(sim.getBuffSnapshot());
    expect(executeActiveSkill(createRuntimeSkillSlot(id, false), { ...host, skillAtoms: {
      ...sim.atomHost,
      /** 攔截各波工作，讓測試逐波結算。 */
      schedule: (_delay, task) => { if (task.kind === 'areaHit') tasks.push(task); },
    } })).toBe(true);
    const [first, second] = tasks;
    const scatter = first.scatter!.area * first.scatter!.factor;
    expect(first.scatter!.cover).toBe(true);
    // 亂數固定 0.5 時落點偏左，右側邊緣的目標只有全範圍判定打得到。
    hitAreaPulse(first, sim.atomHost);
    const late = dummy(25 + scatter + first.radius * 0.5);
    expect(late.hp).toBe(1_000_000);
    expect(target.hp).toBeLessThan(1_000_000);
    hitAreaPulse(second, sim.atomHost);
    expect(late.hp).toBeLessThan(1_000_000);
  });

  it.each([[true, true], [false, false]])('舊施放路徑在新規則 %s 時命中邊緣目標 %s', (rules, hit) => {
    const { sim, dummy } = encounter(rules);
    dummy(25);
    const late = dummy(25 + 150);
    const waves: (() => void)[] = [];
    const host = sim.buildSkillHost(sim.getBuffSnapshot());
    executeActiveSkill(createRuntimeSkillSlot('storm_gust', false), { ...host, skillAtoms: undefined,
      skillAtomsRules: undefined,
      /** 收集延遲波次後立即結算。 */
      scheduleAction: (_delay, action) => { waves.push(action); } });
    for (const wave of waves) wave();
    expect(late.hp < 1_000_000).toBe(hit);
  });
});

describe('刺客與聖騎士的數值調整', () => {
  it.each([[true, 2], [false, 1]])('捨命攻擊在新規則 %s 時每 1 HP 追加 %i 點基礎傷害', (rules, perHp) => {
    const { sim, dummy } = encounter(rules);
    dummy(25);
    const hits: number[] = [];
    const host = sim.buildSkillHost(sim.getBuffSnapshot());
    executeActiveSkill(createRuntimeSkillSlot('advanced_martyr', false), { ...host, playerHp: 10_000,
      playerMaxHp: 10_000, consumeSelfHp: () => undefined,
      /** 只記錄原始傷害，不經防禦與暴擊。 */
      dealDirectDamage: (hit) => { hits.push(hit.rawDamage); } });
    const base = createRuntimeSkillSlot('advanced_martyr', false);
    const plain: number[] = [];
    executeActiveSkill(base, { ...host, playerHp: 1, playerMaxHp: 1,
      consumeSelfHp: () => undefined, dealDirectDamage: (hit) => { plain.push(hit.rawDamage); } });
    expect(hits[0] / plain[0]).toBeCloseTo(1 + 500 * perHp / 78);
  });

  it('拳刃修練每級 5%，舊局維持 3%', () => {
    const { setup, first } = legacyExpedition();
    const character = { ...first, level: 80, jobLevel: 50, job: 'assassin' as const, promotion: 'assassin' as const,
      equipped: { weapon: 'katar' } };
    const stash = { ...setup.stash, inventory: [{ uid: 'katar', itemId: 1252, refine: 0, cards: [] }] };
    /** 以同一把拳刃計算指定投點的傷害倍率。 */
    const mult = (rank: number, combatBalanceRules?: boolean) => computeBattleStats({
      character: { ...character, talents: rank ? { 'assassin.0.p0': rank } : {} }, stash, combatBalanceRules, runLevel: 1, passives: {}, runItems: {},
    }).stats.damageMult;
    expect(mult(5) - mult(0)).toBeCloseTo(0.25);
    expect(mult(1) - mult(0)).toBeCloseTo(0.05);
    expect(mult(5, false) - mult(0, false)).toBeCloseTo(0.15);
  });
});
