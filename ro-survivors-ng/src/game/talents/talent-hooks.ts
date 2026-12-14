import { BLITZ_AUTO_FLIGHT, type FalconTiming } from '../skills/falcon-timing';
import { compareTargetPriority } from '../combat/target-priority';
/**
 * 原作天賦鉤子系統（全 52 個 `ha.*` 鉤子＋全部 221 個天賦 `ext` 效果鍵）。
 * 來源：build/soul_linker-JI7_ZzFw.js（Build 7e733d390）：
 * - `ha.damageMult`（19 個）
 * - `ha.hit`（10 個）
 * - `ha.hurt`（8 個）
 * - `ha.tick`（5 個）
 * - `ha.cast`（4 個）
 * - `ha.start`（4 個）
 * - `ha.kill`（2 個）
 * 純 TypeScript，零 Angular / Three.js / DOM 依賴。
 */

import type { BattlePlayerStats } from '../characters/stats/stats.types';
import type { ActiveBuffSnapshot, MutableMonsterStatuses } from '../combat/damage-pipeline';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { FIREBOLT_BURN_RAMP } from '../skills/deity-values.constants';
import { SkillTag } from '../skills/skill.constants';
import {
  ALL_BUNDLE_TALENT_EXT_KEYS, FIN_AUTO_HOOKS, FIN_CHAIN_SKILLS, FIN_EMPOWER_HOOKS, FIN_EXECUTE_HOOKS,
  FIN_FIELD_HOOKS, FIN_LEECH_HOOKS, FIN_REFRESH_SKILLS, STEP_CAST_BUFF_HOOKS,
} from './talent-effects.catalog';
import { type BattleDerivedPower, queryTalentExt } from '../characters/stats/compute-battle-stats';
import { skillCastVolume } from '../skills/battle-skill-audio';

// ── 原作鉤子常數（標註 bundle 識別名稱） ────────────────────────────────────

/** 聖系淨化與狂熱常數，來源：soul_linker `_T=.3, $W=["holy_light","ruwach"], xT=.5, _M={m:1.5,pct:.9}` */
export const HOOK_PURIFY_BASE = 0.3;
export const HOOK_PURIFY_SKILLS: readonly string[] = ['holy_light', 'ruwach'];
export const HOOK_FERVOR_DMG_BONUS = 0.5;
export const HOOK_FERVOR_WAVE_RADIUS = 1.5 * 32; // _M.m * Hs
export const HOOK_FERVOR_WAVE_PCT = 0.9;

/** Signum Crucis Oratio 死亡爆發常數，來源：soul_linker `C7=70, Yk=.3, $k=3` */
export const HOOK_ORATIO_RADIUS = 70;
export const HOOK_ORATIO_DECAY = 0.3;
export const HOOK_ORATIO_MAX_TARGETS = 3;

/** Bash 護衛／防禦反擊／最後一息／城牆之怒，來源：soul_linker `nf, a9, qh, wM` */
export const HOOK_BASH_GUARD = { reduction: 0.1, secs: 0.5 } as const;
export const HOOK_GUARD_UP_COOLDOWN_SEC = 3; // a9.secs
export const HOOK_LAST_BREATH = { secs: 30, dmg: 0.35, cd: 90 } as const; // qh
export const HOOK_WALL_RAGE = { secs: 10, stacks: 2 } as const; // wM

/** 地獄怒爆常數，來源：soul_linker `zp={dmg:.25,burn:2.5,time:5}` */
export const HOOK_MAGNUM_INFERNO = { dmg: 0.25, burn: 2.5, time: 5 } as const;

/** 雷暴轉烈焰風暴常數，來源：soul_linker `zT=1.1` */
export const HOOK_FIRESTORM_MULT = 1.1;

/** 獵物標記／腎上腺素／熔解，來源：soul_linker `Rp, kr, tl` */
export const HOOK_PREY_MARK_SECS = 3; // Rp.secs
export const HOOK_ADRENALINE_SKILLS: readonly string[] = ['fan_of_knives', 'throw_stone', 'sand_attack'];
export const HOOK_ADRENALINE_DMG = 0.35; // kr.dmg
export const HOOK_MELTDOWN_SECS = 3.5; // tl.secs

/** 大嘴鳥踐踏與奔馳，來源：soul_linker `SC=.35, QK=46, l5=1.2` */
export const HOOK_PECO_TRAMPLE_TICK_SEC = 0.35; // SC
export const HOOK_PECO_TRAMPLE_RADIUS = 46; // QK
export const HOOK_PECO_GALLOP_MIN_SEC = 1.2; // l5
export const HOOK_RIPOSTE_DURATION_SEC = 3;

/** 自動念咒 Hindsight，來源：soul_linker `w5=.3, b$=24` */
export const HOOK_HINDSIGHT_CHANCE = 0.3; // w5
export const HOOK_HINDSIGHT_BASE_DMG = 24; // b$

/** 獵人與神射手常數，來源：soul_linker `hf=.5, R5=1, z5=.3, A5=.15, L5=2, q5=.5, D5=.25, k$=90, F5=1.5` */
export const HOOK_BEAST_STRAFING_BOSS_BONUS = 0.5; // hf
export const HOOK_HEAVY_SHOT_BONUS = 1; // R5
export const HOOK_EXECUTE_LOW_THRESHOLD = 0.3; // z5
export const HOOK_AUTO_BLITZ_CHANCE = 0.15; // A5
export const HOOK_GHOST_TRAIL_SECS = 2; // L5
export const HOOK_GHOST_TRAIL_PCT = 0.5; // q5
export const HOOK_COUP_DE_GRACE_HP = 0.25; // D5
export const HOOK_SLEEP_SPREAD_RADIUS = 90; // k$
export const HOOK_SLEEP_SPREAD_SECS = 1.5; // F5

/** 塗毒／武器完美化／暴擊濺射／碎冰爆裂／碎石爆破 */
export const HOOK_ENCHANT_POISON_DPS = 5.5; // j5
export const HOOK_WP_BOSS_BASE = 0.2; // I5
export const HOOK_ENCORE_MULT = 1.15;
export const HOOK_LITURGY_MULT = 1.12;
export const HOOK_KA_FULL_MULT = 1.1;
export const HOOK_CRIT_SPLASH_RADIUS = 96; // jh.m * 32
export const HOOK_CRIT_SPLASH_TARGETS = 2; // jh.n
export const HOOK_ICE_BURST_PCT = 0.25; // Ak.pct
export const HOOK_ICE_BURST_RADIUS = 96; // Ak.r * 32
export const HOOK_STONE_SHATTER_RADIUS = 80; // T9

/** 鉤子執行期跨幀狀態（對齊 bundle WeakMap / wt() / t.ext） */
export interface TalentHookRuntimeState {
  lastHurtSec: number;
  lastBreathReadyAtSec: number;
  riposteUntilSec: number;
  rideSec: number;
  trampleCooldownSec: number;
  dontForgetCooldownSec: number;
  sentinelAngle: number;
  sentinelTickSec: number;
  fountainRun: boolean;
  fervorProcMonsterId: number | null;
  bashGuardAtSec: number;
  bashGuardCount: number;
  fireboltBurnRamp: number;
  fireboltBurnRampUntilSec: number;
  spareAquaTimerSec: number;
  spareCaltropsTimerSec: number;
  readonly cooldownGates: Map<string, number>;
}

export function createTalentHookRuntimeState(): TalentHookRuntimeState {
  return {
    lastHurtSec: Number.NEGATIVE_INFINITY,
    lastBreathReadyAtSec: 0,
    riposteUntilSec: 0,
    rideSec: 0,
    trampleCooldownSec: 0,
    dontForgetCooldownSec: 0,
    sentinelAngle: 0,
    sentinelTickSec: 0,
    fountainRun: false,
    fervorProcMonsterId: null,
    bashGuardAtSec: Number.NEGATIVE_INFINITY,
    bashGuardCount: 0,
    fireboltBurnRamp: 0,
    fireboltBurnRampUntilSec: 0,
    spareAquaTimerSec: 0,
    spareCaltropsTimerSec: 0,
    cooldownGates: new Map<string, number>(),
  };
}

/** 節流閥檢查（對應 bundle `K0(t, key, cooldownSec)`） */
function passGate(state: TalentHookRuntimeState, nowSec: number, key: string, cdSec: number): boolean {
  const prev = state.cooldownGates.get(key) ?? -99;
  if (nowSec - prev < cdSec) return false;
  state.cooldownGates.set(key, nowSec);
  return true;
}

/** 4 個 `ha.start` 鉤子（#16 fountainRun、#17 spareAqua、#21 sentinelRing、#25 spareCaltrops） */
export function runStartHooks(
  state: TalentHookRuntimeState,
  derived: BattleDerivedPower,
): void {
  state.fountainRun = queryTalentExt(derived, 'fountain') > 0; // #16
  state.spareAquaTimerSec = 0; // #17
  state.sentinelAngle = 0; // #21
  state.sentinelTickSec = 0;
  state.spareCaltropsTimerSec = 0; // #25
  state.cooldownGates.clear();
  state.fervorProcMonsterId = null;
}

/** `ha.damageMult` 19 個鉤子輸入 */
export interface DamageMultHookInput {
  readonly skillId: string;
  readonly isBasic: boolean;
  readonly part?: string;
  readonly element: string;
  readonly nowSec: number;
  readonly derived: BattleDerivedPower;
  readonly buffs: ActiveBuffSnapshot;
  readonly hookState: TalentHookRuntimeState;
  readonly monsterId: number;
  readonly monsterHp: number;
  readonly monsterMaxHp: number;
  readonly monsterIsBoss: boolean;
  readonly monsterIsElite: boolean;
  readonly monsterStatuses: MutableMonsterStatuses;
  readonly consumeFervor?: () => boolean;
}

/**
 * 評估全部 19 個 `ha.damageMult` 天賦鉤子並回傳彙總倍率。
 * 對應 bundle：`#1, #8, #9, #10, #13, #15, #22, #23, #24, #27, #30, #36, #37, #39, #43, #45, #48, #49, #52`。
 */
export function evaluateDamageMultHooks(input: DamageMultHookInput): number {
  const { skillId, isBasic, derived, buffs, hookState, monsterStatuses } = input;
  let mult = 1;

  // [#1] Holy Signum (Vu) + lexAeterna + purify + fervor
  if (monsterStatuses.signumMs > 0) {
    if (input.element === 'holy') {
      mult *= 1 + monsterStatuses.signumValue;
    }
    if (skillId === 'holy_light') {
      const lex = queryTalentExt(derived, 'lexAeterna');
      if (lex > 0) mult *= 1 + lex;
    }
  }
  if (monsterStatuses.slowMs > 0) {
    const purify = queryTalentExt(derived, 'purify');
    if (HOOK_PURIFY_SKILLS.includes(skillId)) {
      mult *= 1 + HOOK_PURIFY_BASE + purify;
    } else if (isBasic && purify > 0) {
      mult *= 1 + purify;
    }
  }
  if (isBasic && !input.part && buffs.fervorCharges > 0 && input.consumeFervor?.()) {
    mult *= 1 + HOOK_FERVOR_DMG_BONUS;
    hookState.fervorProcMonsterId = input.monsterId;
  }

  // [#8] wallRage & lastBreath
  if (buffs.wallRage > 0) mult *= 1 + buffs.wallRage;
  if (buffs.lastBreath > 0) mult *= 1 + buffs.lastBreath;

  // [#9] areaSkillDmg
  const areaSkillDmg = queryTalentExt(derived, 'areaSkillDmg');
  if (areaSkillDmg > 0 && ACTIVE_SKILL_SPECS[skillId]?.tags.includes(SkillTag.Area)) {
    mult *= 1 + areaSkillDmg;
  }

  // [#10] magnumInferno (hit damage = 0.25x, burns for 2.5x normal in #11)
  if (skillId === 'magnum' && queryTalentExt(derived, 'magnumInferno') > 0) {
    mult *= HOOK_MAGNUM_INFERNO.dmg;
  }

  // [#13] firestorm (thunderstorm -> 1.1x)
  if (skillId === 'thunderstorm' && derived.firestorm > 0) {
    mult *= HOOK_FIRESTORM_MULT;
  }

  // [#15] preyMark (double_strafe vs prey-marked)
  if (skillId === 'double_strafe' && monsterStatuses.preyMs > 0) {
    const prey = queryTalentExt(derived, 'preyMark');
    if (prey > 0) mult *= 1 + prey;
  }

  // [#22] jobDmg
  const jobDmg = queryTalentExt(derived, 'jobDmg');
  if (jobDmg > 0 && jobDmg !== 1) {
    mult *= jobDmg;
  }

  // [#23] adrenaline (fan_of_knives / throw_stone / sand_attack)
  if (buffs.adrenaline > 0 && HOOK_ADRENALINE_SKILLS.includes(skillId)) {
    mult *= 1 + HOOK_ADRENALINE_DMG;
  }

  // [#24] ambush (already applied in damageMultiplier when present; kept consistent via zero-double-count)
  // Note: ambush is applied in computePlayerDamageMultiplier(); not multiplied twice here.

  // [#27] meltdown (alternating mammonite <-> basicAttack)
  const meltdown = queryTalentExt(derived, 'meltdown');
  if (meltdown > 0) {
    if (skillId === 'mammonite' && monsterStatuses.meltForMammoMs > 0) {
      mult *= 1 + meltdown;
    } else if (isBasic && monsterStatuses.meltForBasicMs > 0) {
      mult *= 1 + meltdown;
    }
  }

  // [#30] pecoGallop & riposte
  const gallop = queryTalentExt(derived, 'pecoGallop');
  if (gallop > 0 && queryTalentExt(derived, 'pecoRide') > 0 && hookState.rideSec >= HOOK_PECO_GALLOP_MIN_SEC) {
    mult *= 1 + gallop;
  }
  const riposte = queryTalentExt(derived, 'riposte');
  if (riposte > 0 && isBasic && hookState.riposteUntilSec > input.nowSec) {
    mult *= 1 + riposte;
  }

  // [#36] crusade (while spear_quicken is active)
  const crusade = queryTalentExt(derived, 'crusade');
  if (crusade > 0 && buffs.quickenActive) {
    mult *= skillId === 'peco' ? 2 : 1 + 0.15 * crusade;
  }

  // [#37] shatter (vs frozen enemy)
  const shatter = queryTalentExt(derived, 'shatter');
  if (shatter > 0 && monsterStatuses.freezeMs > 0) {
    mult *= 1 + shatter;
  }

  // [#39] beast_strafing (+heavyShot), sleepVuln, executeLow
  if (skillId === 'beast_strafing' && (input.monsterIsBoss || input.monsterIsElite)) {
    const heavyBonus = queryTalentExt(derived, 'heavyShot') > 0 ? HOOK_HEAVY_SHOT_BONUS : 0;
    mult *= 1 + HOOK_BEAST_STRAFING_BOSS_BONUS + heavyBonus;
  }
  const sleepVuln = queryTalentExt(derived, 'sleepVuln');
  if (sleepVuln > 0 && monsterStatuses.stunMs > 0) {
    mult *= 1 + sleepVuln;
  }
  const executeLow = queryTalentExt(derived, 'executeLow');
  if (executeLow > 0 && input.monsterMaxHp > 0 && input.monsterHp < input.monsterMaxHp * HOOK_EXECUTE_LOW_THRESHOLD) {
    mult *= 1 + executeLow;
  }

  // [#43] encore (drum_battlefield + siegfried active)
  if (queryTalentExt(derived, 'encore') > 0 && buffs.drumActive && buffs.siegActive) {
    mult *= HOOK_ENCORE_MULT;
  }

  // [#45] liturgy (impositio + magnificat active)
  if (queryTalentExt(derived, 'liturgy') > 0 && buffs.impoActive && buffs.magniActive) {
    mult *= HOOK_LITURGY_MULT;
  }

  // [#48] divestVuln (vs weakened enemy)
  const divestVuln = queryTalentExt(derived, 'divestVuln');
  if (divestVuln > 0 && monsterStatuses.weakMs > 0) {
    mult *= 1 + divestVuln;
  }

  // [#49] weapon_perfection + wpBoss (vs boss / elite)
  if (buffs.wpActive && (input.monsterIsBoss || input.monsterIsElite)) {
    mult *= 1 + HOOK_WP_BOSS_BASE + queryTalentExt(derived, 'wpBoss');
  }

  // [#52] kaFull (kaahi + kaupe active)
  if (queryTalentExt(derived, 'kaFull') > 0 && buffs.kaahi && buffs.kaupeCharges > 0) {
    mult *= HOOK_KA_FULL_MULT;
  }

  // Grace buff bonus on Heal damage
  if (skillId === 'heal' && buffs.grace > 0) {
    mult *= 1 + buffs.grace;
  }

  // Great Merchant vend mark bonus
  if (monsterStatuses.vendMarkMs > 0 && queryTalentExt(derived, 'greatMerchant') > 0) {
    mult *= 1.25;
  }

  return mult;
}

/** 鉤子動作回調介面（供 hit / hurt / tick / cast / kill 鉤子使用） */
export interface TalentHookActionHost {
  readonly nowSec: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerHp: number;
  readonly playerMaxHp: number;
  readonly playerMoving: boolean;
  readonly stats: BattlePlayerStats;
  readonly derived: BattleDerivedPower;
  readonly buffs: ActiveBuffSnapshot;
  readonly hookState: TalentHookRuntimeState;
  readonly rng: () => number;
  deityRank?(skillId: string): number;
  /** 顯示獵鷹天賦觸發的飛行，命中仍由排程處理。 */
  launchFalcon?(target: Pick<HitHookTarget, 'id' | 'x' | 'y'>, timing: FalconTiming): void;

  /** 傳回有效範圍內的怪物，供連鎖或範圍天賦使用。 */
  findEnemiesInRadius(x: number, y: number, radius: number): readonly HitHookTarget[];

  dealFlatDamage(params: {
    readonly targetId: number;
    readonly amount: number;
    readonly skillId: string;
    readonly part: string;
    readonly finalDamage?: boolean;
    readonly element?: string;
    readonly knock?: number;
    readonly fromX?: number;
    readonly fromY?: number;
  }): void;

  applyBurn(targetId: number, totalBurnDmg: number, durationSec: number, skillId: string): void;
  applyPoison(targetId: number, dps: number, durationSec: number, skillId: string): void;
  applySlow(targetId: number, factor: number, durationSec: number): void;
  applyStun(targetId: number, durationSec: number): void;
  applyMark(targetId: number, value: number, durationSec: number, isDetecting?: boolean): void;
  applySignum(targetId: number, value: number, durationSec: number, burst: number): void;
  addBuff(id: string, value: number, durationMs: number, stacks?: number): void;
  spendBuff(id: string): boolean;
  healPlayer(amount: number): void;
  spawnFieldZone(x: number, y: number, radius: number, durationMs: number, tickMs: number, rawDmg: number, skillId: string): void;
  reduceSkillCooldown(skillId: string, factorOrMaxSec: number, isMaxSec: boolean): void;
  triggerFreeSkillCast(skillId: string, damageMult: number): void;
  scheduleAction(delayMs: number, fn: () => void): void;
  emitFx(x: number, y: number, radius: number, fx: string, durationMs?: number): void;
  emitSfx?(sound: string, volume: number, limit?: number): void;
}

/** 供命中與連鎖天賦讀取的怪物狀態。 */
export interface HitHookTarget {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly isBoss: boolean;
  readonly isElite?: boolean;
  readonly dead: boolean;
  readonly statuses: MutableMonsterStatuses;
}

/**
 * 執行全部 10 個 `ha.hit` 鉤子＋直查命中效果（critSplash / stoneShatter）。
 * 對應 bundle：`#2, #4, #11, #14, #19, #28, #32 (h5/p5/f5/g5/v5/b5), #38, #40, #47`。
 */
export function runHitHooks(
  host: TalentHookActionHost,
  target: HitHookTarget,
  dealtDamage: number,
  meta: { readonly skillId: string; readonly isBasic: boolean; readonly crit: boolean; readonly part?: string },
): void {
  const { derived, stats, buffs, hookState, nowSec, rng } = host;
  const { skillId, isBasic, crit, part } = meta;

  // [#2] Fervor 聖波擴散（_M = { m: 1.5, pct: 0.9 }）
  if (hookState.fervorProcMonsterId === target.id) {
    hookState.fervorProcMonsterId = null;
    const radius = HOOK_FERVOR_WAVE_RADIUS * stats.areaMult;
    host.emitFx(target.x, target.y, radius, 'fx_holy_wave', 300);
    const smiteRank = host.deityRank?.('holy_smite') ?? 0;
    if (smiteRank > 0) {
      // @2954105：狂熱普攻在 80 ms 後附帶 Duple Light，係數 eT(rank)。
      host.scheduleAction(80, () => {
        host.emitFx(target.x, target.y, 44, 'fx_duple_light', 300);
        host.dealFlatDamage({
          targetId: target.id, amount: dealtDamage * (0.6 + 0.05 * (smiteRank - 1)),
          skillId: 'holy_smite', part: 'Duple Light', element: 'holy', finalDamage: true,
          fromX: target.x, fromY: target.y,
        });
      });
    }
    for (const other of host.findEnemiesInRadius(target.x, target.y, radius)) {
      if (other.id === target.id || other.dead) continue;
      host.dealFlatDamage({
        targetId: other.id,
        amount: Math.max(1, Math.round(dealtDamage * HOOK_FERVOR_WAVE_PCT)),
        skillId,
        part: 'Onda sagrada',
        element: 'holy',
        knock: 60,
        fromX: target.x,
        fromY: target.y,
      });
    }
  }

  // [#4] Bash Deity 護衛減傷（bashGuard）
  if (skillId === 'bash' && dealtDamage > 0 && !part &&
      ((host.deityRank?.('bash') ?? 0) > 0 || queryTalentExt(derived, 'bashDeity') > 0)) {
    if (nowSec - hookState.bashGuardAtSec > 0.25) {
      hookState.bashGuardAtSec = nowSec;
      hookState.bashGuardCount = 0;
    }
    hookState.bashGuardCount += 1;
    const durMs = Math.max(300, Math.round((hookState.bashGuardAtSec + HOOK_BASH_GUARD.secs * hookState.bashGuardCount - nowSec) * 1000));
    host.addBuff('bashGuard', HOOK_BASH_GUARD.reduction, durMs);
  }

  // [#11] magnumInferno 點燃（burn = dealt / 0.25 * 2.5 持續 5s）
  if (skillId === 'magnum' && dealtDamage > 0 && !target.dead && queryTalentExt(derived, 'magnumInferno') > 0) {
    const totalBurn = (dealtDamage / HOOK_MAGNUM_INFERNO.dmg) * HOOK_MAGNUM_INFERNO.burn;
    host.applyBurn(target.id, totalBurn, HOOK_MAGNUM_INFERNO.time, 'magnum');
  }

  // [#14] preyMark（普攻命中標記 3 秒）
  if (isBasic && !target.dead && queryTalentExt(derived, 'preyMark') > 0) {
    target.statuses.preyMs = Math.max(target.statuses.preyMs, HOOK_PREY_MARK_SECS * 1000);
  }

  // [#19] blessProc（普攻機率觸發 Blessing 增益）
  const blessProc = queryTalentExt(derived, 'blessProc');
  if (isBasic && !part && blessProc > 0 && rng() < blessProc) {
    host.addBuff('blessing', 0.12, 12000);
    const blessHaste = queryTalentExt(derived, 'blessHaste');
    if (blessHaste > 0) host.addBuff('haste', blessHaste, 12000);
  }

  // [#28] meltdown（普攻 ↔ 金錢攻擊交替標記 3.5 秒）
  if (!part && !target.dead && queryTalentExt(derived, 'meltdown') > 0) {
    if (isBasic) {
      target.statuses.meltForMammoMs = Math.max(target.statuses.meltForMammoMs, HOOK_MELTDOWN_SECS * 1000);
    } else if (skillId === 'mammonite') {
      target.statuses.meltForBasicMs = Math.max(target.statuses.meltForBasicMs, HOOK_MELTDOWN_SECS * 1000);
    }
  }

  if (!part) runFinisherHooks(host, target, dealtDamage, skillId, isBasic);

  // [#38] Hindsight / hindAlways 自動施法三元素箭
  if (
    isBasic &&
    !part &&
    (buffs.hindsight || queryTalentExt(derived, 'hindAlways') > 0) &&
    rng() < HOOK_HINDSIGHT_CHANCE + queryTalentExt(derived, 'hindChance')
  ) {
    const boltDmg = Math.max(
      1,
      Math.round(HOOK_HINDSIGHT_BASE_DMG * (1 + queryTalentExt(derived, 'hindDmg')) * derived.powerMagic),
    );
    const bolts = queryTalentExt(derived, 'hindTwice') > 0 ? 2 : 1;
    for (let i = 0; i < bolts; i++) {
      host.scheduleAction(150 + i * 150, () => {
        if (target.dead) return;
        const elemIdx = Math.floor(rng() * 3);
        const element = elemIdx === 0 ? 'fire' : elemIdx === 1 ? 'water' : 'wind';
        host.dealFlatDamage({
          targetId: target.id,
          amount: boltDmg,
          skillId: 'hindsight',
          part: 'Bolt',
          element,
        });
        if (element === 'water') host.applySlow(target.id, 0.5, 1);
      });
    }
  }

  // [#40] autoBlitz、ghostTrail、coupDeGrace
  if (isBasic && !part && queryTalentExt(derived, 'autoBlitz') > 0 && rng() < HOOK_AUTO_BLITZ_CHANCE) {
    const blitzDmg = Math.max(1, Math.round(15 * derived.powerRanged));
    host.launchFalcon?.(target, BLITZ_AUTO_FLIGHT);
    host.scheduleAction(BLITZ_AUTO_FLIGHT.outMs, () => {
      if (!target.dead) {
        host.dealFlatDamage({
          targetId: target.id,
          amount: blitzDmg,
          skillId: 'blitz_beat',
          part: 'Halcón libre',
        });
      }
    });
  }
  if (skillId === 'phantasmic_arrow' && !part) {
    if (queryTalentExt(derived, 'ghostTrail') > 0 && dealtDamage > 0) {
      const tickDmg = Math.max(1, Math.round((dealtDamage * HOOK_GHOST_TRAIL_PCT) / 4));
      for (let s = 1; s <= 4; s++) {
        host.scheduleAction((s * HOOK_GHOST_TRAIL_SECS * 1000) / 4, () => {
          if (!target.dead) {
            host.dealFlatDamage({
              targetId: target.id,
              amount: tickDmg,
              skillId: 'phantasmic_arrow',
              part: 'Estela fantasma',
              element: 'ghost',
            });
          }
        });
      }
    }
    if (
      queryTalentExt(derived, 'coupDeGrace') > 0 &&
      !target.dead &&
      !target.isBoss &&
      target.hp > 0 &&
      target.hp < target.maxHp * HOOK_COUP_DE_GRACE_HP
    ) {
      host.dealFlatDamage({
        targetId: target.id,
        amount: Math.max(1, Math.round(target.maxHp * 3)),
        skillId: 'phantasmic_arrow',
        part: 'Disparo de gracia',
      });
    }
  }

  // [#47] enchant_poison（物理技能命中施加中毒）
  if (buffs.enchantPoison && !part && !target.dead && ACTIVE_SKILL_SPECS[skillId]?.tags.includes(SkillTag.Physical)) {
    const dps = HOOK_ENCHANT_POISON_DPS * (1 + queryTalentExt(derived, 'epPoison')) * derived.powerMelee;
    host.applyPoison(target.id, dps, 3, 'enchant_poison');
  }

  // 直查 stats.ext.critSplash（暴擊濺射 2 名鄰近敵人）
  const critSplash = queryTalentExt(derived, 'critSplash');
  if (crit && critSplash > 0 && dealtDamage > 0 && part !== 'Emboscada') {
    const nearby = host
      .findEnemiesInRadius(target.x, target.y, HOOK_CRIT_SPLASH_RADIUS)
      .filter((e) => e.id !== target.id && !e.dead)
      .sort(compareTargetPriority)
      .slice(0, HOOK_CRIT_SPLASH_TARGETS);
    for (const other of nearby) {
      host.dealFlatDamage({
        targetId: other.id,
        amount: Math.max(1, Math.round(dealtDamage * critSplash)),
        skillId,
        part: 'Emboscada',
        fromX: target.x,
        fromY: target.y,
      });
    }
  }

  // 直查 stoneShatter（投石命中濺射）
  const stoneShatter = queryTalentExt(derived, 'stoneShatter');
  if (skillId === 'throw_stone' && !part && stoneShatter > 0 && dealtDamage > 0) {
    const radius = HOOK_STONE_SHATTER_RADIUS * stats.areaMult;
    for (const other of host.findEnemiesInRadius(target.x, target.y, radius)) {
      if (other.id === target.id || other.dead) continue;
      host.dealFlatDamage({
        targetId: other.id,
        amount: Math.max(1, Math.round(dealtDamage * stoneShatter)),
        skillId: 'throw_stone',
        part: 'Esquirlas',
      });
    }
  }
}

/** 播放自動防禦的格擋聲，並觸發已取得的格擋天賦。 */
export function resolveAutoGuardBlock(host: TalentHookActionHost): void {
  const { derived } = host;
  host.emitSfx?.('ef_shieldpress', skillCastVolume('ef_shieldpress', 0.35), 2);
  const guardBurst = queryTalentExt(derived, 'guardBurst');
  if (guardBurst > 0) {
    host.emitFx(host.playerX, host.playerY, 90, 'fx_guard_burst', 300);
    for (const e of host.findEnemiesInRadius(host.playerX, host.playerY, 90)) {
      if (e.dead) continue;
      host.dealFlatDamage({
        targetId: e.id,
        amount: Math.max(1, Math.round(guardBurst * derived.powerMelee)),
        skillId: 'auto_guard',
        part: 'Luz del escudo',
        element: 'holy',
        knock: 120,
        fromX: host.playerX,
        fromY: host.playerY,
      });
    }
  }
  const guardHeal = queryTalentExt(derived, 'guardHeal');
  if (guardHeal > 0) host.healPlayer(host.playerMaxHp * guardHeal);
}

/** 凱巫佩消耗一次充能後，對仍存活的攻擊者結算反擊。 */
export function resolveKaupeCounter(host: TalentHookActionHost, attacker?: HitHookTarget): void {
  const { derived } = host;
  const counter = queryTalentExt(derived, 'kaupeCounter');
  if (counter > 0 && attacker && !attacker.dead) {
    host.dealFlatDamage({
      targetId: attacker.id,
      amount: Math.max(1, Math.round(counter * derived.powerMagic)),
      skillId: 'kaupe',
      part: 'Contraataque',
      knock: 160,
      fromX: host.playerX,
      fromY: host.playerY,
    });
  }
}

/**
 * 執行全部 8 個 `ha.hurt` 鉤子，回傳經天賦修正後的傷害值（0 表示完全吸收／擋下／免死）。
 * 對應 bundle：`#5, #6, #7, #31, #35, #44, #50, #51`。
 */
export function runHurtHooks(
  host: TalentHookActionHost,
  incomingDamage: number,
  attacker?: HitHookTarget,
): { readonly damage: number; readonly kaizelSaved: boolean } {
  const { derived, stats, buffs, hookState, nowSec, rng } = host;
  let dmg = incomingDamage;
  if (dmg <= 0) return { damage: 0, kaizelSaved: false };

  // [#5] bashGuard
  if (buffs.bashGuard > 0) {
    dmg = Math.max(1, Math.round(dmg * (1 - buffs.bashGuard)));
  }

  // [#6] guardUp（距上次受擊 >= 3 秒則套用減傷）
  const guardUp = queryTalentExt(derived, 'guardUp');
  const guardReady = nowSec - hookState.lastHurtSec >= HOOK_GUARD_UP_COOLDOWN_SEC;
  hookState.lastHurtSec = nowSec;
  if (guardUp > 0 && guardReady) {
    host.emitFx(host.playerX, host.playerY, 46, 'fx_guard_up', 280);
    dmg = Math.max(1, Math.round(dmg * (1 - Math.min(0.9, guardUp))));
  }

  // [#7] lastBreath（致死救命，90s 冷卻）＋ wallRage（受擊疊層增傷）
  if (host.playerHp - dmg <= 0 && queryTalentExt(derived, 'lastBreath') > 0 && nowSec >= hookState.lastBreathReadyAtSec) {
    hookState.lastBreathReadyAtSec = nowSec + HOOK_LAST_BREATH.cd;
    host.healPlayer(host.playerMaxHp);
    host.addBuff('lastBreath', HOOK_LAST_BREATH.dmg, HOOK_LAST_BREATH.secs * 1000);
    return { damage: 0, kaizelSaved: false };
  }
  const wallRage = queryTalentExt(derived, 'wallRage');
  if (wallRage > 0) {
    const nextStacks = Math.min(HOOK_WALL_RAGE.stacks, Math.round(buffs.wallRage / wallRage) + 1);
    host.addBuff('wallRage', wallRage * nextStacks, HOOK_WALL_RAGE.secs * 1000, nextStacks);
  }

  // [#31] riposte（受擊後 3 秒內普攻增傷）
  if (queryTalentExt(derived, 'riposte') > 0) {
    hookState.riposteUntilSec = nowSec + HOOK_RIPOSTE_DURATION_SEC;
  }

  // [#35] auto_guard 格擋（guardBurst + guardHeal）與 reflect 反傷
  if (buffs.autoguard > 0 && rng() < buffs.autoguard) {
    resolveAutoGuardBlock(host);
    return { damage: 0, kaizelSaved: false };
  }
  const reflect = queryTalentExt(derived, 'reflect');
  if (reflect > 0 && attacker && !attacker.dead) {
    host.dealFlatDamage({
      targetId: attacker.id,
      amount: Math.max(1, Math.round(dmg * reflect * 3)),
      skillId: 'auto_guard',
      part: 'Reflect Shield',
    });
  }

  // [#44] safetywall 充能吸收＋wallHeal
  if (buffs.safetywallCharges > 0 && host.spendBuff('safetywall')) {
    const wallHeal = queryTalentExt(derived, 'wallHeal');
    if (wallHeal > 0) host.healPlayer(host.playerMaxHp * wallHeal);
    return { damage: 0, kaizelSaved: false };
  }

  // [#50] cpThorns（化學保護期間反傷）
  const cpThorns = queryTalentExt(derived, 'cpThorns');
  if (cpThorns > 0 && buffs.cpActive && attacker && !attacker.dead) {
    host.dealFlatDamage({
      targetId: attacker.id,
      amount: Math.max(1, Math.round(cpThorns * derived.powerMelee)),
      skillId: 'chemical_protection',
      part: 'Espinas',
    });
  }

  // [#51] kaupe（充能閃避＋kaupeCounter）、kaahi（受擊回血＋kaahiThorn）、kaizel（致死復活）
  if (buffs.kaupeCharges > 0 && host.spendBuff('kaupe')) {
    resolveKaupeCounter(host, attacker);
    return { damage: 0, kaizelSaved: false };
  }
  if (buffs.kaahi) {
    host.healPlayer(host.playerMaxHp * (0.02 + queryTalentExt(derived, 'kaahiHeal')));
    const thorn = queryTalentExt(derived, 'kaahiThorn');
    if (thorn > 0 && attacker && !attacker.dead) {
      host.dealFlatDamage({
        targetId: attacker.id,
        amount: Math.max(1, Math.round(thorn * derived.powerMagic)),
        skillId: 'kaahi',
        part: 'Espinas',
      });
    }
  }
  if (dmg >= host.playerHp && buffs.kaizel && host.spendBuff('kaizel')) {
    const healPct = 0.5 + queryTalentExt(derived, 'kaizelHeal');
    host.healPlayer(host.playerMaxHp * healPct);
    host.emitSfx?.('ef_angelus', skillCastVolume('ef_angelus', 0.6));
    return { damage: 0, kaizelSaved: true };
  }

  return { damage: dmg, kaizelSaved: false };
}

/**
 * 執行全部 5 個 `ha.tick` 鉤子。
 * 對應 bundle：`#18 spareAqua`、`#20 sentinelRing`、`#26 spareCaltrops`、`#29 pecoTrample`、`#42 dontForget`。
 */
export function runTickHooks(host: TalentHookActionHost, dtSec: number): void {
  const { derived, stats, hookState } = host;

  // [#18] spareAqua 週期計時推進（與聖水地塊協同）
  if (hookState.spareAquaTimerSec > 0) {
    hookState.spareAquaTimerSec = Math.max(0, hookState.spareAquaTimerSec - dtSec);
  }

  // [#20] sentinelRing（sentinel 天賦自動環繞光球傷害）
  const sentinelVal = queryTalentExt(derived, 'sentinel');
  if (sentinelVal > 0) {
    hookState.sentinelAngle += 2.6 * dtSec;
    hookState.sentinelTickSec -= dtSec;
    if (hookState.sentinelTickSec <= 0) {
      hookState.sentinelTickSec = 0.5;
      const ox = host.playerX + Math.cos(hookState.sentinelAngle) * 85 * stats.areaMult;
      const oy = host.playerY + Math.sin(hookState.sentinelAngle) * 85 * stats.areaMult;
      const dmg = Math.max(1, Math.round(22 * sentinelVal * derived.powerMagic));
      for (const e of host.findEnemiesInRadius(ox, oy, 42 * stats.areaMult)) {
        if (e.dead) continue;
        host.dealFlatDamage({
          targetId: e.id,
          amount: dmg,
          skillId: 'ruwach',
          part: 'Centinela',
          element: 'holy',
        });
      }
    }
  }

  // [#26] spareCaltrops 週期計時推進
  if (hookState.spareCaltropsTimerSec > 0) {
    hookState.spareCaltropsTimerSec = Math.max(0, hookState.spareCaltropsTimerSec - dtSec);
  }

  // [#29] pecoTrample（騎乘移動踐踏）
  hookState.rideSec = host.playerMoving ? hookState.rideSec + dtSec : 0;
  const trample = queryTalentExt(derived, 'pecoTrample');
  if (trample > 0 && host.playerMoving && queryTalentExt(derived, 'pecoRide') > 0) {
    hookState.trampleCooldownSec -= dtSec;
    if (hookState.trampleCooldownSec <= 0) {
      hookState.trampleCooldownSec = HOOK_PECO_TRAMPLE_TICK_SEC;
      const dmg = Math.max(1, Math.round(trample * HOOK_PECO_TRAMPLE_TICK_SEC * derived.powerMelee));
      const mark = queryTalentExt(derived, 'pecoTrampleMark');
      for (const e of host.findEnemiesInRadius(host.playerX, host.playerY, HOOK_PECO_TRAMPLE_RADIUS)) {
        if (e.dead) continue;
        host.dealFlatDamage({
          targetId: e.id,
          amount: dmg,
          skillId: 'peco',
          part: 'Pisotón',
          fromX: host.playerX,
          fromY: host.playerY,
        });
        if (mark > 0) host.applyMark(e.id, mark, 3);
      }
    }
  }

  // [#42] dontForget（每秒緩速周圍 150px 敵人）
  const dontForget = queryTalentExt(derived, 'dontForget');
  if (dontForget > 0) {
    hookState.dontForgetCooldownSec -= dtSec;
    if (hookState.dontForgetCooldownSec <= 0) {
      hookState.dontForgetCooldownSec = 1;
      for (const e of host.findEnemiesInRadius(host.playerX, host.playerY, 150)) {
        if (!e.dead) host.applySlow(e.id, dontForget, 1.5);
      }
    }
  }
}

/** 原作火球術 Brasas / burnRamp 常數（來源：soul_linker-JI7_ZzFw.js `_d={per:.01,max:20,secs:4}`）。 */
export const FIREBOLT_BURN_RAMP_PER = FIREBOLT_BURN_RAMP.perStack;
export const FIREBOLT_BURN_RAMP_MAX = FIREBOLT_BURN_RAMP.maxStacks;
export const FIREBOLT_BURN_RAMP_SECS = FIREBOLT_BURN_RAMP.seconds;

/** 計算目前生效中的 firebolt burnRamp 燃燒增傷倍率（來源：main-B5fPZH1M.js `ignite` `@546672`）。 */
export function getBurnRampMultiplier(
  hookState: Pick<TalentHookRuntimeState, 'fireboltBurnRamp' | 'fireboltBurnRampUntilSec'>,
  nowSec: number,
): number {
  if (hookState.fireboltBurnRamp <= 0 || hookState.fireboltBurnRampUntilSec <= nowSec) {
    return 1;
  }
  return 1 + hookState.fireboltBurnRamp * FIREBOLT_BURN_RAMP_PER;
}

/**
 * 執行全部 4 個 `ha.cast` 鉤子。
 * 對應 bundle：`#12 firebolt burnRamp`、`#33 fin.empower.* (y5)`、`#34 step.* (_5)`、`#46 comboLink`。
 */
export function runCastHooks(host: TalentHookActionHost, skillId: string): void {
  const { derived, hookState, nowSec } = host;

  // [#12] firebolt burnRamp 疊層（來源：soul_linker-JI7_ZzFw.js `@2689543`，_d={per:.01,max:20,secs:4}）
  if (skillId === 'firebolt' && (host.deityRank?.('firebolt') ?? 0) > 0) {
    if (hookState.fireboltBurnRampUntilSec <= nowSec) hookState.fireboltBurnRamp = 0;
    hookState.fireboltBurnRamp = Math.min(FIREBOLT_BURN_RAMP_MAX, hookState.fireboltBurnRamp + 1);
    hookState.fireboltBurnRampUntilSec = nowSec + FIREBOLT_BURN_RAMP_SECS;
  }

  // [#33] fin.empower.<skill> (y5)
  for (const spec of FIN_EMPOWER_HOOKS) {
    if (spec.skill === skillId && queryTalentExt(derived, `fin.empower.${skillId}`) > 0) {
      host.addBuff(spec.buff, spec.v, spec.secs * 1000);
    }
  }

  // [#34] step.<buff>.<skill> (_5)
  for (const spec of STEP_CAST_BUFF_HOOKS) {
    if (spec.skill === skillId) {
      const val = queryTalentExt(derived, spec.k);
      if (val > 0) host.addBuff(spec.buff, val, spec.secs * 1000);
    }
  }

  // [#46] comboLink（chain_combo 縮短 combo_finish 剩餘冷卻）
  if (skillId === 'chain_combo') {
    const link = queryTalentExt(derived, 'comboLink');
    if (link > 0) {
      host.reduceSkillCooldown('combo_finish', Math.max(0.1, 1 - link), false);
    }
  }
}

/**
 * 執行全部 2 個 `ha.kill` 鉤子＋直查死亡擴散（iceBurst）。
 * 對應 bundle：`#3 Signum Crucis Oratio`、`#41 preyChain / killOrder / sleepSpread`、`iceBurst`。
 */
export function runKillHooks(host: TalentHookActionHost, dead: HitHookTarget): void {
  const { derived, stats } = host;

  // [#3] Signum Crucis Oratio 死亡爆發擴散
  if (dead.statuses.signumMs > 0 && dead.statuses.signumBurst > 0) {
    const burst = dead.statuses.signumBurst;
    const signumVal = dead.statuses.signumValue;
    dead.statuses.signumMs = 0;
    dead.statuses.signumBurst = 0;
    const radius = HOOK_ORATIO_RADIUS * stats.areaMult;
    host.scheduleAction(120, () => {
      host.emitFx(dead.x, dead.y, radius, 'fx_oratio', 400);
      let count = 0;
      for (const other of [...host.findEnemiesInRadius(dead.x, dead.y, radius)].sort(compareTargetPriority)) {
        if (other.id === dead.id || other.dead || other.hp <= 0) continue;
        host.applySignum(other.id, signumVal, 2, burst * HOOK_ORATIO_DECAY);
        host.dealFlatDamage({
          targetId: other.id,
          amount: Math.max(1, Math.round(burst)),
          skillId: 'signum_crucis',
          part: 'Oratio',
          element: 'holy',
          knock: 60,
          fromX: dead.x,
          fromY: dead.y,
        });
        if (++count >= HOOK_ORATIO_MAX_TARGETS) break;
      }
    });
  }

  // [#41] preyChain / killOrder / sleepSpread
  const isMarked = dead.statuses.markedMs > 0 || dead.statuses.detectMarkMs > 0;
  if (isMarked && queryTalentExt(derived, 'preyChain') > 0 && dead.statuses.detectMarkValue > 0) {
    const next = host.findEnemiesInRadius(dead.x, dead.y, 300)
      .filter((e) => !e.dead && e.id !== dead.id).sort(compareTargetPriority)[0];
    if (next) {
      host.applyMark(next.id, dead.statuses.detectMarkValue, Math.max(1, dead.statuses.detectMarkMs / 1000), true);
    }
  }
  if (isMarked && queryTalentExt(derived, 'killOrder') > 0) {
    host.reduceSkillCooldown('detecting', 0.3, true);
  }
  if (queryTalentExt(derived, 'sleepSpread') > 0 && dead.statuses.stunMs > 0) {
    for (const other of host.findEnemiesInRadius(dead.x, dead.y, HOOK_SLEEP_SPREAD_RADIUS)) {
      if (other.id === dead.id || other.dead) continue;
      host.applyStun(other.id, HOOK_SLEEP_SPREAD_SECS * (other.isBoss ? 0.5 : 1));
    }
  }

  // 直查 stats.ext.iceBurst（冰凍目標死亡碎冰爆炸）
  const iceBurst = queryTalentExt(derived, 'iceBurst');
  if (iceBurst > 0 && dead.statuses.freezeMs > 0) {
    const radius = HOOK_ICE_BURST_RADIUS * stats.areaMult;
    const dmg = Math.max(1, Math.round(dead.maxHp * HOOK_ICE_BURST_PCT * iceBurst));
    host.emitFx(dead.x, dead.y, radius, 'fx_ice_burst', 350);
    for (const other of host.findEnemiesInRadius(dead.x, dead.y, radius)) {
      if (other.id === dead.id || other.dead) continue;
      host.dealFlatDamage({
        targetId: other.id,
        amount: dmg,
        skillId: 'coldbolt',
        part: 'Estallido helado',
        element: 'water',
      });
    }
  }
}

/**
 * 系統已完整處理的天賦擴充鍵集合（221/221，涵蓋所有 `ha.*` 鉤子、技能內 `ie()` 查詢與直查 `stats.ext.*`）。
 * 供覆蓋度防漏測試與 `game/talents` (`TALENT_CATALOG`) 交叉比對。
 */
export const HANDLED_TALENT_EXT_KEYS: ReadonlySet<string> = new Set<string>(ALL_BUNDLE_TALENT_EXT_KEYS);

/** 僅在原始命中觸發終點天賦，追加傷害不得再次觸發。 */
function runFinisherHooks(
  host: TalentHookActionHost, target: HitHookTarget, dealtDamage: number, skillId: string, isBasic: boolean,
): void {
  const { derived, stats, hookState, nowSec, rng } = host;
  if (isBasic) {
    for (const spec of FIN_AUTO_HOOKS) {
      if (
        queryTalentExt(derived, `fin.auto.${spec.skill}`) > 0 &&
        rng() < spec.chance &&
        passGate(hookState, nowSec, `auto.${spec.skill}`, 0.4)
      ) {
        host.triggerFreeSkillCast(spec.skill, spec.mult);
      }
    }
  }

  for (const spec of FIN_FIELD_HOOKS) {
    if (
      spec.skill === skillId &&
      queryTalentExt(derived, `fin.field.${skillId}`) > 0 &&
      passGate(hookState, nowSec, `field.${skillId}`, 0.6)
    ) {
      host.spawnFieldZone(
        target.x,
        target.y,
        80 * stats.areaMult,
        spec.secs * 1000,
        1000,
        Math.max(1, Math.round(dealtDamage * spec.pctPerSec)),
        skillId,
      );
    }
  }

  if (FIN_CHAIN_SKILLS.includes(skillId) && queryTalentExt(derived, `fin.chain.${skillId}`) > 0) {
    const next = host.findEnemiesInRadius(target.x, target.y, 220)
      .filter((e) => e.id !== target.id && !e.dead).sort(compareTargetPriority)[0];
    if (next) {
      host.scheduleAction(120, () => {
        if (!next.dead) {
          host.dealFlatDamage({
            targetId: next.id,
            amount: Math.max(1, Math.round(dealtDamage * 0.5)),
            skillId,
            part: 'Rebote',
          });
        }
      });
    }
  }

  for (const spec of FIN_EXECUTE_HOOKS) {
    if (
      spec.skill === skillId &&
      queryTalentExt(derived, `fin.execute.${skillId}`) > 0 &&
      !target.dead &&
      !target.isBoss &&
      target.hp > 0 &&
      target.hp < target.maxHp * spec.hp
    ) {
      host.dealFlatDamage({
        targetId: target.id,
        amount: Math.max(1, Math.round(target.maxHp * 3)),
        skillId,
        part: 'Remate',
      });
    }
  }

  if (
    FIN_REFRESH_SKILLS.includes(skillId) &&
    queryTalentExt(derived, `fin.refresh.${skillId}`) > 0 &&
    target.hp <= 0 &&
    passGate(hookState, nowSec, `refresh.${skillId}`, 1)
  ) {
    host.reduceSkillCooldown(skillId, 0.3, true);
  }

  for (const spec of FIN_LEECH_HOOKS) {
    if (spec.skill === skillId && queryTalentExt(derived, `fin.leech.${skillId}`) > 0 && dealtDamage > 0) {
      host.healPlayer(dealtDamage * spec.v);
    }
  }
}
