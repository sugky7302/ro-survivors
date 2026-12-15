import { expect, it } from 'vitest';
import { rollExpeditionQuality } from '../progression/expedition-quality';
import { expeditionUpgrade } from '../progression/level-up-options';
import { elixirBonus, EXPEDITION_ITEM_BY_ID, itemIncrement } from '../run-items/expedition-items';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { applySkillUpgrade, createRuntimeSkillSlot, tickSkillSlot } from '../skills/skill-executor';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

it('六格按取得順序保存。滿格能疊同物，不能替換，兩瓶藥水和一種祕藥各自限量', () => {
  const { setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init(setup);
  for (const id of ['d_str', 'd_int', 'p_regen', 'p_hp', 'p_speed', 'elixir_luck', 'elixir_greed', 'b_dmg', 'd_luk']) {
    const item = EXPEDITION_ITEM_BY_ID.get(id)!;
    sim.chooseRunItem('bag1', id, itemIncrement(item, 0, () => 0), 0);
  }
  const ids = ['d_str', 'd_int', 'p_regen', 'p_hp', 'elixir_luck', 'b_dmg'];
  expect([...sim.runItemSlots.values()].map(slot => slot.item)).toEqual(ids);
  const str = EXPEDITION_ITEM_BY_ID.get('d_str')!;
  for (const draw of [0.49, 0.5]) sim.chooseRunItem('bag1', str.id, itemIncrement(str, 4, () => draw), 4);
  expect(sim.runItemSlots.get('bag1')).toEqual({ item: 'd_str', vals: [1, 3.5, 4], quality: 4 });
  const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
  sim.fromSnapshot(snapshot, setup);
  expect(sim.toSnapshot(0).runItems).toEqual(snapshot.runItems);
  for (let i = 0; i < 20; i++) {
    const choices = sim.rollCurrentChestChoices();
    expect(new Set(choices.map(c => c.targetId)).size).toBe(3);
    expect(choices.every(c => c.kind === 'run_item' && ids.includes(c.targetId))).toBe(true);
  }
  expect(elixirBonus(sim.runItemSlots, 'luck')).toBeCloseTo(0.1);
  expect(elixirBonus(sim.runItemSlots, 'greed')).toBe(0);
});

it.each(['luck', 'greed', 'exalted', 'exploration'] as const)('祕藥 %s 只生效一次，其他收益不變', key => {
  const sim = new DefaultBattleSimulator();
  sim.init(legacyExpedition().setup);
  const base = key === 'luck' || key === 'greed' ? 0.1 : 0.05;
  const spec = EXPEDITION_ITEM_BY_ID.get('elixir_' + key)!;
  sim.chooseRunItem('bag1', spec.id, itemIncrement(spec, 0, () => 0), 0);
  for (const type of ['luck', 'greed', 'exalted', 'exploration'] as const) {
    expect(elixirBonus(sim.runItemSlots, type)).toBe(type === key ? base : 0);
  }
});

it('各稀有度只從非傷害詞綴抽選，沒有候選時仍可純升級', () => {
  const slot = createRuntimeSkillSlot('soul_strike', false);
  for (const rarity of [0, 1, 2, 3, 4]) {
    for (let i = 0; i <= 20; i++) {
      const card = expeditionUpgrade(slot, rarity, () => i / 20, new Set());
      if (card.aspect === 'dmg') expect(card.amount).toBe(0);
    }
  }
});

it('藍色以下僅白綠不抽離散屬性。傳說衝等直接跨越天賦門檻', () => {
  const slot = createRuntimeSkillSlot('double_attack', false);
  for (const rarity of [0, 1]) {
    for (let i = 0; i < 20; i++) {
      expect(['targets', 'count', 'effect', 'pierce']).not.toContain(
        expeditionUpgrade(slot, rarity, () => i / 20, new Set()).aspect);
    }
  }
  slot.level = 3;
  for (const [random, levels] of [[0.49, 3], [0.5, 4]]) {
    const draws = [0, random];
    const card = expeditionUpgrade(slot, 4, () => draws.shift()!, new Set());
    expect(card.levels).toBe(levels);
    const before = slot.level;
    applySkillUpgrade(slot, card);
    expect(slot.level - before).toBe(levels);
  }
});

it.each([3, 4])('品質 %i 的分裂只在選卡後生效，續玩後子彈不能再次分裂', rarity => {
  const { setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  const config = { ...setup, isStory: true, skillAtomsRules: 4 as const };
  sim.init(config);
  const basic = createRuntimeSkillSlot('atk_bow', true);
  sim.skills = [basic];
  const upgrade = expeditionUpgrade(basic, rarity, () => 0, new Set());
  expect(upgrade.effect).toBe('battle.splitOnHit');
  expect(basic.splitOnHit).toBeFalsy();
  applySkillUpgrade(basic, upgrade);
  expect(expeditionUpgrade(basic, rarity, () => 0, new Set()).effect).not.toBe(upgrade.effect);
  expect(sim.skillSlots).toHaveLength(0);
  expect(sim.runItemSlots.size).toBe(0);
  sim.spawnTestMonster({ defId: 'poring', x: 1300, y: 1200, hp: 5000 });
  sim.spawnTestMonster({ defId: 'poring', x: 1500, y: 1200, hp: 5000 });
  sim.spawnSkillProjectile({
    skillAtom: true, skillId: basic.id, isBasic: true, x: 1300, y: 1200, vx: 100, vy: 0,
    radius: 10, ttlMs: 1000, pierce: 0, rawDamage: 100, element: 'neutral', fx: 'fx_atk_bow',
  });
  sim.updateProjectiles(0, 0, Infinity);
  expect(sim.projectiles).toHaveLength(2);
  const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
  sim.fromSnapshot(saved, config);
  expect(sim.projectiles).toHaveLength(2);
  expect(sim.skills.find(s => s.id === basic.id)?.history).toHaveLength(1);
  for (const p of sim.projectiles) p.x = 1500;
  sim.updateProjectiles(0, 0, Infinity);
  expect(sim.projectiles).toHaveLength(0);
});

it('首輪重抽仍有核心，續玩保留原手牌，略過核心後不再保障', () => {
  const { first, setup } = legacyExpedition();
  const config = { ...setup, stageId: 'prontera', activePerks: ['reroll'] as const, rng: () => 0.99,
    character: { ...first, expedition: { core: 'bash', banished: [] } } };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.applyCheat({ kind: 'levelup' });
  const hand = sim.rerollPicker().pendingPicker!;
  expect(hand.choices[0].targetId).toBe('bash');
  expect(hand.rerollsLeft).toBe(0);
  expect(sim.fromSnapshot(sim.toSnapshot(0), config).pendingPicker?.choices).toEqual(hand.choices);
  sim.choosePickerOption(1);
  sim.applyCheat({ kind: 'levelup' });
  expect(sim.pendingPicker?.choices[0].targetId).not.toBe('bash');
});

it('所有技能都被封禁時跳過空選單，留下明確原因', () => {
  const sim = new DefaultBattleSimulator();
  sim.init(legacyExpedition().setup);
  for (const skill of sim.config.expeditionPlan!.pool) sim.banishedIds.add(skill.id);
  for (const slot of sim.skills) sim.banishedIds.add(slot.id);
  sim.applyCheat({ kind: 'levelup' });
  expect(sim.phase).toBe('running');
  expect(sim.pendingPicker).toBeNull();
  expect(sim.drainEvents()).toContainEqual({ type: 'loot_message', key: 'battle.emptyHand' });
});

it('尋寶與幸運相加一次，只提高稀有以上的相對權重', () => {
  const { setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  const config = { ...setup, rng: () => 0.77 };
  sim.init(config);
  sim.chooseRunItem('bag1', 'elixir_luck', 0.1, 0);
  const expected = rollExpeditionQuality(sim.stats.luckDiscoveryBonus + 0.1, false, () => 0.77);
  const saved = sim.toSnapshot(1);
  for (let i = 0; i < 3; i++) {
    sim.fromSnapshot(saved, config);
    expect(sim.rollCurrentChestChoices().every(c => c.rarity === expected)).toBe(true);
    expect(elixirBonus(sim.runItemSlots, 'luck')).toBe(0.1);
  }
  // 稀有以上基礎權重 19，增加 30% 後普通與精良合計占 81 / 105.7。
  expect(rollExpeditionQuality(0.3, false, () => 0.766)).toBe(1);
  expect(rollExpeditionQuality(0.3, false, () => 0.767)).toBe(2);
});

it('無盡連攜只在盜賊系普攻跨級時提示，二刀連擊命中才判定並保留內冷', () => {
  const { setup, first } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  const config = { ...setup, stageId: 'prontera', rng: () => 0.1,
    character: { ...first, job: 'assassin' as const }, testInitialTalentEffects: { 'assassin.chain': 4 } };
  sim.init(config);
  const basic = sim.skills[0];
  const card = { kind: 'upgrade_skill', targetId: basic.id, aspect: 'dmg', amount: 0.1,
    id: 'up', titleKey: 'skill.picker.level', descriptionKey: 'skill.picker.level', icon: '', rarity: 0 } as const;
  basic.level = 4;
  expect(sim.previewPickerChoice(card)?.chainChance).toBe(0.15);
  basic.level = 9;
  expect(sim.previewPickerChoice(card)?.chainChance).toBe(0.3);
  basic.level = 10;
  expect(sim.previewPickerChoice(card)?.chainChance).toBeUndefined();
  const targetId = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 10, y: sim.playerY, hp: 100000 })!;
  const hit = { targetId, rawDamage: 10, skillId: basic.id, isBasic: true, element: 'neutral',
    fromX: sim.playerX, fromY: sim.playerY };
  sim.dealSkillDamage(hit);
  expect(sim.gearEffectState.cooldowns['assassin_chain']).toBeUndefined();
  for (let i = 0; i < 2; i++) sim.dealSkillDamage({ ...hit, hitContext: { doubleAttack: true } });
  const snapshot = sim.toSnapshot(0);
  // 近戰浮字延遲顯示，先保存剛觸發時的內冷。
  for (let i = 0; i < 4; i++) sim.step(50, { moveX: 0, moveY: 0 });
  const strikes = sim.drainEvents().filter(e => e.type === 'damage' && e.skillId === 'sonic_blow');
  expect(strikes).toHaveLength(1);
  expect(strikes[0]).toMatchObject({ crit: true });
  expect(sim.skillSlots).toEqual([]);
  sim.fromSnapshot(snapshot, config);
  expect(sim.gearEffectState.cooldowns['assassin_chain']).toBe(200);
  sim.init({ ...config, character: first });
  sim.skills[0].level = 4;
  expect(sim.previewPickerChoice({ ...card, targetId: sim.skills[0].id })?.chainChance).toBeUndefined();
});

it.each([[4, 0.01, 0], [5, 0.14, 1], [5, 0.15, 0], [10, 0.29, 1], [10, 0.3, 0]])(
  '普攻 %i 級的自然回音在亂數 %f 時追加 %i 次，不挪用主動格', (level, roll, expected) => {
    const { setup, first } = legacyExpedition();
    const sim = new DefaultBattleSimulator();
    sim.init({ ...setup, stageId: 'prontera', overflowRules: true, rng: () => roll,
      character: { ...first, job: 'assassin' }, testInitialTalentEffects: { 'assassin.chain': 4 } });
    sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 10, y: sim.playerY, hp: 100000 });
    sim.stats = { ...sim.stats, critChance: 0, doubleChance: 1 };
    const basic = sim.skills[0];
    basic.level = level;
    basic.cooldownMs = 0;
    const host = sim.buildSkillHost(sim.getBuffSnapshot());
    tickSkillSlot(basic, 10, host);
    expect(basic.echoes).toHaveLength(1);
    expect(sim.gearEffectState.cooldowns['assassin_chain']).toBeUndefined();
    basic.cooldownMs = 2000;
    for (let i = 0; i < 20; i++) sim.step(50, { moveX: 0, moveY: 0 });
    const hits = sim.drainEvents().filter(e => e.type === 'damage' && e.skillId === 'sonic_blow');
    expect(hits.length > 0).toBe(Boolean(expected));
    for (const hit of hits) expect(hit).toMatchObject({ crit: level >= 10 });
    expect(sim.skillSlots).toEqual([]);
  });

it('藍色元素箭同時增加目標與每個目標的發數，只升一級，主動技能不分裂', () => {
  for (const id of ['firebolt', 'coldbolt', 'lightning', 'soul_strike']) {
    const slot = createRuntimeSkillSlot(id, false);
    const entry = expeditionUpgrade(slot, 2, () => 0, new Set());
    applySkillUpgrade(slot, entry);
    expect(slot.mods).toMatchObject({ count: 1, effect: 1 });
    expect(slot.level).toBe(2);
    expect(slot.splitOnHit).toBeFalsy();
  }
  const repel = createRuntimeSkillSlot('arrow_repel', false);
  expect(expeditionUpgrade(repel, 4, () => 0, new Set()).effect).toBeUndefined();
  expect(expeditionUpgrade(repel, 4, () => 0.8, new Set()).extraCd).toBe(0.1);
});
