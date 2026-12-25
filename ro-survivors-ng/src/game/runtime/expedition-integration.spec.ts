import { expect, it, vi } from 'vitest';
import { statusCardBonus } from '../cards/regional-effects';
import { createEmptyMonsterStatuses } from '../combat/damage-pipeline';
import { previewStatEffects } from '../equipment/loadouts/stat-effects';
import * as drops from '../loot/loot-system';
import { normalizeAccountStash } from '../inventory/account-stash';
import { arenaVersionRules, expeditionConfigs } from '../modes/expedition/expedition-config';
import { expeditionUpgrade } from '../progression/level-up-options';
import { tickSkillSlot } from '../skills/skill-executor';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

it('普攻白卡只升一級，不提高每擊傷害，傷害只靠傷害卡', () => {
  const { first, setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character: first, stageId: 'prontera', phasedSkills: true });
  const basic = sim.skills[0];
  const upgrade = expeditionUpgrade(basic, 0, () => 0, new Set());
  const card = { ...upgrade, kind: 'upgrade_skill', targetId: basic.id, id: 'up', titleKey: 'skill.picker.level',
    descriptionKey: 'skill.picker.level', icon: '' } as const;
  const preview = sim.previewPickerChoice(card)!.skill!;
  expect(preview.after.damagePerHit).toBeCloseTo(preview.before!.damagePerHit);
  sim.applyPickerChoice(card);
  expect(sim.getSkillTooltipStats(basic.id)?.damagePerHit).toBe(preview.after.damagePerHit);
  for (const level of [5, 8, 11]) {
    sim.applyPickerChoice({ ...card, rarity: 4, levels: 3 });
    expect(sim.getSkillTooltipStats(basic.id)?.damagePerHit)
      .toBeCloseTo(preview.before!.damagePerHit);
  }
});

it.each(['prontera', 'sunken_story', 'endless'])('%s 新局共用三段計時，只有首圖獲得遠征排程', stageId => {
  const { setup } = legacyExpedition();
  const config = expeditionConfigs({ ...setup, stageId, isStory: stageId === 'sunken_story' },
    { seed: 42, rules: arenaVersionRules(), debugEvents: false, walkGrid: null, isWalkable: () => true });
  for (const mode of [config.base, config.initial]) {
    expect(mode.phasedSkills).toBe(true);
    expect(!!mode.firstExpedition).toBe(stageId === 'prontera');
  }
});

it.each(['mage.0.firebolt_bolts', 'mage.2.echo'])('法師天賦 %s 只在本局選卡後生效', id => {
  const { first, setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  const character = { ...first, job: 'mage' as const, jobLevel: 10, talents: { [id]: id === 'mage.2.echo' ? 3 : 2 } };
  sim.init({ ...setup, character, stageId: 'prontera', phasedSkills: true, overflowRules: true,
    training: true, skillAtomsRules: 4, testInitialSkills: ['firebolt'], rng: () => 0.05 });
  const slot = sim.skills.find(s => s.id === 'firebolt')!;
  expect(sim.stats.skillMods['firebolt']?.effect ?? 0).toBe(0);
  expect(sim.derived.ext['echoResonance']).toBeUndefined();
  const choice = sim.rollCurrentLevelChoices(() => 0).find(c => c.targetId === id)!;
  expect(choice).toBeDefined();
  sim.applyPickerChoice(choice);
  if (id === 'mage.0.firebolt_bolts') {
    expect(sim.stats.skillMods['firebolt'].effect).toBe(1);
    expect(sim.getSkillTooltipStats('firebolt')?.detail).toContainEqual({
      labelKey: 'skill.tooltip.hitsPerTarget', value: 2, bonus: 1,
    });
    sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 30, y: sim.playerY, hp: 1000000 });
    sim.stats = { ...sim.stats, dex: 100, int: 0, doubleChance: 0 };
    let hits = 0;
    for (let i = 0; i < 130; i++) {
      sim.step(20, { moveX: 0, moveY: 0 });
      hits += sim.drainEvents().filter(e => e.type === 'training_hit' && e.skillId === 'firebolt').length;
    }
    expect(hits).toBe(2);
    return;
  }
  sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 30, y: sim.playerY, hp: 100000 });
  sim.stats = { ...sim.stats, dex: 120, int: 0, castHaste: 0, doubleChance: 0 };
  expect(sim.getSkillTooltipStats('firebolt')?.overflow?.doubleChance).toBeCloseTo(0.10);
  expect(sim.getSkillTooltipStats(sim.skills[0].id)?.overflow?.doubleChance).toBe(0);
  const host = sim.buildSkillHost(sim.getBuffSnapshot());
  const times: number[] = [];
  for (let t = 20; t <= 2120; t += 20) {
    tickSkillSlot(slot, 20, host);
    for (const e of sim.drainEvents()) if (e.type === 'skill_cast') times.push(t);
  }
  expect(times).toEqual([2000, 2060]);
});

it('庫克雷卡不直接增加敏捷，對緩速目標才生效', () => {
  const { first, setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  const config = { ...setup, character: { ...first, equipped: { acc1: 'acc' } } };
  sim.init(config);
  const agi = sim.stats.agi;
  sim.init({ ...config, stash: normalizeAccountStash({ inventory: [
    { uid: 'acc', itemId: 2603, baseProgress: { tier: 1, fp: 6 }, cards: [4027] },
  ] }) });
  expect(sim.stats.agi).toBe(agi);
  const statuses = createEmptyMonsterStatuses();
  expect(statusCardBonus(sim.derived.ext, statuses)).toBe(0);
  statuses.slowMs = 10;
  expect(statusCardBonus(sim.derived.ext, statuses)).toBe(0.08);
});

it('近戰橫掃只強化首要目標，前方其餘怪物各命中一次，後方不受傷', () => {
  const { setup, first } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character: first, stageId: 'prontera', skillAtomsRules: 4,
    testInitialTalentEffects: { 'swordsman.1.cleave': 1 }, rng: () => 0.5 });
  for (const dx of [20, 35, -40]) {
    sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + dx, y: sim.playerY, hp: 10000 });
  }
  tickSkillSlot(sim.skills[0], 2000, sim.buildSkillHost(sim.getBuffSnapshot()));
  const damage = sim.monsters.map(m => 10000 - m.hp);
  expect(damage[1]).toBeGreaterThan(0);
  expect(Math.abs(damage[0] - damage[1] * 1.6)).toBeLessThan(2);
  expect(damage[2]).toBe(0);
});

it('阿修羅霸凰拳濺射只命中半徑內的其他敵人，且不遞迴', () => {
  const sim = new DefaultBattleSimulator();
  const { setup, first } = legacyExpedition();
  sim.init({ ...setup, character: { ...first, job: 'monk', promotion: 'monk', spec: 2 },
    stageId: 'prontera', secondJobSkillRules: true,
    testInitialTalentEffects: { 'monk.2.s2a1': 1 }, rng: () => 0.5 });
  const [targetId] = [10, 100, 180].map(dx => sim.spawnTestMonster({
    defId: 'poring', x: sim.playerX + dx, y: sim.playerY, hp: 10000,
  })!);
  sim.dealSkillDamage({ targetId, rawDamage: 100, skillId: 'asura_strike', isBasic: false,
    element: 'neutral', fromX: sim.playerX, fromY: sim.playerY });
  const damage = sim.monsters.map(m => 10000 - m.hp);
  expect(damage[1]).toBeGreaterThan(0);
  expect(Math.abs(damage[0] - damage[1] * 2)).toBeLessThan(2);
  expect(damage[2]).toBe(0);
});

it('怪物等級縮放不會替舊存檔開啟等級雙防，新局則會持續保存', () => {
  const { setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  const config = { ...setup, stageId: 'prontera', phasedSkills: true, monsterScalingRules: true };
  sim.init(config);
  const saved = sim.toSnapshot(1);
  expect(saved.monsterDefenseRules).toBe(1);
  sim.fromSnapshot(saved, config);
  expect(sim.toSnapshot(2).monsterDefenseRules).toBe(1);
  sim.fromSnapshot({ ...saved, monsterDefenseRules: undefined, phasedSkills: undefined }, config);
  expect(sim.toSnapshot(3).monsterScalingRules).toBe(1);
  expect(sim.toSnapshot(3).monsterDefenseRules).toBeUndefined();
  expect(sim.toSnapshot(3).phasedSkills).toBeUndefined();
});

it('施放端與面板共用裝備攻速和副素質', () => {
  const { setup, first } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character: { ...first, equipped: { weapon: 'sword' } },
    stash: { ...setup.stash, inventory: [{ uid: 'sword', itemId: 1104, cards: [],
      baseProgress: { tier: 1, fp: 6 }, affixes: [{ stat: 'attackRate', value: 0.08, tier: 2 }] }] },
    stageId: 'prontera', phasedSkills: true, talentGrowthRules: true });
  const host = sim.buildSkillHost(sim.getBuffSnapshot());
  expect(host.stats.attackRate).toBe(0.08);
  expect(host.derived.scalingStats).toEqual({ agi: sim.stats.agi, vit: sim.stats.vit, luk: sim.stats.luk });
});

it.each([
  [1, false], [16, false], [175, false],
  [1, true], [16, true], [175, true],
])('總 LUK %i、探索者套裝與金幣卡片 %s 時，首張遠征的掉落沿用面板倍率', (luk, withRewards) => {
  const { first, setup } = legacyExpedition();
  const character: typeof first = { ...first, stats: { ...first.stats, luk }, equipped: withRewards
    ? { head_top: 'head', garment: 'cape', shoes: 'shoes' } : {},
  };
  const stash = normalizeAccountStash({ inventory: withRewards ? [
    { uid: 'head', itemId: 2207, cards: [], baseProgress: { tier: 2, fp: 6 } },
    { uid: 'cape', itemId: 2502, cards: [4206], baseProgress: { tier: 2, fp: 6 } },
    { uid: 'shoes', itemId: 2402, cards: [], baseProgress: { tier: 2, fp: 6 } },
  ] : [] });
  const { values, summary } = previewStatEffects(character, stash);
  const sim = new DefaultBattleSimulator();
  const roll = vi.spyOn(drops, 'rollMonsterDeathDrops');
  try {
    for (const firstExpedition of [true, false]) {
      sim.init({ ...setup, character, stash, stageId: 'prontera', firstExpedition, rng: () => 0 });
      sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 30, y: sim.playerY, hp: 1 });
      sim.killMonster(sim.monsters[0]!);
      const input = roll.mock.lastCall?.[0];
      expect(input?.fieldTable).toBe(firstExpedition ? 1 : undefined);
      expect(input?.zenyMult).toBeCloseTo(firstExpedition ? 1 + values.gold / 100 : sim.stats.zenyMult, 12);
      expect(input?.discovery).toBeCloseTo(firstExpedition ? values.discovery / 100 : sim.stats.discovery, 12);
      expect(sim.stats.expMult * 100).toBeCloseTo(summary.derived.expMultPct, 12);
    }
  } finally {
    roll.mockRestore();
  }
});
