import { describe, expect, it } from 'vitest';
import type { BattleEvent } from '../events/battle-event';
import { remainingStatPoints } from '../characters/character-growth.rules';
import { buildWizardTrialProfile } from '../talents/wizard-trial-profile';
import { MonsterTier } from '../monsters/monster.constants';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { applySkillUpgrade, executeActiveSkill } from '../skills/skill-executor';
import type { WizardTrialTalent } from '../talents/wizard-trial';
import { legacyExpedition } from '../testing/legacy-expedition';
import { type BattleInitConfig } from './battle-init';
import { DefaultBattleSimulator } from './battle-simulator';
import { onWizardColdBoltHit } from './battle-wizard-talents';
import { dealWizardTalentHit } from './wizard-talent-hit';

/** 建立只用固定敵人測試的巫師試玩局。 */
function wizardRun(talent: WizardTrialTalent | undefined, options?: Partial<BattleInitConfig>) {
  const { setup } = legacyExpedition();
  const config: BattleInitConfig = {
    ...setup, character: { ...setup.character, job: 'mage', promotion: 'wizard', equipped: {},
      stats: { str: 1, agi: 1, vit: 38, int: 24, dex: 39, luk: 1 } },
    wizardTalentsTrial: talent, skillAtomsRules: 4, phasedSkills: true,
    skillPoolRules: true, talentGrowthRules: true, deadTargetMultiHitRules: true,
    stageId: 'prontera', seed: 4373, training: true, ...options,
  };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.training?.replace(0, 1);
  sim.drainEvents();
  return { config, sim };
}

/** 由正常選卡介面交付首級手牌。 */
function firstLevel(sim: DefaultBattleSimulator): void {
  sim.level = 2;
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
}

/** 建立方便辨識落點的高生命測試敵人。 */
function enemy(sim: DefaultBattleSimulator, dx: number, dy: number, tier: MonsterTier = MonsterTier.Normal) {
  const id = sim.spawnTestMonster({ defId: 'poring', tier, hp: 500_000, x: sim.playerX + dx, y: sim.playerY + dy })!;
  const monster = sim.monstersById.get(id)!;
  monster.speedMult = 0;
  return monster;
}

/** 推進固定步並收集原始戰鬥事件，避免依賴顯示層時間。 */
function advance(sim: DefaultBattleSimulator, time: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < time; elapsed += 16) {
    sim.step(16, { moveX: 0, moveY: 0 });
    events.push(...sim.drainEvents());
  }
  return events;
}

/** 選取首級試玩卡並把舊事件清掉。 */
function select(sim: DefaultBattleSimulator): void {
  firstLevel(sim);
  sim.choosePickerOption(0);
  sim.drainEvents();
}

/** 對照指定天賦自己的命中項，排除普通技能傷害。 */
function talentDamage(events: readonly BattleEvent[], part: WizardTrialTalent) {
  return events.filter(event => event.type === 'damage' && event.part === part);
}

describe('巫師試玩天賦', () => {
  it('試玩使用預算內的高魔攻配裝，三張卡都備有範圍技能', () => {
    const profile = buildWizardTrialProfile();
    expect(remainingStatPoints(profile.character.level, profile.character.stats)).toBeGreaterThanOrEqual(0);
    const { sim } = wizardRun('icePrison', {
      character: profile.character, stash: { ...legacyExpedition().setup.stash, inventory: profile.inventory },
    });
    expect(sim.stats.matk).toBeGreaterThan(200);
    expect(sim.skills).toContainEqual(expect.objectContaining({ id: 'heavens_drive', level: 6 }));
  });

  it('試玩追加傷害不消耗下一個原招和波次要用的亂數', () => {
    const { sim } = wizardRun('thunderIceNeedle');
    const target = enemy(sim, 130, 0);
    const state = sim.rng.capture?.();
    dealWizardTalentHit(sim, sim.toSkillTargetRef(target), 'lightning', 'thunderIceNeedle', 'wind', 10, target);
    expect(talentDamage(sim.drainEvents(), 'thunderIceNeedle')).toHaveLength(1);
    expect(sim.rng.capture?.()).toEqual(state);
  });

  it('正式局沒有卡，連動需要雙技能，流派依角色配點檢查等號邊界', () => {
    const { sim: formal } = wizardRun(undefined, { testInitialSkills: ['firebolt', 'coldbolt', 'lightning'] });
    const { sim: learnedOne } = wizardRun('thunderIceNeedle', { testInitialSkills: ['coldbolt'] });
    const { sim: complete } = wizardRun('thunderIceNeedle');
    for (const sim of [formal, learnedOne, complete]) firstLevel(sim);
    expect(formal.pendingPicker?.choices.some(choice => choice.targetId === 'thunderIceNeedle')).toBe(false);
    expect(learnedOne.pendingPicker?.choices.some(choice => choice.targetId === 'thunderIceNeedle')).toBe(false);
    expect(complete.pendingPicker?.choices).toHaveLength(3);
    expect(complete.pendingPicker?.choices[0]?.targetId).toBe('thunderIceNeedle');
    for (const dex of [32, 33]) {
      const { config } = wizardRun('doublePageChant');
      const { sim } = wizardRun('doublePageChant', {
        character: { ...config.character, stats: { ...config.character.stats, int: 24, dex } },
      });
      firstLevel(sim);
      expect(sim.pendingPicker?.choices[0]?.targetId === 'doublePageChant').toBe(dex === 33);
    }
  });

  it('冰晶牢保留未用示範，命中真正夾傷敵人，定身與冰凍分開', () => {
    const { sim } = wizardRun('icePrison');
    select(sim);
    const slot = sim.skills.find(slot => slot.id === 'coldbolt')!;
    slot.phases = { id: slot.id, cooldownMs: 15_000, castMs: 0, actionMs: 0 };
    slot.cooldownMs = 15_000;
    expect(talentDamage(advance(sim, 520), 'icePrison')).toHaveLength(0);
    expect(sim.config.expeditionPlan?.wizardTrial?.demo).toBe(true);
    const first = enemy(sim, 120, 0);
    const boss = enemy(sim, 133, 25, MonsterTier.Mvp);
    const events = advance(sim, 350);
    expect(talentDamage(events, 'icePrison')).toHaveLength(2);
    expect(events).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'talentIcePrisonImpact' }));
    expect(first.statuses.icePrisonUntilMs).toBeGreaterThan(sim.elapsedMs);
    expect(first.statuses.freezeMs).toBe(0);
    expect(boss.statuses.icePrisonUntilMs).toBeUndefined();
    expect(slot.cooldownMs).toBeGreaterThan(12_000);
    const firstRoot = first.statuses.icePrisonUntilMs;
    advance(sim, 4_000);
    onWizardColdBoltHit(sim, sim.toSkillTargetRef(first), 2);
    onWizardColdBoltHit(sim, sim.toSkillTargetRef(boss), 2);
    expect(talentDamage(advance(sim, 350), 'icePrison')).toHaveLength(2);
    expect(first.statuses.icePrisonUntilMs).toBe(firstRoot);
  });

  it('引雷冰針使用單一道路，打中線上每個活敵一次，不動搭檔冷卻', () => {
    const { sim } = wizardRun('thunderIceNeedle');
    const anchor = enemy(sim, 110, 0);
    const next = enemy(sim, 174, 18);
    const last = enemy(sim, 220, -16);
    const offLine = enemy(sim, 230, 150);
    select(sim);
    const lightning = sim.skills.find(skill => skill.id === 'lightning')!;
    lightning.phases = { id: lightning.id, cooldownMs: 10_000, castMs: 0, actionMs: 0 };
    lightning.cooldownMs = 10_000;
    const events = advance(sim, 64);
    const hit = talentDamage(events, 'thunderIceNeedle');
    expect(hit).toHaveLength(3);
    for (const target of [anchor, next, last]) expect(target.hp).toBeLessThan(target.maxHp);
    expect(offLine.hp).toBe(offLine.maxHp);
    expect(lightning.cooldownMs).toBeGreaterThan(9_000);
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'skill_cast', skillId: 'lightning' }));
    expect(events).toContainEqual(expect.objectContaining({
      type: 'fx', fx: 'fx_trial_thunder_ice_needle', x: anchor.x, targetX: last.x,
    }));
  });

  it('第一枚有效冰箭觸發一次。單點使用直雷，冰箭的其他段數仍照常命中', () => {
    const { sim } = wizardRun('thunderIceNeedle');
    const target = enemy(sim, 130, 0);
    select(sim);
    advance(sim, 64);
    sim.scheduled.length = 0;
    sim.elapsedMs += 5000;
    const slot = sim.skills.find(skill => skill.id === 'coldbolt')!;
    const lightning = sim.skills.find(skill => skill.id === 'lightning')!;
    const host = sim.buildSkillHost(sim.getBuffSnapshot());
    for (const skill of [slot, lightning]) skill.phases = { id: skill.id, castMs: 0, actionMs: 0, cooldownMs: 5000 };
    slot.casts++;
    applySkillUpgrade(slot, { aspect: 'effect', amount: 1, rarity: 0 });
    executeActiveSkill(slot, host);
    const events = advance(sim, 900);
    const thunder = events.filter(event => event.type === 'fx' && event.fx === 'fx_trial_thunder_ice_needle');
    expect(thunder).toEqual([expect.objectContaining({ x: target.x, y: target.y })]);
    expect(thunder[0]).not.toHaveProperty('targetX');
    expect(talentDamage(events, 'thunderIceNeedle')).toHaveLength(1);
    expect(events.filter(event => event.type === 'damage' && event.skillId === 'coldbolt').length).toBeGreaterThan(1);
  });

  it('雙書各有真正落點，失去次目標時合擊。回音不會再翻書', () => {
    const { sim } = wizardRun('doublePageChant');
    const primary = enemy(sim, 100, 0);
    const secondary = enemy(sim, -170, 0);
    select(sim);
    const launch = advance(sim, 32).find(event => event.type === 'fx' && event.fx === 'fx_trial_double_page_chant');
    expect(launch).toMatchObject({ points: [{ x: primary.x, y: primary.y }, { x: secondary.x, y: secondary.y }] });
    expect(sim.config.expeditionPlan?.wizardTrial?.pending?.targetId).toBe(secondary.id);
    sim.killMonster(secondary);
    const demonstration = talentDamage(advance(sim, 330), 'doublePageChant');
    expect(demonstration).toEqual([expect.objectContaining({ x: primary.x })]);
    const intercept = enemy(sim, 178, 44);
    sim.elapsedMs += 5000;
    const slot = sim.skills.find(skill => skill.id === 'firebolt')!;
    slot.casts = 12;
    const host = sim.buildSkillHost(sim.getBuffSnapshot());
    executeActiveSkill(slot, { ...host, skillHitContext: { extraEcho: true } });
    expect(sim.config.expeditionPlan?.wizardTrial?.pending).toBeUndefined();
    executeActiveSkill(slot, host);
    const damage = talentDamage(advance(sim, 400), 'doublePageChant');
    expect(damage).toHaveLength(2);
    expect(damage).toEqual(expect.arrayContaining([
      expect.objectContaining({ x: primary.x }), expect.objectContaining({ x: intercept.x }),
    ]));
  });

  it('續玩保留候選卡與待落地的示範。已完成的示範只套用一次', () => {
    const { config, sim } = wizardRun('icePrison');
    enemy(sim, 115, 0);
    firstLevel(sim);
    const savedHand = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
    const loaded = new DefaultBattleSimulator();
    loaded.fromSnapshot(savedHand, config);
    loaded.training?.replace(0, 1);
    expect(loaded.pendingPicker?.choices[0]?.targetId).toBe('icePrison');
    loaded.choosePickerOption(0);
    advance(loaded, 32);
    const pending = decodeRunSnapshot(encodeRunSnapshot(loaded.toSnapshot(2)))!;
    sim.fromSnapshot(pending, config);
    sim.training?.replace(0, 1);
    expect(talentDamage(advance(sim, 330), 'icePrison')).toHaveLength(1);
    const root = sim.monsters.find(m => m.statuses.icePrisonUntilMs)?.statuses.icePrisonUntilMs;
    expect(root).toBeGreaterThan(sim.elapsedMs);
    loaded.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(3)))!, config);
    loaded.training?.replace(0, 1);
    expect(loaded.monsters.some(m => m.statuses.icePrisonUntilMs === root)).toBe(true);
    expect(talentDamage(advance(loaded, 350), 'icePrison')).toHaveLength(0);
  });
});
