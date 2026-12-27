import type { BattleEvent } from '../events/battle-event';
import { describe, expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats, remainingStatPoints } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createStarterGear } from '../equipment/loadouts/job-equipment';
import { normalizeAccountStash } from '../inventory/account-stash';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { applySkillUpgrade } from '../skills/skill-executor';
import { createAssassinTrialProfile } from '../talents/assassin-trial-profile';
import type { AssassinTrialId } from '../talents/assassin-trials';
import { registerRedShadowHit, tickRedShadow } from './battle-red-shadow';
import { strikeVenomFangs } from './battle-venom-fangs';
import type { BattleInitConfig } from './battle-init';
import { DefaultBattleSimulator } from './battle-simulator';

const stationary = { moveX: 0, moveY: 0 };
const STEP = 1000 / 60;

/** 建立有合法拳刃的隔離場次。使用正式技能版本及可保存的關卡。 */
function setup(trial?: AssassinTrialId, changes: Partial<BattleInitConfig> = {}, luk = 30) {
  const stats = { str: 8, agi: 6, vit: 38, int: 1, dex: 12, luk };
  const thief = createCharacter({ job: 'thief', name: '試玩刺客', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'test-assassin', createdAt: 0, characters: [] });
  const weapon = createStarterGear('test-katar', 1252, thief.id);
  const config: BattleInitConfig = {
    stageId: 'byalan', seed: 4373, difficulty: DEFAULT_DIFFICULTY,
    character: { ...thief, stats, level: 90, promotion: 'assassin', jobLevel: 30, equipped: { weapon: weapon.uid } },
    stash: normalizeAccountStash({ inventory: [weapon] }),
    assassinTrial: trial, skillPoolRules: true, talentGrowthRules: true, phasedSkills: true,
    skillAtomsRules: 4, training: true, ...changes,
  };
  const simulator = new DefaultBattleSimulator();
  simulator.init(config);
  simulator.training?.replace(0, 1);
  return { config, simulator };
}

/** 開啟正式升級選單。回傳第一張選項供資格驗證。 */
function firstCard(simulator: DefaultBattleSimulator) {
  simulator.level = 2;
  simulator.pendingLevelUps = 1;
  simulator.openLevelPicker('level');
  return simulator.pendingPicker?.choices[0];
}

/** 在目前畫面範圍內建立固定的可受擊目標。 */
function target(simulator: DefaultBattleSimulator, x: number, y: number, hp = 50_000, defId = 'poring') {
  const id = simulator.spawnTestMonster({ defId, x: simulator.playerX + x, y: simulator.playerY + y, hp })!;
  return simulator.monstersById.get(id)!;
}

/** 以實際固定步執行攻擊，收集命中與音效事件。 */
function advance(simulator: DefaultBattleSimulator, steps: number) {
  const events = [...simulator.drainEvents()];
  for (let i = 0; i < steps; i++) {
    simulator.step(STEP, stationary);
    events.push(...simulator.drainEvents());
  }
  return events;
}

/** 只回傳八方音速的實際傷害回饋。 */
function isCrossSonicHit(event: BattleEvent): event is Extract<BattleEvent, { isPlayerTarget: boolean }> {
  return event.type === 'damage' && event.part === 'crossSonic';
}

/** 走正式序列化與還原入口，確認未交付的動作仍可結算。 */
function resume(simulator: DefaultBattleSimulator, config: BattleInitConfig) {
  const snapshot = decodeRunSnapshot(encodeRunSnapshot(simulator.toSnapshot(1)))!;
  const loaded = new DefaultBattleSimulator();
  loaded.fromSnapshot(snapshot, config);
  loaded.training?.replace(0, 1);
  return loaded;
}

describe('刺客試玩天賦', () => {
  it('共用試玩角色與關卡採合法配點、強化裝備和高壓設定', () => {
    const { character, stash, difficulty } = createAssassinTrialProfile();
    expect(character.level).toBe(90);
    expect(character.stats.luk).toBeGreaterThan(30);
    expect(remainingStatPoints(character.level, character.stats)).toBeGreaterThanOrEqual(0);
    expect(normalizeAccountStash(stash).inventory.map(gear => gear.refine)).toEqual([10, 10, 10, 10]);
    expect(difficulty).toMatchObject({ count: 2.6, damage: 1.2, hp: 2.5, speed: 1.25, events: 1.4 });
  });

  it('只出現指定卡。缺少搭檔、未持拳刃或配點不足時不入池', () => {
    for (const id of ['cross_sonic', 'venom_fangs', 'red_shadow'] as const) {
      const { simulator } = setup(id);
      expect(firstCard(simulator)?.targetId).toBe(id);
      expect(simulator.pendingPicker?.choices).toHaveLength(3);
    }
    for (const [simulator, id] of [
      [setup(undefined, { testInitialSkills: ['sonic_blow'] }).simulator, 'cross_sonic'],
      [setup('venom_fangs', { testInitialSkills: ['venom_knife'] }).simulator, 'venom_fangs'],
      [setup('red_shadow', {}, 29).simulator, 'red_shadow'],
      [setup('red_shadow', { stash: normalizeAccountStash() }).simulator, 'red_shadow'],
    ] as const) {
      expect(firstCard(simulator)?.targetId).not.toBe(id);
    }
  });

  it('空場保留八方音速示範。已選卡、待命示範及連斬可續玩', () => {
    const { config, simulator } = setup('cross_sonic');
    firstCard(simulator);
    const restoredHand = resume(simulator, config);
    expect(restoredHand.pendingPicker?.choices[0]?.targetId).toBe('cross_sonic');
    restoredHand.choosePickerOption(0);
    expect(advance(restoredHand, 20).some(event => event.type === 'fx' && event.fx === 'fx_cross_sonic')).toBe(false);
    const restored = resume(restoredHand, config);
    const slot = restored.skills.find(skill => skill.id === 'sonic_blow')!;
    slot.phases = { id: slot.id, actionMs: 0, castMs: 0, cooldownMs: 8000 };
    slot.cooldownMs = 8000;
    const a = target(restored, 54, 0);
    const b = target(restored, 70, 27);
    const initial = advance(restored, 7);
    expect(restored.assassinTrial?.demo).toBe(false);
    expect(restored.assassinTrial?.sonic?.step).toBeGreaterThan(0);
    expect(restored.assassinTrial?.sonic?.step).toBeLessThan(8);
    const resumed = resume(restored, config);
    const events = [...initial, ...advance(resumed, 32)];
    const hits = events.filter(isCrossSonicHit);
    expect(hits).toHaveLength(8);
    expect(new Set(hits.map(event => event.x)).size).toBeGreaterThan(1);
    expect(hits.every(event => !event.hitCount)).toBe(true);
    expect(resumed.monstersById.get(a.id)!.hp).toBeLessThan(a.maxHp);
    expect(resumed.monstersById.get(b.id)!.hp).toBeLessThan(b.maxHp);
    expect(resumed.skills.find(skill => skill.id === 'sonic_blow')?.phases?.cooldownMs).toBeGreaterThan(7300);
  });

  it('兩組分身只對活敵造成傷害，一隻倒下後由另一隻承受剩餘接觸', () => {
    const { simulator } = setup('cross_sonic');
    firstCard(simulator);
    simulator.choosePickerOption(0);
    const a = target(simulator, 53, 0, 1);
    const b = target(simulator, 64, 20);
    const events = advance(simulator, 38);
    expect(a.dead).toBe(true);
    const hits = events.filter(isCrossSonicHit);
    expect(hits).toHaveLength(8);
    expect(hits.filter(event => event.x === a.x && event.y === a.y)).toHaveLength(1);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(new Set(hits.map(hit => hit.numberSeries)).size).toBe(1);
    expect(hits.every(hit => hit.sumHits)).toBe(true);
    expect(events.filter(event => event.type === 'fx' && event.fx === 'fx_cross_sonic')).toHaveLength(8);
  });

  it('毒牙提前扣一次毒。還原後不重扣，也不重複消耗同批預算', () => {
    const { simulator, config } = setup('venom_fangs');
    firstCard(simulator);
    simulator.choosePickerOption(0);
    simulator.assassinTrial!.demo = false;
    const first = target(simulator, 60, 0);
    const second = target(simulator, 117, 0);
    const slot = simulator.skills.find(skill => skill.id === 'grimtooth')!;
    slot.phases = { id: slot.id, actionMs: 0, castMs: 0, cooldownMs: 8000 };
    slot.cooldownMs = 8000;
    first.statuses.poisonLayers = [{ source: 'venom_knife', remainingMs: 1000, tickMs: 0, dps: 40 }];
    first.statuses.poisonMs = 1000;
    strikeVenomFangs(simulator, first, 100, simulator.playerX, simulator.playerY, 401);
    expect(first.statuses.poisonLayers[0]?.prepaidTick).toBe(true);
    const after = simulator.drainEvents();
    expect(after.filter(event => event.type === 'damage' && event.part === 'venomFangsPoison')).toHaveLength(1);
    expect(after).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'fx_venom_fangs_burst', x: first.x, y: first.y }));
    expect(after.filter(event => event.type === 'damage' && event.part === 'venomFangs')).toHaveLength(2);
    const loaded = resume(simulator, config);
    expect(loaded.monstersById.get(first.id)?.statuses.poisonLayers?.[0]?.prepaidTick).toBe(true);
    strikeVenomFangs(loaded, loaded.monstersById.get(second.id)!, 100, loaded.playerX, loaded.playerY, 401);
    expect(loaded.drainEvents().some(event => event.type === 'fx' && event.fx === 'fx_venom_fangs')).toBe(false);
    expect(loaded.skills.find(skill => skill.id === 'grimtooth')?.phases?.cooldownMs).toBe(8000);
  });

  it('自然毒刃穿透多敵只發動一次，牙陣不推進搭檔的冷卻', () => {
    const { simulator } = setup('venom_fangs');
    firstCard(simulator);
    simulator.choosePickerOption(0);
    simulator.assassinTrial!.demo = false;
    const knife = simulator.skills.find(skill => skill.id === 'venom_knife')!;
    knife.phases = { id: knife.id, actionMs: 0, castMs: 0, cooldownMs: 0 };
    knife.cooldownMs = 0;
    const partner = simulator.skills.find(skill => skill.id === 'grimtooth')!;
    partner.phases = { id: partner.id, actionMs: 0, castMs: 0, cooldownMs: 9000 };
    partner.cooldownMs = 9000;
    applySkillUpgrade(knife, { aspect: 'pierce', rarity: 0, amount: 2 });
    const first = target(simulator, 54, 0);
    const next = target(simulator, 112, 0);
    const events = advance(simulator, 42);
    expect(events.filter(event => event.type === 'fx' && event.fx === 'fx_venom_fangs')).toHaveLength(1);
    expect(events.filter(event => event.type === 'damage' && event.skillId === 'venom_knife' && !event.status)).toHaveLength(2);
    expect(first.hp).toBeLessThan(first.maxHp);
    expect(next.hp).toBeLessThan(next.maxHp);
    expect(partner.phases.cooldownMs).toBeCloseTo(8300);
  });

  it('免毒敵仍受牙陣物理傷害', () => {
    const { simulator } = setup('venom_fangs');
    firstCard(simulator);
    simulator.choosePickerOption(0);
    const immune = target(simulator, 40, 0, 50_000, 'poison_spore');
    strikeVenomFangs(simulator, immune, 100, simulator.playerX, simulator.playerY, 401);
    expect(simulator.drainEvents()).toContainEqual(expect.objectContaining({
      type: 'damage', part: 'venomFangs', targetDefId: 'poison_spore', element: 'neutral',
    }));
  });

  it('紅影六秒保底會在間斷後重計。追擊鎖定最少生命的另一敵', () => {
    const { simulator } = setup('red_shadow');
    firstCard(simulator);
    simulator.choosePickerOption(0);
    const source = target(simulator, 55, 0, 6000);
    const weak = target(simulator, 80, 10, 3000);
    const stronger = target(simulator, 80, -10, 4000);
    for (const ms of [0, 1000, 2000, 5000, 6000, 7000, 8000, 9000, 10000]) {
      simulator.elapsedMs = ms;
      registerRedShadowHit(simulator, source, 100, false);
      expect(simulator.assassinTrial?.red).toBeUndefined();
    }
    simulator.elapsedMs = 11000;
    registerRedShadowHit(simulator, source, 100, false);
    expect(simulator.assassinTrial?.red?.reason).toBe('fallback');
    simulator.elapsedMs = 11200;
    tickRedShadow(simulator);
    expect(weak.hp).toBe(2715);
    expect(stronger.hp).toBe(4000);
    registerRedShadowHit(simulator, source, 100, true);
    expect(simulator.assassinTrial?.red).toBeUndefined();
    expect(simulator.assassinTrial?.redSince).toBe(11200);
    simulator.elapsedMs = 16100;
    registerRedShadowHit(simulator, source, 100, false);
    registerRedShadowHit(simulator, stronger, 100, true);
    expect(simulator.assassinTrial?.red).toMatchObject({ source: stronger.id, reason: 'crit' });
  });
});
