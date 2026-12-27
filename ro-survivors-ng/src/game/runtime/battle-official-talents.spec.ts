import { describe, expect, it } from 'vitest';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { normalizeAccountStash } from '../inventory/account-stash';

import { createAssassinTrialProfile } from '../talents/assassin-trial-profile';
import { buildWizardTrialProfile } from '../talents/wizard-trial-profile';
import { GUNPOWDER_BASH } from '../talents/gunpowder-bash';
import { IRONWALL_BASH } from '../talents/ironwall-bash';
import { TRIDENT_PIERCE } from '../talents/trident-pierce';
import { officialTalentCard, officialTalentPool } from '../progression/official-talent-cards';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import type { BattleInitConfig } from './battle-init';
import { DefaultBattleSimulator } from './battle-simulator';

const input = { moveX: 0, moveY: 0 };

/** 以固定種子和升至天賦輪的合法技能建立存讀檔用的戰鬥。 */
function setup(job: 'wizard' | 'assassin', officialTalents?: true) {
  const profile = job === 'wizard' ? buildWizardTrialProfile() : createAssassinTrialProfile();
  const config: BattleInitConfig = {
    character: profile.character,
    stash: normalizeAccountStash('inventory' in profile ? { inventory: profile.inventory } : profile.stash),
    difficulty: profile.difficulty, stageId: 'byalan', seed: 4373,
    skillPoolRules: true, talentGrowthRules: true, phasedSkills: true,
    skillAtomsRules: 4, deadTargetMultiHitRules: true, officialTalents,
    testInitialSkills: (job === 'wizard' ? ['coldbolt', 'lightning', 'firebolt'] : ['sonic_blow', 'venom_knife', 'grimtooth'])
      .map(id => ({ id, level: 2 })),
  };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  return { sim, config };
}

/** 走實際升級手牌及提交入口，保留可重複的抽牌序列。 */
function chooseTalent(sim: DefaultBattleSimulator, allowed: readonly string[]) {
  for (let i = 0; i < 20; i++) {
    sim.pendingLevelUps = 1;
    sim.openLevelPicker('level');
    const index = sim.pendingPicker?.choices.findIndex(card => allowed.includes(card.targetId)) ?? -1;
    if (index >= 0) return sim.choosePickerOption(index);
    sim.choosePickerOption(0);
  }
  throw new Error('未抽到合格天賦');
}

/** 用正式編解碼器複製局內快照，驗證欄位有經過完整還原。 */
function resume(sim: DefaultBattleSimulator, config: BattleInitConfig) {
  const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(2)))!;
  const restored = new DefaultBattleSimulator();
  restored.fromSnapshot(snapshot, config);
  return restored;
}

describe('正式職業天賦', () => {
  it('只讓對應職階入池，且保留配點、技能與拳刃限制', () => {
    const stats = { vit: 30, luk: 30, dex: 45, int: 0 };
    const knight = officialTalentPool('knight', stats);
    expect(Object.keys(knight)).toEqual([GUNPOWDER_BASH.id, TRIDENT_PIERCE.id, IRONWALL_BASH.id]);
    const { sim } = setup('wizard', true);
    const plan = sim.config.expeditionPlan!;
    expect(Object.keys(officialTalentPool('swordsman', stats))).toHaveLength(0);
    expect(Object.keys(officialTalentPool('assassin', { ...stats, luk: 29 }))).not.toContain('red_shadow');
    expect(Object.keys(officialTalentPool('wizard', { ...stats, dex: 44 }))).not.toContain('doublePageChant');
    expect(officialTalentCard(plan, 'thunderIceNeedle', [createRuntimeSkillSlot('coldbolt', false)])).toBeUndefined();
    expect(officialTalentCard(plan, 'thunderIceNeedle', sim.skills)?.targetId).toBe('thunderIceNeedle');
    const assassin = setup('assassin', true).sim;
    expect(officialTalentCard(assassin.config.expeditionPlan!, 'red_shadow',
      [createRuntimeSkillSlot('atk_dagger', true)])).toBeUndefined();
  });

  it('同時取得兩張巫師卡，存讀檔後獨立結算兩種效果', () => {
    const { config, sim } = setup('wizard', true);
    const both = ['icePrison', 'thunderIceNeedle'] as const;
    chooseTalent(sim, both);
    // 兩張卡作用於相同技能。下一次天賦輪在技能等級 5。
    sim.skills.find(slot => slot.id === 'coldbolt')!.level = 5;
    chooseTalent(sim, both);
    const restored = resume(sim, config);
    expect(Object.keys(restored.config.expeditionPlan?.wizardTalents ?? {}).sort()).toEqual([...both]);
    restored.spawnTestMonster({ defId: 'poring', x: restored.playerX + 55, y: restored.playerY, hp: 80_000 });
    const damage = new Set<string>();
    for (let i = 0; i < 75; i++) {
      restored.step(1000 / 60, input);
      for (const event of restored.drainEvents()) if (event.type === 'damage' && event.part) damage.add(event.part);
    }
    expect({ damage: [...damage], states: restored.config.expeditionPlan?.wizardTalents, skills: restored.skills.map(({ id }) => id), phase: restored.phase }).toMatchObject({ damage: expect.arrayContaining([...both]) });
  });

  it('讀取沒有新欄位的舊快照，且保留刺客選卡後的正式狀態', () => {
    const legacy = setup('assassin');
    expect(resume(legacy.sim, { ...legacy.config, officialTalents: true }).config.expeditionPlan?.officialTalents).toBeUndefined();
    const { sim, config } = setup('assassin', true);
    chooseTalent(sim, ['cross_sonic', 'venom_fangs', 'red_shadow']);
    const restored = resume(sim, config);
    expect(restored.assassinTrial).toMatchObject({ demo: false, venomSpent: [] });
    expect(restored.config.expeditionPlan?.pickedTalents).toEqual(sim.config.expeditionPlan?.pickedTalents);
  });
});
