import { PSI_MANTLE_DURATION_MS } from './casts/mage/psi-mantle';
import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { JobId } from '../jobs/job.constants';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { SECOND_JOB_SKILLS } from './second-job-skills.catalog';
import { PSI_MANTLE_SHIELD } from './casts/mage';
import { SkillUpgradeAspect } from './skill.constants';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from '../runtime/battle-init';
import { createMulberry32 } from '@engine';
import { createRuntimeSkillSlot, rollSkillUpgrade } from './skill-executor';

const STEP_MS = 1000 / 60;
const SIGHTRASHER = SECOND_JOB_SKILLS.sightrasher.skill.id;
const ENDOW_QUAKE = SECOND_JOB_SKILLS.endowQuake.skill.id;
const PSI_MANTLE = 'psi_mantle';

/** 建立已轉職且有指定配點的角色，以可重現的亂數隔離兩項技能。 */
function setup(job: typeof JobId.Wizard | typeof JobId.Sage, skills: string[], talents: Record<string, number> = {}) {
  const character = createCharacter({
    name: 'Test Mage', job: JobId.Mage, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'second-job', createdAt: 1, characters: [] });
  const config: BattleInitConfig = {
    character: { ...character, job, talents, stats: { ...character.stats, int: 80, dex: 30 } },
    stash: normalizeAccountStash({}), stageId: 'prontera', expandedContent: true,
    difficulty: DEFAULT_DIFFICULTY, testInitialSkills: skills, testInitialTalentEffects: talents, rng: () => 0.5,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
  };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  return { sim, config };
}

/** 讓固定靶留在測試落點，足以觀察完整的多段技能。 */
function target(sim: DefaultBattleSimulator, x: number, y = 1200) {
  sim.spawnTestMonster({
    defId: 'poring', x, y, hp: 100_000,
    statuses: { stunMs: 20_000 },
  });
}

/** 依照前端頻率推進固定步數，保留事件所在影格。 */
function timeline(sim: DefaultBattleSimulator, frames: number): { step: number; event: BattleEvent }[] {
  const output: { step: number; event: BattleEvent }[] = [];
  for (let step = 1; step <= frames; step++) {
    sim.step(STEP_MS, { moveX: 0, moveY: 0 });
    for (const event of sim.drainEvents()) output.push({ step, event });
  }
  return output;
}


describe('S2 二轉技能', () => {
  it('火之獵殺以角色為落點，保存詠唱，並在同一步火焰命中與擊退', () => {
    const { sim, config } = setup(JobId.Wizard, [SIGHTRASHER], { 'wizard.0.blazingFront': 1 });
    target(sim, 1290);
    target(sim, 1340, 1240);
    target(sim, 1660);
    timeline(sim, 27);
    const before = sim.getState().player.skills?.find((slot) => slot.id === SIGHTRASHER);
    expect(before?.castingMs).toBeGreaterThan(0);
    expect(before?.castVisual?.area).toMatchObject({ x: 1200, y: 1200 });
    expect(before?.castVisual?.area?.radius).toBeGreaterThan(SECOND_JOB_SKILLS.sightrasher.spec.radius);
    const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
    expect(snapshot.secondJobSkillRules).toBe(1);
    const resumed = new DefaultBattleSimulator();
    resumed.fromSnapshot(snapshot, config);
    expect(resumed.getState().player.skills?.find((slot) => slot.id === SIGHTRASHER)?.castVisual?.area)
      .toEqual(before?.castVisual?.area);
    const events = timeline(sim, 35);
    const effect = events.find(({ event }) => event.type === 'fx' && event.fx === 'fx_sightrasher');
    const sound = events.find(({ event }) => event.type === 'sfx' && event.sound === 'ef_firehit' && event.limit === 3);
    const hits = events.filter(({ event }) => event.type === 'damage' && event.skillId === SIGHTRASHER);
    expect(effect).toBeDefined();
    expect(sound?.step).toBe(effect?.step);
    expect(hits).toHaveLength(2);
    expect(hits.every(({ step, event }) => step === effect?.step && event.type === 'damage' && event.element === 'fire')).toBe(true);
    expect(sim['monsters'][0]?.kx).toBeGreaterThan(0);
  });

  it.each([JobId.Wizard, JobId.Sage] as const)('能量外套讓%s（法師一轉技能，二轉繼承）以 INT 與最大 HP 展開護盾，且冷卻中不會再疊加', (job) => {
    const { sim } = setup(job, [PSI_MANTLE]);
    target(sim, 1300);
    const psiMantle = PSI_MANTLE_SHIELD;
    const player = sim.getState().player;
    expect(player.shield ?? 0).toBe(0);
    timeline(sim, 120);
    const expected = Math.round(80 * psiMantle.intFactor + player.maxHp * psiMantle.maxHpFactor);
    const after = sim.getState().player;
    expect(after.shield).toBe(Math.max(psiMantle.minShield, expected));
    expect(after.shield).toBeGreaterThan(80 * psiMantle.intFactor);
    const buff = after.buffs.find(({ id }) => id === 'psiMantle');
    expect(buff).toBeDefined();
    expect(buff!.remainingMs).toBeGreaterThan(0);
    expect(buff!.remainingMs).toBeLessThanOrEqual(PSI_MANTLE_DURATION_MS);
    // 增益數值同步剩餘護盾；冷卻結束自動重施後仍以新護盾重新計時。
    timeline(sim, 1000);
    const later = sim.getState().player;
    expect(later.buffs.find(({ id }) => id === 'psiMantle')?.value).toBe(Math.round(later.shield ?? 0));
  });

  it('地屬性附加延長後可續玩，武器命中轉成地屬性並只濺射一次', () => {
    const { sim, config } = setup(JobId.Sage, [ENDOW_QUAKE], { 'sage.1.earthConduction': 1 });
    target(sim, 1300);
    target(sim, 1320, 1220);
    timeline(sim, 27);
    const buff = sim.getState().player.buffs.find(({ id }) => id === ENDOW_QUAKE)!;
    expect(buff.durationMs).toBeCloseTo(SECOND_JOB_SKILLS.endowQuake.spec.duration * 1250);
    const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
    const resumed = new DefaultBattleSimulator();
    resumed.fromSnapshot(snapshot, config);
    expect(resumed.getState().player.buffs.find(({ id }) => id === ENDOW_QUAKE)?.remainingMs).toBeCloseTo(buff.remainingMs);
    const monster = sim['monsters'][0]!;
    sim.drainEvents();
    sim['damageMonsterWithPipeline']({
      monster, skillId: 'atk_rod', rawDamage: 90, isBasic: true,
      element: 'neutral', fromX: 1200, fromY: 1200,
    });
    const events = sim.drainEvents();
    expect(events).toContainEqual(expect.objectContaining({ type: 'damage', skillId: 'atk_rod', element: 'earth' }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_stonecurse' }));
    expect(events.filter((event) => event.type === 'damage' && event.skillId === ENDOW_QUAKE)).toHaveLength(1);
    sim['damageMonsterWithPipeline']({
      monster, skillId: 'firebolt', rawDamage: 90, isBasic: false,
      element: 'fire', fromX: 1200, fromY: 1200,
    });
    expect(sim.drainEvents().filter((event) => event.type === 'damage' && event.skillId === ENDOW_QUAKE)).toHaveLength(0);
  });

  it('新技能進入指定職業的升級卡，舊續玩、劇情與塔維持原技能池', () => {
    const { sim, config } = setup(JobId.Wizard, [], { 'wizard.0.sightrasher': 1 });
    expect(sim['loadout'].learnedSkills).toContain(SIGHTRASHER);
    const newCards = Array.from({ length: 20 }, (_, i) => sim['rollCurrentLevelChoices'](createMulberry32(26001 + i))).flat();
    expect(newCards).toContainEqual(expect.objectContaining({ id: 'new:sightrasher', titleKey: 'skill.sightrasher.name' }));
    sim.init({ ...config, testInitialSkills: [SIGHTRASHER] });
    const snapshot = sim.toSnapshot(1);
    expect(sim.fromSnapshot({ ...snapshot, secondJobSkillRules: undefined }, config).player.skills?.some(({ id }) => id === SIGHTRASHER))
      .toBe(false);
    expect(sim['loadout'].learnedSkills).not.toContain(SIGHTRASHER);
    for (const overrides of [{ stageId: 'endless' }, { isStory: true }, { expandedContent: false }]) {
      sim.init({ ...config, ...overrides, testInitialSkills: [SIGHTRASHER] });
      expect(sim.getState().player.skills?.some(({ id }) => id === SIGHTRASHER)).toBe(false);
      expect(sim['loadout'].learnedSkills).not.toContain(SIGHTRASHER);
    }
    expect([0, 0.4, 0.8].map((n) => rollSkillUpgrade(createRuntimeSkillSlot(SIGHTRASHER, false), 1, () => n)?.aspect))
      .toEqual([SkillUpgradeAspect.Dmg, SkillUpgradeAspect.Area, SkillUpgradeAspect.Cd]);
    expect([0, 0.8].map((n) => rollSkillUpgrade(createRuntimeSkillSlot(ENDOW_QUAKE, false), 1, () => n)?.aspect))
      .toEqual([SkillUpgradeAspect.Duration, SkillUpgradeAspect.Cd]);
  });
});
