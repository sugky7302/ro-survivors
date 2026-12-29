import { describe, expect, it } from 'vitest';
import { meleeContacts } from '../events/melee-contact';
import { MonsterTier } from '../monsters/monster.constants';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { applySkillUpgrade, executeActiveSkill } from '../skills/skill-executor';
import { getTalentById, isPoolTalent } from '../talents/talent.rules';
import { GUNPOWDER_BASH } from '../talents/gunpowder-bash';
import { legacyExpedition } from '../testing/legacy-expedition';
import { GUNPOWDER_BASH_PART } from './battle-gunpowder-bash';
import type { BattleInitConfig } from './battle-init';
import { DefaultBattleSimulator } from './battle-simulator';

/** 取得固定種子的局，測試直接供應敵人與首級選卡。 */
function run(options?: Partial<BattleInitConfig>) {
  const { setup } = legacyExpedition();
  const config: BattleInitConfig = {
    ...setup, stageId: 'prontera', seed: 4373, skillPoolRules: true, talentGrowthRules: true,
    gunpowderBashTrial: true, ...options,
  };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.drainEvents();
  return { config, sim };
}

/** 排入實際升級手牌，並走正常的選卡與狀態更新。 */
function firstLevel(sim: DefaultBattleSimulator): void {
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
}

/** 在玩家身邊加入一個可受擊目標。 */
function enemy(sim: DefaultBattleSimulator, dx: number, dy: number, hp = 500_000, tier: MonsterTier = MonsterTier.Normal) {
  const id = sim.spawnTestMonster({ defId: 'poring', tier, x: sim.playerX + dx, y: sim.playerY + dy, hp })!;
  return sim.monstersById.get(id)!;
}

/** 執行狂擊正常選敵及直接命中流程，略過與目標選取無關的計時。 */
function bash(sim: DefaultBattleSimulator) {
  const slot = sim.skills.find(skill => skill.id === 'bash')!;
  const cast = executeActiveSkill(slot, sim.buildSkillHost(sim.getBuffSnapshot()));
  const events = sim.drainEvents();
  const started = events.find(event => event.type === 'skill_cast' && event.skillId === 'bash');
  return { cast, events, contact: started && meleeContacts.get(started) };
}

describe('火藥狂擊', () => {
  it('首級三選一只在試玩且兩招皆已學時出現。正式天賦不可配置', () => {
    const { sim } = run();
    firstLevel(sim);
    expect(getTalentById(GUNPOWDER_BASH.id)).toBe(GUNPOWDER_BASH);
    expect(isPoolTalent(GUNPOWDER_BASH)).toBe(false);
    expect(sim.pendingPicker?.choices).toHaveLength(3);
    expect(sim.pendingPicker?.choices[0]?.targetId).toBe(GUNPOWDER_BASH.id);
    expect(sim.config.expeditionPlan?.pickedTalents).toEqual({});
    sim.choosePickerOption(1);
    sim.level = 3;
    sim.pendingLevelUps = 1;
    sim.openLevelPicker('level');
    expect(sim.pendingPicker?.choices.some(choice => choice.targetId === GUNPOWDER_BASH.id)).toBe(false);

    for (const setup of [
      { gunpowderBashTrial: undefined, testInitialSkills: ['bash', 'magnum'] },
      { testInitialSkills: ['magnum'] },
      { testInitialSkills: ['bash'] },
    ]) {
      const { sim: other } = run(setup);
      firstLevel(other);
      expect(other.pendingPicker?.choices.some(choice => choice.targetId === GUNPOWDER_BASH.id)).toBe(false);
    }
  });

  it('多目標的狂擊只引爆一次。首敵死亡仍使用該敵命中位置', () => {
    const { sim } = run();
    firstLevel(sim);
    sim.choosePickerOption(0);
    const magnum = sim.skills.find(skill => skill.id === 'magnum')!;
    magnum.cooldownMs = 7890;
    applySkillUpgrade(sim.skills.find(skill => skill.id === 'bash')!, { aspect: 'targets', rarity: 0, amount: 2 });
    const defeated = enemy(sim, 30, 0, 1);
    const otherBashTarget = enemy(sim, 80, 0);
    const side = enemy(sim, 100, 60);
    const outside = enemy(sim, 30, 170);
    const result = bash(sim);
    const effects = result.events.filter(event => event.type === 'fx' && event.fx === 'fx_gunpowder_bash');
    const damage = result.events.filter(event => event.type === 'damage' && event.part === GUNPOWDER_BASH_PART);
    expect(defeated.dead).toBe(true);
    expect(effects).toEqual([expect.objectContaining({ x: defeated.x, y: defeated.y })]);
    expect(result.contact?.events).toContain(effects[0]);
    expect(result.contact?.events).toContainEqual(expect.objectContaining({
      type: 'sfx', sound: 'talentGunpowderImpact', volume: 0.86, limit: 1,
    }));
    expect(damage).toEqual([
      expect.objectContaining({ x: otherBashTarget.x, y: otherBashTarget.y, element: 'fire' }),
      expect.objectContaining({ x: side.x, y: side.y, element: 'fire' }),
    ]);
    expect([side.kx, side.ky, outside.hp, magnum.cooldownMs]).toEqual([0, 0, 500_000, 7890]);
    expect(result.events.some(event => event.type === 'skill_cast' && event.skillId === 'magnum')).toBe(false);
  });

  it('落空與未選卡的狂擊不引爆。擊中單一頭目只追加一段', () => {
    const { sim } = run();
    const boss = enemy(sim, 40, 0, 500_000, MonsterTier.Mvp);
    expect(bash(sim).contact).toBeUndefined();
    firstLevel(sim);
    sim.choosePickerOption(0);
    const result = bash(sim);
    expect(result.events.filter(event => event.type === 'damage' && event.part === GUNPOWDER_BASH_PART)).toHaveLength(1);
    expect(boss.hp).toBeLessThan(500_000);
    boss.x = sim.playerX + 300;
    expect(bash(sim)).toMatchObject({ cast: false, events: [] });
  });

  it('衍生火傷不觸發裝備的追加施放', () => {
    const { sim } = run();
    firstLevel(sim);
    sim.choosePickerOption(0);
    // 只有火圈命中存活的側敵。普通的物理命中此時必定觸發不義之刃。
    sim.derived = { ...sim.derived, ext: { ...sim.derived.ext, sonicBlowChance: 1 } };
    enemy(sim, 30, 0, 1);
    enemy(sim, 100, 60);
    expect(bash(sim).events).toContainEqual(expect.objectContaining({
      type: 'damage', skillId: 'magnum', part: GUNPOWDER_BASH_PART,
    }));
    expect(sim.gearEffectState.cooldowns['injustice']).toBeUndefined();
  });

  it('選卡只清除狂擊冷卻一次，保留固定動作及怒爆冷卻', () => {
    const { sim } = run({ phasedSkills: true, training: true });
    enemy(sim, 44, 0);
    firstLevel(sim);
    const bashSlot = sim.skills.find(skill => skill.id === 'bash')!;
    const magnum = sim.skills.find(skill => skill.id === 'magnum')!;
    bashSlot.phases = { id: 'bash', actionMs: 120, castMs: 0, cooldownMs: 5000 };
    bashSlot.cooldownMs = 5120;
    magnum.cooldownMs = 6500;
    sim.choosePickerOption(0);
    expect(bashSlot.cooldownMs).toBe(120);
    expect(bashSlot.phases).toMatchObject({ actionMs: 120, cooldownMs: 0 });
    expect(magnum.cooldownMs).toBe(6500);
    expect(sim.drainEvents()).not.toContainEqual(expect.objectContaining({ type: 'skill_cast' }));
    let firstRingMs: number | undefined;
    for (let step = 0; step < 600; step++) {
      sim.step(1000 / 60, { moveX: 0, moveY: 0 });
      if (sim.drainEvents().some(event => event.type === 'fx' && event.fx === 'fx_gunpowder_bash')) {
        firstRingMs = sim.elapsedMs;
        break;
      }
    }
    expect(firstRingMs).toBeGreaterThanOrEqual(120);
    expect(firstRingMs).toBeLessThan(170);
    expect(bashSlot.phases?.cooldownMs).toBeGreaterThan(4000);
  });

  it('未選卡維持原選敵。選卡後挑射程內涵蓋最多者，同數挑最近者', () => {
    const { sim } = run();
    const lone = enemy(sim, 40, 0);
    const nearer = enemy(sim, -82, 0);
    enemy(sim, -87, 15);
    const sideEnemies = [enemy(sim, -135, 5), enemy(sim, -141, -25), enemy(sim, -144, 28)];
    bash(sim);
    expect(lone.hp).toBeLessThan(lone.maxHp);
    expect(nearer.hp).toBe(nearer.maxHp);
    firstLevel(sim);
    sim.choosePickerOption(0);
    const result = bash(sim);
    expect(result.events).toContainEqual(expect.objectContaining({
      type: 'fx', fx: 'fx_gunpowder_bash', x: nearer.x, y: nearer.y,
    }));
    for (const monster of sideEnemies) {
      expect(result.contact?.events).toContainEqual(expect.objectContaining({
        type: 'fx', fx: 'fx_gunpowder_bash_ignite', x: monster.x, y: monster.y,
      }));
    }
  });

  it('快照可還原首級待選卡與選卡後的冷卻。載入已選天賦不會再重置冷卻', () => {
    const { config, sim } = run();
    firstLevel(sim);
    const hand = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
    const loaded = new DefaultBattleSimulator();
    loaded.fromSnapshot(hand, config);
    expect(loaded.pendingPicker?.choices[0]?.targetId).toBe(GUNPOWDER_BASH.id);
    loaded.drainEvents();
    const bashSlot = loaded.skills.find(skill => skill.id === 'bash')!;
    bashSlot.cooldownMs = 4000;
    loaded.choosePickerOption(0);
    expect(bashSlot.cooldownMs).toBe(0);
    expect(loaded.drainEvents()).not.toContainEqual(expect.objectContaining({ type: 'skill_cast' }));
    bashSlot.cooldownMs = 3456;
    const saved = decodeRunSnapshot(encodeRunSnapshot(loaded.toSnapshot(2)))!;
    sim.fromSnapshot(saved, config);
    expect(sim.config.expeditionPlan?.pickedTalents?.[GUNPOWDER_BASH.id]).toBe(1);
    expect(sim.skills.find(skill => skill.id === 'bash')?.cooldownMs).toBeCloseTo(3456);
    enemy(sim, 40, 0);
    expect(bash(sim).events.some(event => event.type === 'fx' && event.fx === 'fx_gunpowder_bash')).toBe(true);
  });
});
