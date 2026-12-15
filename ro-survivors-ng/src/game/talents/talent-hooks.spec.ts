import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { BASIC_ATTACK_SKILL_ID } from '../items/rarity.catalog';
import { TALENT_CATALOG } from './talents.catalog';

import {
  EMPTY_BUFF_SNAPSHOT, createEmptyMonsterStatuses, type ActiveBuffSnapshot, type MutableMonsterStatuses,
} from '../combat/damage-pipeline';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import {
  ALL_BUNDLE_TALENT_EXT_KEYS, FIN_AUTO_HOOKS, FIN_CHAIN_SKILLS, FIN_EMPOWER_HOOKS, FIN_EXECUTE_HOOKS,
  FIN_FIELD_HOOKS, FIN_LEECH_HOOKS, FIN_REFRESH_SKILLS, STEP_CAST_BUFF_HOOKS, TALENT_EFFECT_DETAILS,
} from './talent-effects.catalog';
import { computeBattleStats, type BattleDerivedPower } from '../characters/stats/compute-battle-stats';
import {
  HANDLED_TALENT_EXT_KEYS,
  HOOK_MAGNUM_INFERNO,
  createTalentHookRuntimeState,
  evaluateDamageMultHooks,
  runCastHooks,
  runHitHooks,
  runHurtHooks,
  runKillHooks,
  runStartHooks,
  runTickHooks,
  type HitHookTarget,
  type TalentHookActionHost,
} from './talent-hooks';

function makeDerived(ext: Record<string, number> = {}, firestorm = 0): BattleDerivedPower {
  const baseChar = createCharacter(
    { name: 'HookTester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'hook-tester', createdAt: 1, characters: [] },
  );
  const computed = computeBattleStats({
    character: baseChar,
    stash: normalizeAccountStash({}),
    runLevel: 1,
    passives: {},
    runItems: {},
  });
  return { ...computed.derived, ext, firestorm };
}

function makeActionHost(options: {
  ext?: Record<string, number>;
  buffs?: Partial<ActiveBuffSnapshot>;
  nowSec?: number;
  playerHp?: number;
  playerMaxHp?: number;
  playerMoving?: boolean;
  enemies?: HitHookTarget[];
  rng?: () => number;
}) {
  const baseChar = createCharacter(
    { name: 'HookTester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'hook-tester-2', createdAt: 1, characters: [] },
  );
  const computed = computeBattleStats({
    character: baseChar,
    stash: normalizeAccountStash({}),
    runLevel: 1,
    passives: {},
    runItems: {},
  });
  const derived: BattleDerivedPower = { ...computed.derived, ext: options.ext ?? {} };
  const buffs: ActiveBuffSnapshot = { ...EMPTY_BUFF_SNAPSHOT, ...(options.buffs ?? {}) };
  const hookState = createTalentHookRuntimeState();
  const enemies = options.enemies ?? [];

  const log = {
    flatDamage: [] as Array<{ targetId: number; amount: number; skillId: string; part: string }>,
    burns: [] as Array<{ targetId: number; total: number; secs: number; skillId: string }>,
    poisons: [] as Array<{ targetId: number; dps: number; secs: number; skillId: string }>,
    slows: [] as Array<{ targetId: number; factor: number; secs: number }>,
    stuns: [] as Array<{ targetId: number; secs: number }>,
    marks: [] as Array<{ targetId: number; value: number; secs: number; isDetecting?: boolean }>,
    signums: [] as Array<{ targetId: number; value: number; secs: number; burst: number }>,
    buffsAdded: [] as Array<{ id: string; value: number; durationMs: number; stacks?: number }>,
    heals: [] as number[],
    fields: [] as Array<{ skillId: string; rawDmg: number; durationMs: number }>,
    cdReduced: [] as Array<{ skillId: string; val: number; isMaxSec: boolean }>,
    freeCasts: [] as Array<{ skillId: string; mult: number }>,
    scheduled: [] as Array<() => void>,
  };

  const host: TalentHookActionHost = {
    nowSec: options.nowSec ?? 10,
    playerX: 1000,
    playerY: 1000,
    playerHp: options.playerHp ?? 100,
    playerMaxHp: options.playerMaxHp ?? 200,
    playerMoving: options.playerMoving ?? false,
    stats: computed.stats,
    derived,
    buffs,
    hookState,
    rng: options.rng ?? (() => 0.01),
    findEnemiesInRadius: () => enemies,
    dealFlatDamage: (p) => log.flatDamage.push({ targetId: p.targetId, amount: p.amount, skillId: p.skillId, part: p.part }),
    applyBurn: (targetId, total, secs, skillId) => log.burns.push({ targetId, total, secs, skillId }),
    applyPoison: (targetId, dps, secs, skillId) => log.poisons.push({ targetId, dps, secs, skillId }),
    applySlow: (targetId, factor, secs) => log.slows.push({ targetId, factor, secs }),
    applyStun: (targetId, secs) => log.stuns.push({ targetId, secs }),
    applyMark: (targetId, value, secs, isDetecting) => log.marks.push({ targetId, value, secs, isDetecting }),
    applySignum: (targetId, value, secs, burst) => log.signums.push({ targetId, value, secs, burst }),
    addBuff: (id, value, durationMs, stacks) => log.buffsAdded.push({ id, value, durationMs, stacks }),
    spendBuff: () => true,
    healPlayer: (amount) => log.heals.push(amount),
    spawnFieldZone: (_x, _y, _r, durationMs, _t, rawDmg, skillId) => log.fields.push({ skillId, rawDmg, durationMs }),
    reduceSkillCooldown: (skillId, val, isMaxSec) => log.cdReduced.push({ skillId, val, isMaxSec }),
    triggerFreeSkillCast: (skillId, mult) => log.freeCasts.push({ skillId, mult }),
    scheduleAction: (_delay, fn) => log.scheduled.push(fn),
    emitFx: () => {},
  };

  return { host, hookState, log, flushScheduled: () => log.scheduled.forEach((fn) => fn()) };
}

function makeTarget(id: number, overrides: Partial<HitHookTarget> = {}, statusPatch: Partial<MutableMonsterStatuses> = {}): HitHookTarget {
  const statuses = { ...createEmptyMonsterStatuses(), ...statusPatch };
  return {
    id,
    x: 1030,
    y: 1000,
    hp: 100,
    maxHp: 200,
    isBoss: false,
    dead: false,
    statuses,
    ...overrides,
  };
}

describe('talent-hooks 全部 52 個 ha.* 天賦鉤子驗證', () => {
  it('19 個 ha.damageMult 鉤子全數生效（聖系、狂怒、範圍、地獄怒爆、烈焰風暴、獵物、熔解、奔馳反擊、十字軍、碎冰、神射、合奏、禮儀、卸武、完美、靈魂）', () => {
    const hookState = createTalentHookRuntimeState();
    hookState.rideSec = 2;
    hookState.riposteUntilSec = 15;

    // #1 Signum + lexAeterna + purify + fervor
    const s1 = createEmptyMonsterStatuses();
    s1.signumMs = 5000;
    s1.signumValue = 0.25;
    s1.slowMs = 3000;
    const m1 = evaluateDamageMultHooks({
      skillId: 'holy_light',
      isBasic: false,
      element: 'holy',
      nowSec: 10,
      derived: makeDerived({ lexAeterna: 0.3, purify: 0.2 }),
      buffs: EMPTY_BUFF_SNAPSHOT,
      hookState,
      monsterId: 1,
      monsterHp: 100,
      monsterMaxHp: 200,
      monsterIsBoss: false,
      monsterIsElite: false,
      monsterStatuses: s1,
    });
    expect(m1).toBeCloseTo(1.25 * 1.3 * 1.5, 5);

    // #1 fervor basic consume + #8 wallRage/lastBreath + #22 jobDmg + #30 pecoGallop/riposte
    const mBasic = evaluateDamageMultHooks({
      skillId: 'atk_sword',
      isBasic: true,
      element: 'neutral',
      nowSec: 10,
      derived: makeDerived({ jobDmg: 1.1, pecoRide: 1, pecoGallop: 0.2, riposte: 0.25 }),
      buffs: { ...EMPTY_BUFF_SNAPSHOT, fervorCharges: 1, wallRage: 0.1, lastBreath: 0.35 },
      hookState,
      monsterId: 9,
      monsterHp: 100,
      monsterMaxHp: 200,
      monsterIsBoss: false,
      monsterIsElite: false,
      monsterStatuses: createEmptyMonsterStatuses(),
      consumeFervor: () => true,
    });
    expect(mBasic).toBeCloseTo(1.5 * 1.1 * 1.35 * 1.1 * 1.2 * 1.25, 5);
    expect(hookState.fervorProcMonsterId).toBe(9);

    // #9 areaSkillDmg + #10 magnumInferno
    const mMagnum = evaluateDamageMultHooks({
      skillId: 'magnum',
      isBasic: false,
      element: 'fire',
      nowSec: 10,
      derived: makeDerived({ areaSkillDmg: 0.3, magnumInferno: 1 }),
      buffs: EMPTY_BUFF_SNAPSHOT,
      hookState,
      monsterId: 2,
      monsterHp: 100,
      monsterMaxHp: 200,
      monsterIsBoss: false,
      monsterIsElite: false,
      monsterStatuses: createEmptyMonsterStatuses(),
    });
    expect(mMagnum).toBeCloseTo(1.3 * HOOK_MAGNUM_INFERNO.dmg, 5);

    // #13 firestorm, #15 preyMark, #23 adrenaline, #27 meltdown
    expect(
      evaluateDamageMultHooks({
        skillId: 'thunderstorm',
        isBasic: false,
        element: 'fire',
        nowSec: 10,
        derived: makeDerived({}, 1),
        buffs: EMPTY_BUFF_SNAPSHOT,
        hookState,
        monsterId: 3,
        monsterHp: 100,
        monsterMaxHp: 200,
        monsterIsBoss: false,
        monsterIsElite: false,
        monsterStatuses: createEmptyMonsterStatuses(),
      }),
    ).toBeCloseTo(1.1, 5);

    const sPrey = { ...createEmptyMonsterStatuses(), preyMs: 2000, meltForMammoMs: 2000, freezeMs: 2000, stunMs: 2000, weakMs: 2000 };
    expect(
      evaluateDamageMultHooks({
        skillId: 'double_strafe',
        isBasic: false,
        element: 'neutral',
        nowSec: 10,
        derived: makeDerived({ preyMark: 0.24 }),
        buffs: EMPTY_BUFF_SNAPSHOT,
        hookState,
        monsterId: 4,
        monsterHp: 100,
        monsterMaxHp: 200,
        monsterIsBoss: false,
        monsterIsElite: false,
        monsterStatuses: sPrey,
      }),
    ).toBeCloseTo(1.24, 5);

    expect(
      evaluateDamageMultHooks({
        skillId: 'fan_of_knives',
        isBasic: false,
        element: 'neutral',
        nowSec: 10,
        derived: makeDerived(),
        buffs: { ...EMPTY_BUFF_SNAPSHOT, adrenaline: 40 },
        hookState,
        monsterId: 5,
        monsterHp: 100,
        monsterMaxHp: 200,
        monsterIsBoss: false,
        monsterIsElite: false,
        monsterStatuses: createEmptyMonsterStatuses(),
      }),
    ).toBeCloseTo(1.35, 5);

    expect(
      evaluateDamageMultHooks({
        skillId: 'mammonite',
        isBasic: false,
        element: 'neutral',
        nowSec: 10,
        derived: makeDerived({ meltdown: 0.25 }),
        buffs: EMPTY_BUFF_SNAPSHOT,
        hookState,
        monsterId: 6,
        monsterHp: 100,
        monsterMaxHp: 200,
        monsterIsBoss: false,
        monsterIsElite: false,
        monsterStatuses: sPrey,
      }),
    ).toBeCloseTo(1.25, 5);

    // #36 crusade, #37 shatter, #39 beast_strafing/heavyShot/sleepVuln/executeLow, #43 encore, #45 liturgy, #48 divestVuln, #49 wpBoss, #52 kaFull
    const mCombo = evaluateDamageMultHooks({
      skillId: 'beast_strafing',
      isBasic: false,
      element: 'neutral',
      nowSec: 10,
      derived: makeDerived({
        crusade: 1,
        shatter: 0.3,
        heavyShot: 1,
        sleepVuln: 0.2,
        executeLow: 0.4,
        encore: 1,
        liturgy: 1,
        divestVuln: 0.25,
        wpBoss: 0.15,
        kaFull: 1,
      }),
      buffs: {
        ...EMPTY_BUFF_SNAPSHOT,
        quickenActive: true,
        drumActive: true,
        siegActive: true,
        impoActive: true,
        magniActive: true,
        wpActive: true,
        kaahi: true,
        kaupeCharges: 2,
      },
      hookState,
      monsterId: 7,
      monsterHp: 40, // < 30% of 200
      monsterMaxHp: 200,
      monsterIsBoss: true,
      monsterIsElite: false,
      monsterStatuses: sPrey,
    });
    expect(mCombo).toBeCloseTo(1.15 * 1.3 * 2.5 * 1.2 * 1.4 * 1.15 * 1.12 * 1.25 * 1.35 * 1.1, 4);
  });

  it('10 個 ha.hit 鉤子（fervor 波、bashGuard、magnumInferno 點燃、preyMark、blessProc、meltdown、fin.* 6 類、hindsight、autoBlitz/ghostTrail/coupDeGrace、enchant_poison、critSplash、stoneShatter）', () => {
    const t1 = makeTarget(1, { hp: 30, maxHp: 200 });
    const t2 = makeTarget(2, { hp: 200, maxHp: 200 });

    // #2 fervor + #14 preyMark + #19 blessProc + #28 meltdown + #32 fin.auto + #38 hindsight + #40 autoBlitz + critSplash
    const hBasic = makeActionHost({
      ext: {
        preyMark: 0.2,
        blessProc: 0.5,
        blessHaste: 15,
        meltdown: 0.2,
        [`fin.auto.${FIN_AUTO_HOOKS[0]!.skill}`]: 1,
        hindAlways: 1,
        hindChance: 0.5,
        hindDmg: 0.2,
        hindTwice: 1,
        autoBlitz: 1,
        critSplash: 0.4,
      },
      enemies: [t1, t2],
    });
    hBasic.hookState.fervorProcMonsterId = t1.id;
    runHitHooks(hBasic.host, t1, 100, { skillId: 'atk_sword', isBasic: true, crit: true });
    hBasic.flushScheduled();

    expect(t1.statuses.preyMs).toBeGreaterThan(0);
    expect(t1.statuses.meltForMammoMs).toBeGreaterThan(0);
    expect(hBasic.log.buffsAdded.some((b) => b.id === 'blessing')).toBe(true);
    expect(hBasic.log.freeCasts.length).toBe(1);
    expect(hBasic.log.flatDamage.some((d) => d.part === 'Onda sagrada')).toBe(true);
    expect(hBasic.log.flatDamage.filter((d) => d.skillId === 'hindsight').length).toBe(2);
    expect(hBasic.log.flatDamage.some((d) => d.skillId === 'blitz_beat')).toBe(true);
    expect(hBasic.log.flatDamage.some((d) => d.part === 'Emboscada')).toBe(true);

    // #4 bashGuard + #11 magnumInferno + #47 enchant_poison + stoneShatter
    const hMagnum = makeActionHost({
      ext: { magnumInferno: 1, epPoison: 0.5, bashDeity: 1, stoneShatter: 0.5 },
      buffs: { enchantPoison: true },
      enemies: [t1, t2],
    });
    runHitHooks(hMagnum.host, t1, 50, { skillId: 'magnum', isBasic: false, crit: false });
    runHitHooks(hMagnum.host, t1, 50, { skillId: 'bash', isBasic: false, crit: false });
    runHitHooks(hMagnum.host, t1, 50, { skillId: 'throw_stone', isBasic: false, crit: false });
    expect(hMagnum.log.burns.some((b) => b.skillId === 'magnum' && b.secs === 5)).toBe(true);
    expect(hMagnum.log.poisons.some((p) => p.skillId === 'enchant_poison')).toBe(true);
    expect(hMagnum.log.buffsAdded.some((b) => b.id === 'bashGuard')).toBe(true);
    expect(hMagnum.log.flatDamage.some((d) => d.part === 'Esquirlas')).toBe(true);

    // #32 fin.field / fin.chain / fin.execute / fin.refresh / fin.leech + #40 ghostTrail / coupDeGrace
    const hFin = makeActionHost({
      ext: {
        [`fin.field.${FIN_FIELD_HOOKS[0]!.skill}`]: 1,
        [`fin.chain.${FIN_CHAIN_SKILLS[0]!}`]: 1,
        [`fin.execute.${FIN_EXECUTE_HOOKS[0]!.skill}`]: 1,
        [`fin.refresh.${FIN_REFRESH_SKILLS[0]!}`]: 1,
        [`fin.leech.${FIN_LEECH_HOOKS[0]!.skill}`]: 1,
        ghostTrail: 1,
        coupDeGrace: 1,
      },
      enemies: [t1, t2],
    });
    runHitHooks(hFin.host, t1, 100, { skillId: FIN_FIELD_HOOKS[0]!.skill, isBasic: false, crit: false });
    runHitHooks(hFin.host, t1, 100, { skillId: FIN_CHAIN_SKILLS[0]!, isBasic: false, crit: false });
    runHitHooks(hFin.host, t1, 100, { skillId: FIN_EXECUTE_HOOKS[0]!.skill, isBasic: false, crit: false });
    runHitHooks(hFin.host, makeTarget(3, { hp: 0 }), 100, { skillId: FIN_REFRESH_SKILLS[0]!, isBasic: false, crit: false });
    runHitHooks(hFin.host, t1, 100, { skillId: FIN_LEECH_HOOKS[0]!.skill, isBasic: false, crit: false });
    runHitHooks(hFin.host, t1, 100, { skillId: 'phantasmic_arrow', isBasic: false, crit: false });
    hFin.flushScheduled();

    expect(hFin.log.fields.length).toBe(1);
    expect(hFin.log.flatDamage.some((d) => d.part === 'Rebote')).toBe(true);
    expect(hFin.log.flatDamage.some((d) => d.part === 'Remate')).toBe(true);
    expect(hFin.log.cdReduced.some((c) => c.skillId === FIN_REFRESH_SKILLS[0]!)).toBe(true);
    expect(hFin.log.heals.length).toBeGreaterThan(0);
    expect(hFin.log.flatDamage.filter((d) => d.part === 'Estela fantasma').length).toBe(4);
    expect(hFin.log.flatDamage.some((d) => d.part === 'Disparo de gracia')).toBe(true);
  });

  it('8 個 ha.hurt 鉤子（bashGuard、guardUp、lastBreath/wallRage、riposte、auto_guard/guardBurst/guardHeal/reflect、safetywall/wallHeal、cpThorns、kaupe/kaahi/kaizel）', () => {
    const attacker = makeTarget(10);

    // #5 bashGuard + #6 guardUp + #7 wallRage + #31 riposte + #35 reflect + #50 cpThorns + #51 kaahi
    const h1 = makeActionHost({
      ext: { guardUp: 0.3, wallRage: 0.05, riposte: 0.2, reflect: 0.25, cpThorns: 15, kaahiHeal: 0.03, kaahiThorn: 12 },
      buffs: { bashGuard: 0.1, cpActive: true, kaahi: true },
      playerHp: 200,
      playerMaxHp: 200,
      enemies: [attacker],
    });
    const r1 = runHurtHooks(h1.host, 100, attacker);
    expect(r1.damage).toBeLessThan(100);
    expect(h1.hookState.riposteUntilSec).toBeGreaterThan(h1.host.nowSec);
    expect(h1.log.buffsAdded.some((b) => b.id === 'wallRage')).toBe(true);
    expect(h1.log.flatDamage.some((d) => d.part === 'Reflect Shield')).toBe(true);
    expect(h1.log.flatDamage.some((d) => d.skillId === 'chemical_protection')).toBe(true);
    expect(h1.log.flatDamage.some((d) => d.skillId === 'kaahi')).toBe(true);
    expect(h1.log.heals.length).toBeGreaterThan(0);

    // #7 lastBreath 致死救命
    const hLB = makeActionHost({ ext: { lastBreath: 1 }, playerHp: 50, playerMaxHp: 200 });
    expect(runHurtHooks(hLB.host, 100).damage).toBe(0);
    expect(hLB.log.buffsAdded.some((b) => b.id === 'lastBreath')).toBe(true);

    // #35 auto_guard 格擋觸發 guardBurst + guardHeal
    const hAG = makeActionHost({
      ext: { guardBurst: 20, guardHeal: 0.1 },
      buffs: { autoguard: 0.8 },
      enemies: [attacker],
      rng: () => 0.1,
    });
    expect(runHurtHooks(hAG.host, 50, attacker).damage).toBe(0);
    expect(hAG.log.flatDamage.some((d) => d.part === 'Luz del escudo')).toBe(true);
    expect(hAG.log.heals.length).toBe(1);

    // #44 safetywall + wallHeal
    const hSW = makeActionHost({ ext: { wallHeal: 0.05 }, buffs: { safetywallCharges: 2 } });
    expect(runHurtHooks(hSW.host, 50).damage).toBe(0);
    expect(hSW.log.heals.length).toBe(1);

    // #51 kaupe + kaupeCounter / kaizel 致死復活
    const hKaupe = makeActionHost({ ext: { kaupeCounter: 18 }, buffs: { kaupeCharges: 1 }, enemies: [attacker] });
    expect(runHurtHooks(hKaupe.host, 50, attacker).damage).toBe(0);
    expect(hKaupe.log.flatDamage.some((d) => d.part === 'Contraataque')).toBe(true);

    const hKaizel = makeActionHost({ ext: { kaizelHeal: 0.25 }, buffs: { kaizel: true }, playerHp: 30, playerMaxHp: 200 });
    const kzRes = runHurtHooks(hKaizel.host, 80);
    expect(kzRes.damage).toBe(0);
    expect(kzRes.kaizelSaved).toBe(true);
    expect(hKaizel.log.heals[0]).toBeCloseTo(150, 4);
  });

  it('5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子全部正確執行', () => {
    const t1 = makeTarget(1, { hp: 0, maxHp: 200 }, { signumMs: 4000, signumValue: 0.25, signumBurst: 80, markedMs: 3000, detectMarkMs: 3000, detectMarkValue: 0.2, stunMs: 2000, freezeMs: 2000 });
    const t2 = makeTarget(2, { hp: 200, maxHp: 200 });

    const h = makeActionHost({
      ext: {
        fountain: 1,
        sentinel: 1,
        pecoRide: 1,
        pecoTrample: 30,
        pecoTrampleMark: 0.15,
        dontForget: 0.35,
        [`fin.empower.${FIN_EMPOWER_HOOKS[0]!.skill}`]: 1,
        [STEP_CAST_BUFF_HOOKS[0]!.k]: 0.12,
        comboLink: 0.4,
        preyChain: 1,
        killOrder: 1,
        sleepSpread: 1,
        iceBurst: 1,
      },
      playerMoving: true,
      enemies: [t1, t2],
    });

    // 4 個 ha.start
    runStartHooks(h.hookState, h.host.derived);
    expect(h.hookState.fountainRun).toBe(true);

    // 5 個 ha.tick
    runTickHooks(h.host, 1.0);
    expect(h.log.flatDamage.some((d) => d.part === 'Centinela')).toBe(true);
    expect(h.log.flatDamage.some((d) => d.part === 'Pisotón')).toBe(true);
    expect(h.log.marks.length).toBeGreaterThan(0);
    expect(h.log.slows.length).toBeGreaterThan(0);

    // 4 個 ha.cast
    runCastHooks(h.host, 'firebolt');
    runCastHooks(h.host, FIN_EMPOWER_HOOKS[0]!.skill);
    runCastHooks(h.host, STEP_CAST_BUFF_HOOKS[0]!.skill);
    runCastHooks(h.host, 'chain_combo');
    expect(h.log.buffsAdded.length).toBeGreaterThanOrEqual(2);
    expect(h.log.cdReduced.some((c) => c.skillId === 'combo_finish')).toBe(true);

    // 2 個 ha.kill + iceBurst
    runKillHooks(h.host, t1);
    h.flushScheduled();
    expect(h.log.flatDamage.some((d) => d.part === 'Oratio')).toBe(true);
    expect(h.log.marks.some((m) => m.isDetecting)).toBe(true);
    expect(h.log.cdReduced.some((c) => c.skillId === 'detecting')).toBe(true);
    expect(h.log.stuns.length).toBeGreaterThan(0);
    expect(h.log.flatDamage.some((d) => d.part === 'Estallido helado')).toBe(true);
  });
});

describe('game/talents 完整覆蓋防漏斷言（避免任何天賦效果遺漏）', () => {
  it('TALENT_CATALOG 中每一個影響戰鬥的 extKey 皆已註冊於 HANDLED_TALENT_EXT_KEYS 與 TALENT_EFFECT_DETAILS', () => {
    const missingFromHandled: string[] = [];
    const missingFromDetails: string[] = [];
    const seenExtKeys = new Set<string>();

    for (const node of Object.values(TALENT_CATALOG)) {
      if (node.extKeys && node.extKeys.length > 0) {
        const detail = TALENT_EFFECT_DETAILS[node.id];
        for (const extKey of node.extKeys) {
          seenExtKeys.add(extKey);
          if (!HANDLED_TALENT_EXT_KEYS.has(extKey)) {
            missingFromHandled.push(`${node.id}:${extKey}`);
          }
          const hasInDetail = Boolean(
            detail?.extByRank?.some((m) => extKey in m) ||
              detail?.gearStat?.extByRank?.some((m) => extKey in m),
          );
          if (!hasInDetail) {
            missingFromDetails.push(`${node.id}:${extKey}`);
          }
        }
      }
    }

    expect(seenExtKeys.size).toBe(ALL_BUNDLE_TALENT_EXT_KEYS.length);
    expect(missingFromHandled).toEqual([]);
    expect(missingFromDetails).toEqual([]);
  });

  it('TALENT_CATALOG 中每個 mod.skill / learn / start.skill 皆對應已註冊技能且 computeBattleStats 可實際載入天賦 ext', () => {
    const unknownSkills: string[] = [];
    for (const node of Object.values(TALENT_CATALOG)) {
      const checkSkill = (skillId: string): void => {
        if (
          skillId === BASIC_ATTACK_SKILL_ID ||
          skillId.startsWith('elem:') ||
          Object.hasOwn(ACTIVE_SKILL_SPECS, skillId) ||
          Object.hasOwn(PASSIVE_SKILL_SPECS, skillId)
        ) {
          return;
        }
        unknownSkills.push(`${node.id}:${skillId}`);
      };
      if (node.learn) checkSkill(node.learn);
      if (node.start) checkSkill(node.start.skill);
      if (node.mod) checkSkill(node.mod.skill);
    }
    expect(unknownSkills).toEqual([]);

    // 實測將地獄怒爆天賦點入角色後，computeBattleStats 確實載入 derived.ext.magnumInferno 與 mod.area
    const baseChar = createCharacter(
      { name: 'TalentHero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'talent-hero', createdAt: 1, characters: [] },
    );
    const computed = computeBattleStats({
      character: {
        ...baseChar,
        talents: { 'swordsman.0.magnum_inferno': 1, 'swordsman.2.guard_up': 3 },
      },
      stash: normalizeAccountStash({}),
      runLevel: 1,
      passives: {},
      runItems: {},
    });
    expect(computed.derived.ext['magnumInferno']).toBe(1);
    expect(computed.derived.ext['guardUp']).toBeGreaterThan(0);
    expect(computed.stats.skillMods['magnum']?.area).toBeCloseTo(0.5, 5);
  });
});

it('新局同組天賦加算，舊錄影保留乘算', () => {
  const input = {
    skillId: 'atk_sword', isBasic: true, element: 'neutral', nowSec: 0,
    derived: makeDerived({}), buffs: { ...EMPTY_BUFF_SNAPSHOT, wallRage: 0.1, lastBreath: 0.35 },
    hookState: createTalentHookRuntimeState(), monsterId: 1, monsterHp: 10, monsterMaxHp: 10,
    monsterIsBoss: false, monsterIsElite: false, monsterStatuses: createEmptyMonsterStatuses(),
  };
  expect(evaluateDamageMultHooks({ ...input, grouped: true })).toBeCloseTo(1.45);
  expect(evaluateDamageMultHooks(input)).toBeCloseTo(1.485);
});
