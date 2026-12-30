import { describe, expect, it } from 'vitest';
import { meleeContacts } from '../events/melee-contact';
import { executeActiveSkill } from '../skills/skill-executor';
import { IRONWALL_BASH } from '../talents/ironwall-bash';
import { TRIDENT_PIERCE } from '../talents/trident-pierce';
import { legacyExpedition } from '../testing/legacy-expedition';
import type { BattleInitConfig } from './battle-init';
import { demonstrateKnightTalent } from './battle-knight-trial';
import { DefaultBattleSimulator } from './battle-simulator';
import { IRONWALL_BASH_PART } from './battle-ironwall-bash';

const { setup } = legacyExpedition();

/** 走正式的選卡流程，保留指定種子和開局技能。 */
function trial(overrides: Partial<BattleInitConfig> = {}, vit = 30) {
  const config: BattleInitConfig = {
    ...setup, ...overrides, character: { ...setup.character, stats: { ...setup.character.stats, vit } },
    skillPoolRules: true, talentGrowthRules: true, seed: 4373,
  };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  return { sim, config };
}

/** 在有效距離內加入可重複命中的測試敵人。 */
function addEnemy(sim: DefaultBattleSimulator, dx = 35) {
  const id = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + dx, y: sim.playerY, hp: 100_000 })!;
  return sim.monstersById.get(id)!;
}

/** 執行狂擊直接命中，略過和本測試無關的詠唱與冷卻時間。 */
function bash(sim: DefaultBattleSimulator) {
  const slot = sim.skills.find(skill => skill.id === 'bash')!;
  executeActiveSkill(slot, sim.buildSkillHost(sim.getBuffSnapshot()));
  return sim.drainEvents();
}

describe('騎士天賦試玩', () => {
  it('只出現指定的試玩卡，鐵壁狂擊要求已習得狂擊且 VIT 至少為 30', () => {
    for (const [config, vit] of [
      [{ testInitialSkills: ['bash', 'pierce'] }, 30],
      [{ knightTalentTrial: 'ironwall' }, 29],
      [{ knightTalentTrial: 'ironwall', testInitialSkills: ['pierce'] }, 30],
      [{ knightTalentTrial: 'trident', testInitialSkills: ['bash'] }, 30],
    ] as const) {
      const { sim } = trial(config, vit);
      expect(sim.pendingPicker?.choices.map(choice => choice.targetId)).not.toContain(IRONWALL_BASH.id);
      expect(sim.pendingPicker?.choices.map(choice => choice.targetId)).not.toContain(TRIDENT_PIERCE.id);
    }
    expect(trial({ knightTalentTrial: 'ironwall' }).sim.pendingPicker?.choices[0]?.targetId).toBe(IRONWALL_BASH.id);
    expect(trial({ knightTalentTrial: 'trident' }).sim.pendingPicker?.choices[0]?.targetId).toBe(TRIDENT_PIERCE.id);
  });

  it('沒有敵人時保留示範，續玩後首次命中只示範一次且不清除冷卻', () => {
    const { sim, config } = trial({ knightTalentTrial: 'ironwall' });
    sim.choosePickerOption(0);
    demonstrateKnightTalent(sim, sim.buildSkillHost(sim.getBuffSnapshot()));
    const saved = sim.toSnapshot(1);
    expect(saved.expeditionPlan?.knightDemoPending).toBe(true);
    const loaded = new DefaultBattleSimulator();
    loaded.fromSnapshot(saved, config);
    const victim = addEnemy(loaded);
    const slot = loaded.skills.find(skill => skill.id === 'bash')!;
    slot.cooldownMs = 4800;
    demonstrateKnightTalent(loaded, loaded.buildSkillHost(loaded.getBuffSnapshot()));
    const hp = victim.hp;
    expect(hp).toBeLessThan(100_000);
    expect(slot.cooldownMs).toBe(4800);
    demonstrateKnightTalent(loaded, loaded.buildSkillHost(loaded.getBuffSnapshot()));
    expect(victim.hp).toBe(hp);
    expect(loaded.toSnapshot(1).expeditionPlan?.knightDemoPending).toBeUndefined();
  });

  it('持盾量依最大生命且不能疊盾，下一槌在同一接觸點砸碎舊盾', () => {
    const { sim } = trial({ knightTalentTrial: 'ironwall' });
    sim.choosePickerOption(0);
    addEnemy(sim);
    bash(sim);
    const first = sim.config.expeditionPlan?.ironwall!;
    expect(first.capacity).toBe(Math.round(sim.stats.maxHp * 0.08));
    const events = bash(sim);
    const contact = events.flatMap(event => meleeContacts.get(event)?.events ?? []);
    const breakFx = contact.find(event => event.type === 'fx' && event.fx === 'fx_ironwall_land');
    const damage = contact.filter(event => event.type === 'damage' && event.part === IRONWALL_BASH_PART);
    expect(breakFx).toBeDefined();
    expect(contact).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'fx_ironwall_throw', beforeMeleeContact: true }));
    expect(damage).toHaveLength(1);
    expect(damage[0]).toMatchObject({ amount: first.power });
    expect(sim.config.expeditionPlan?.ironwall?.capacity).toBe(first.capacity);
  });

  it('受擊後只反打一次，傷害由盾的儲存值決定', () => {
    const { sim, config } = trial({ knightTalentTrial: 'ironwall' });
    sim.choosePickerOption(0);
    const attacker = addEnemy(sim);
    bash(sim);
    const snapshot = sim.toSnapshot(1);
    const shield = snapshot.expeditionPlan?.ironwall!;
    expect(shield.power).toBeGreaterThan(0);
    const loaded = new DefaultBattleSimulator();
    loaded.fromSnapshot(snapshot, config);
    // 裝備事件的續玩會還原原本的敵人。額外生成第二隻會讓反擊傷害分攤。
    const target = loaded.monstersById.get(attacker.id)!;
    expect(target).toBeDefined();
    const hp = loaded.hp;
    loaded.invulnMs = 0;
    expect(loaded.hurtPlayer(1, target, true)).toBe(true);
    expect(loaded.hp).toBe(hp);
    expect(loaded.config.expeditionPlan?.ironwall).toBeUndefined();
    const breakEvents = loaded.drainEvents();
    expect(breakEvents).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'fx_ironwall_break' }));
    expect(breakEvents).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'fx_ironwall_shard',
      targetX: target.x, targetY: target.y }));
    expect(breakEvents.some(event => event.type === 'damage' && event.part === IRONWALL_BASH_PART)).toBe(false);
    loaded.flushScheduledActions(120);
    expect(loaded.drainEvents()).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'damage', amount: shield.power, part: IRONWALL_BASH_PART }),
    ]));
    loaded.hurtPlayer(1, target, true);
    expect(loaded.hp).toBe(hp - 1);
    expect(loaded.drainEvents().some(event => event.type === 'damage' && event.part === IRONWALL_BASH_PART)).toBe(false);
  });
});
