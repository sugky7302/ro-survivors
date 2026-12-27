import { lookupCast } from './casts/registry';
import { BASIC_ATTACK_CAP_MS, rollOverflow } from '../combat/combat-overflow';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import { skillLevelValue } from './skill-level-curve.rules';
import { SkillTag, SkillType } from './skill.constants';
import type { ActiveSkillSpec } from './skill-specs.schema';
import { DOUBLE_CAST_ECHO_DELAY_SEC } from '../combat/battle-constants';
import { castTimeSeconds, type CastPhases } from '../combat/cast-time';
import { skillCastVolume } from './battle-skill-audio';
import type {
  ExpeditionClock, RuntimeSkillSlot, SkillExecutionHost, SkillGroundCast, SkillHitContext, SkillTargetRef,
} from './skill-execution-host';
import {
  boltCastId, phasedActive, allowsExpeditionEcho, echoChance,
  computeEffectiveSkillMod,
  skillBaseCastTime,
  readAttackSpeed,
  canEcho,
  computeSkillCooldownMs,
} from './skill-modifiers';
import { activeCastMs } from './skill-slots';
import { executeActiveSkill, directSkillReach } from './active-skill-casts';
import { readCastingArea, usesMarketCry } from './skill-area-plans';
export type { RuntimeSkillSlot, SkillExecutionHost, SkillTargetRef } from './skill-execution-host';
export { getSkillCountUnit } from './skill-count-unit';
export { getActiveSkillSpec, isPassiveSkill, createRuntimeSkillSlot, toPublicSkillSlot } from './skill-slots';
export {
  boltCastId,
  sharedSkillUpgrades,
  phasedActive, allowsExpeditionEcho,
  computeEffectiveSkillMod,
  computeSkillCooldownMs,
  basicAttackOverflowForStats,
  skillTooltipStats,
} from './skill-modifiers';
export { getSkillCountCardsRemaining, getSkillAspectRemaining, rollSkillUpgrade, applySkillUpgrade } from './skill-upgrades';
export { executeActiveSkill } from './active-skill-casts';

/** 原作 nk.onPlayerHit：回擊攻擊者，再打擊玩家周圍的其他敵人。 */
export function counterPlayerHit(slot: RuntimeSkillSlot, attacker: SkillTargetRef, host: SkillExecutionHost): void {
  const counter = lookupCast(slot.id)?.onPlayerHit;
  if (!counter || slot.cooldownMs > 0) return;
  const spec = ACTIVE_SKILL_SPECS[slot.id]!;
  counter(slot, spec, attacker, host, () => startSkillCooldown(slot, spec, host));
}

/**
 * 推進單一技能槽位計時（含冷卻、詠唱、雙重施法回音與 ha.cast 鉤子回調）。
 * 沉默時主動技能只推進固定動作與冷卻，保留詠唱與回音進度。
 * 對齊 bundle `Weapon.step(dt, game)` 與 `Weapon.release`。
 */
export function tickSkillSlot(
  slot: RuntimeSkillSlot,
  dtMs: number,
  host: SkillExecutionHost,
  mode: 'normal' | 'silenced' = 'normal',
): void {
  const spec = ACTIVE_SKILL_SPECS[boltCastId(slot.id, host.derived)];
  if (!spec) return;
  if (spec.id !== slot.id && host.convertedBoltPower) host = { ...host, ...host.convertedBoltPower };
  if (lookupCast(spec.id)?.onPlayerHit) {
    slot.cooldownMs = Math.max(0, slot.cooldownMs - dtMs);
    return;
  }

  if (mode === 'silenced' && !slot.isBasic) {
    if (host.expeditionAgi === undefined) slot.cooldownMs = Math.max(0, slot.cooldownMs - dtMs);
    else tickPhasedSkill(slot, spec, host, dtMs, mode);
    return;
  }

  if (slot.echoes?.length) tickSkillEchoes(slot, dtMs, host);
  if (slot.echoDelayMs > 0) {
    slot.echoDelayMs -= dtMs;
    if (slot.echoDelayMs <= 0) {
      slot.echoDelayMs = 0;
      const groundCast = slot.echoGroundCast;
      slot.echoGroundCast = undefined;
      executeActiveSkill(slot, echoSource(slot, host), { x: slot.echoAimX, y: slot.echoAimY }, undefined, groundCast);
    }
  }

  if (host.expeditionAgi !== undefined && !slot.isBasic) {
    tickPhasedSkill(slot, spec, host, dtMs);
    return;
  }
  if (slot.castingMs > 0) {
    if (slot.groundCast === undefined) {
      // 舊金字塔存檔只有詠唱時間。首次推進時固定一次復原後的範圍。
      const area = readCastingArea(slot, spec, host);
      slot.groundCast = area ? { origin: { x: host.playerX, y: host.playerY }, area } : null;
    }
    slot.castingMs -= dtMs;
    if (slot.castingMs <= 0) {
      slot.castingMs = 0;
      slot.castingTotalMs = 0;
      const groundCast = slot.groundCast ?? undefined;
      slot.groundCast = undefined;
      releaseSkill(slot, spec, host, groundCast);
    }
    return;
  }

  // 新局首次攻擊也以武器間隔起算。續玩保留進度，不重置剩餘時間。
  if (slot.isBasic && host.expeditionAgi !== undefined && slot.casts === 0 && !slot.retrying && !slot.phases) {
    const attack = readAttackSpeed(slot, spec, host, false);
    if (attack) {
      slot.cooldownMs = slot.maxCooldownMs = attack.cooldownMs;
      slot.phases = { id: slot.id, castMs: 0, actionMs: attack.cooldownMs, cooldownMs: 0 };
    }
  }
  // 冷卻以原始普攻間隔記帳。星火只在有效的步進增加進度，頻率仍受普攻上限限制。
  const rate = slot.isBasic && host.buffs.basicAttackRate
    ? Math.max(1, Math.min(host.buffs.basicAttackRate, slot.maxCooldownMs / BASIC_ATTACK_CAP_MS)) : 1;
  slot.cooldownMs -= dtMs * rate;
  if (slot.phases) slot.phases.actionMs = Math.max(0, slot.cooldownMs);
  const atAttackCap = host.overflowRules && slot.isBasic && (rate > 1
    ? slot.maxCooldownMs <= BASIC_ATTACK_CAP_MS * rate : slot.maxCooldownMs === BASIC_ATTACK_CAP_MS);
  if (slot.cooldownMs > (atAttackCap ? 1e-6 : 0)) return;

  slot.retrying = false;
  const castSec = castTimeSeconds(skillBaseCastTime(spec), spec.castKind, host.stats.dex + host.stats.int / 2,
    host.stats.castHaste + (host.readBuff?.('castHaste') ?? 0));
  if (castSec > 0.02) {
    const range = castCheckReach(slot, spec, host);
    if (spec.type !== SkillType.Buff && !host.findNearestEnemy(range)) {
      slot.retrying = true;
      slot.cooldownMs = 150;
      return;
    }
    const area = readCastingArea(slot, spec, host);
    if (area === null) {
      slot.retrying = true;
      slot.cooldownMs = 150;
      return;
    }
    slot.castingTotalMs = Math.round(castSec * 1000);
    slot.castingMs = slot.castingTotalMs;
    slot.groundCast = area ? { origin: { x: host.playerX, y: host.playerY }, area } : null;
    // 原作 Weapon.beginCast 的起始聲。音量採用本批指定的 0.35。
    host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.35), 2);
    return;
  }

  releaseSkill(slot, spec, host);
}

/** 敵人須在直接攻擊可鎖定的距離內才會開始詠唱。 */
function castCheckReach(slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost): number {
  if (spec.type !== SkillType.Single && spec.type !== SkillType.Projectile && spec.type !== SkillType.Multi) {
    return initialCastReach(spec) * 1.2;
  }
  const range = skillLevelValue(spec.id, 'range', 1) ?? spec.range;
  const up = host.sharedSkillUpgrades?.(slot)?.up;
  const { reachFactor } = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, up);
  return directSkillReach(spec, host, range, reachFactor);
}

/** 詠唱前以目標距離判斷。落點至命中範圍的半徑只用於命中。 */
function initialCastReach(spec: ActiveSkillSpec): number {
  const range = skillLevelValue(spec.id, 'range', 1) ?? spec.range;
  if (range !== undefined) return range;
  if (spec.type === SkillType.Zone && spec.id !== 'signum_crucis') return 340;
  if (spec.type === SkillType.Aoe && (spec.tags.includes(SkillTag.Ground) || spec.tags.includes(SkillTag.RangedStrike))) return 360;
  return skillLevelValue(spec.id, 'radius', 1) ?? spec.radius ?? 400;
}

/** 結算此次施放，並讓觸發的回音保留同一地面落點。 */
function releaseSkill(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  host: SkillExecutionHost,
  groundCast?: SkillGroundCast,
): void {
  const attack = readAttackSpeed(slot, spec, host);
  const damageMultiplier = attack?.damageMultiplier ?? 1;
  const attackHost = slot.isBasic && host.registerArtisanAttack
    ? withArtisanAttack(host, host.registerArtisanAttack) : host;
  const castHost = damageMultiplier > 1 ? withSkillHitContext(attackHost, { attackMultiplier: damageMultiplier }) : attackHost;
  // 氣球只在可增加目標的攻擊實際出手後消耗，失去目標時保留層數。
  const charged = (spec.type === SkillType.Single || spec.aspects.includes('targets')) &&
    (host.readBuff?.('targets') ?? 0) > 0;
  const fired = castHost.castTrialSkill?.(slot, castHost) ??
    executeActiveSkill(slot, castHost, undefined, undefined, groundCast);
  if (!fired) {
    // 遠征技能讀條結束就一定進冷卻，即使此刻已沒有目標；普攻與舊規則仍重試出手。
    if (host.expeditionAgi !== undefined && !slot.isBasic) {
      startSkillCooldown(slot, spec, host, attack);
      return;
    }
    slot.retrying = true;
    slot.cooldownMs = 150;
    return;
  }

  if (charged) host.spendBuff?.('targets');
  slot.casts += 1;
  host.onSkillCastComplete?.(slot.id, slot.id !== spec.id);

  startSkillCooldown(slot, spec, host, attack);

  if (usesMarketCry(slot, spec)) host.spendBuff?.('marketCry');

  if (!canEcho(spec) || (host.expeditionAgi !== undefined && !slot.isBasic && !allowsExpeditionEcho(spec.id))) return;
  const windWalk = !slot.isBasic && host.spendBuff?.('windWalk');
  const excess = host.expeditionAgi !== undefined && !slot.isBasic && host.derived.ext['echoResonance']
    ? phasedActive(spec, host.stats, host.buffs, 0,
      (host.readBuff?.('castHaste') ?? 0) + (slot.id === spec.id ? host.derived.ext['cast:' + spec.id] ?? 0 : 0)).excessCast : 0;
  const chance = slot.id !== spec.id ? host.stats.doubleChance : echoChance(host.stats.doubleChance, host.derived, spec.id, excess);
  if (host.overflowRules) {
    const count = windWalk && chance <= 1 ? 1 : Math.max(windWalk ? 1 : 0, rollOverflow(chance, host.rng(), 3));
    scheduleSkillEchoes(slot, host, count, groundCast);
    if (count === 2 || count === 3) host.emitMultiCast?.(count === 2 ? 3 : 4);
  } else if (windWalk || host.rng() < chance) {
    slot.echoDelayMs = Math.round(DOUBLE_CAST_ECHO_DELAY_SEC * 1000);
    slot.echoAimX = host.aimX;
    slot.echoAimY = host.aimY;
    slot.echoGroundCast = groundCast;
  }
}

/** 以到期順序保存每次施放的回音。相同到期時間保留施放先後。 */
function scheduleSkillEchoes(
  slot: RuntimeSkillSlot, host: SkillExecutionHost, count: number, groundCast?: SkillGroundCast,
): void {
  if (count === 0) return;
  const echoes = (slot.echoes ??= []);
  for (const copyIndex of [1, 2, 3] as const) {
    if (copyIndex > count) break;
    const remainingMs = copyIndex * (host.expeditionAgi !== undefined ? 60 : DOUBLE_CAST_ECHO_DELAY_SEC * 1000);
    let index = echoes.length;
    while (index && echoes[index - 1]!.remainingMs > remainingMs) index--;
    echoes.splice(index, 0, { remainingMs, aimX: host.aimX, aimY: host.aimY, groundCast, copyIndex });
  }
}

/** 到期的回音直接執行技能，不重新啟動冷卻或排回音。 */
function tickSkillEchoes(slot: RuntimeSkillSlot, dtMs: number, host: SkillExecutionHost): void {
  const echoes = slot.echoes!;
  for (const echo of echoes) echo.remainingMs -= dtMs;
  while (echoes[0] && echoes[0].remainingMs <= 1e-6) {
    const { aimX, aimY, groundCast, copyIndex } = echoes.shift()!;
    const source = echoSource(slot, host);
    const echoHost = copyIndex === 1 || host.expeditionAgi !== undefined
      ? { ...source, consumeSelfHp: undefined }
      : withSkillHitContext(host, { extraEcho: true, ...(slot.isBasic && { doubleAttack: true }) });
    executeActiveSkill(slot, echoHost, { x: aimX, y: aimY }, undefined, groundCast);
  }
}

/** 區別自然連擊與其他技能的複製命中。正式局不需要為訓練紀錄配置來源。 */
function echoSource(slot: RuntimeSkillSlot, host: SkillExecutionHost): SkillExecutionHost {
  if (slot.isBasic) return withSkillHitContext(host, { doubleAttack: true });
  return host.traceHits ? withSkillHitContext(host, { copy: true }) : host;
}

/** 保留發動時的倍率和來源，即使命中發生在之後的模擬步。 */
function withSkillHitContext(host: SkillExecutionHost, hitContext: SkillHitContext): SkillExecutionHost {
  return {
    ...host,
    skillHitContext: { ...host.skillHitContext, ...hitContext },
    ...(hitContext.extraEcho && {
      consumeSelfHp: undefined,
    }),
    dealDirectDamage: (hit) => host.dealDirectDamage({
      ...hit, ...((hitContext.copy || hitContext.extraEcho || (hit.isBasic && !hit.part)) && {
        hitContext: { ...hit.hitContext, ...hitContext },
      }),
    }),
    spawnProjectile: (projectile) => host.spawnProjectile({
      ...projectile, ...((hitContext.copy || hitContext.extraEcho || projectile.isBasic) && {
        hitContext: { ...projectile.hitContext, ...hitContext },
      }),
    }),
    spawnZone: (zone) => host.spawnZone({ ...zone, ...((hitContext.copy || hitContext.extraEcho) && { hitContext }) }),
  };
}

/** 每次自然普攻只登記一次，範圍、貫穿及回音不會再登記。 */
function withArtisanAttack(host: SkillExecutionHost, register: () => number | undefined): SkillExecutionHost {
  let registered = false;
  /** 在第一次實際發射或命中時登記，沒有發動的攻擊不計數。 */
  function markFirstHit<T extends { readonly isBasic: boolean; readonly hitContext?: SkillHitContext }>(hit: T): T {
    if (registered || !hit.isBasic || hit.hitContext?.suppressEquipmentProcs) return hit;
    registered = true;
    const radiusFactor = register();
    return radiusFactor === undefined ? hit : {
      ...hit, hitContext: { ...hit.hitContext, artisanStrikeRadiusFactor: radiusFactor },
    };
  }

  return {
    ...host,
    dealDirectDamage: (hit) => host.dealDirectDamage(markFirstHit(hit)),
    spawnProjectile: (projectile) => host.spawnProjectile(markFirstHit(projectile)),
  };
}

/** 以無臨時攻速的間隔存冷卻。觸及實際攻速上限時保留固定步零頭。 */
function startSkillCooldown(
  slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost, attack?: ReturnType<typeof readAttackSpeed>,
): void {
  if (host.expeditionAgi !== undefined && !slot.isBasic) {
    beginPhases(slot, spec, host);
    return;
  }
  const baseAttack = attack && host.buffs.basicAttackRate ? readAttackSpeed(slot, spec, host, false) : attack;
  const cdMs = (baseAttack?.cooldownMs ?? computeSkillCooldownMs(
    slot,
    spec,
    host.stats,
    host.derived,
    host.buffs,
    host.easyMode,
    host.sharedSkillUpgrades?.(slot).up,
  )) + (host.extraSkillCooldownMs?.(spec.id) ?? 0);
  slot.maxCooldownMs = cdMs;
  slot.cooldownMs = cdMs + (attack && (attack.capped || host.expeditionAgi !== undefined) ? Math.min(0, slot.cooldownMs) : 0);
  if (slot.phases) slot.phases.actionMs = slot.cooldownMs;
}

export { expeditionTiming } from './skill-modifiers';

export type { ExpeditionClock } from './skill-execution-host';

/** 將本輪三段時間複製到存檔。重載時直接沿用剩餘值，不能再次呼叫本方法。 */
export function resetExpeditionClock(clock: ExpeditionClock, timing: CastPhases): void {
  clock.castMs = timing.castMs;
  clock.actionMs = timing.actionMs;
  clock.cooldownMs = timing.cooldownMs;
  clock.retryMs = 0;
}

/** 依技能出手順序消耗三段計時。回傳本步剩餘時間，未就緒時回傳負值。 */
export function advanceExpeditionClock(clock: ExpeditionClock, dtMs: number): number {
  if (clock.retryMs) {
    const wait = Math.min(clock.retryMs, dtMs);
    clock.retryMs -= wait;
    dtMs -= wait;
    if (clock.retryMs > 1e-7) return -1;
    clock.retryMs = 0;
  }
  // 固定動作與冷卻先走完，最後才進入詠唱，詠唱條結束的瞬間才出手。
  const action = Math.min(clock.actionMs, dtMs);
  clock.actionMs -= action;
  dtMs -= action;
  const cooldown = Math.min(clock.cooldownMs, dtMs);
  clock.cooldownMs -= cooldown;
  dtMs -= cooldown;
  // 一個步長可能跨過冷卻終點。剩餘時間必須在同一步抵扣詠唱，以維持出手間隔。
  const cast = Math.min(clock.castMs, dtMs);
  clock.castMs -= cast;
  // 60 Hz 的分數毫秒可能在最後一個步長留下極小餘數，不能整步推遲施放。
  if (clock.castMs + clock.actionMs + clock.cooldownMs > 1e-7) return -1;
  clock.castMs = clock.actionMs = clock.cooldownMs = 0;
  return dtMs - cast;
}

/** 取下一輪完整時長，不扣除本輪已走時間或剛學會技能的首次減免。 */
export function activeSkillTiming(slot: RuntimeSkillSlot, source: SkillExecutionHost): CastPhases | undefined {
  const spec = ACTIVE_SKILL_SPECS[boltCastId(slot.id, source.derived)];
  if (!spec || slot.isBasic) return undefined;
  const host = spec.id !== slot.id && source.convertedBoltPower ? { ...source, ...source.convertedBoltPower } : source;
  const counter = lookupCast(spec.id)?.onPlayerHit;
  const extra = host.extraSkillCooldownMs?.(spec.id) ?? 0;
  if (host.expeditionAgi !== undefined && !counter) {
    const timing = phasedDuration(slot, spec, host);
    return { castMs: timing.castMs, actionMs: timing.actionMs, cooldownMs: timing.cooldownMs + extra };
  }
  const cast = counter ? 0 : castTimeSeconds(skillBaseCastTime(spec), spec.castKind,
    host.stats.dex + host.stats.int / 2, host.stats.castHaste + (host.readBuff?.('castHaste') ?? 0));
  const cooldownMs = computeSkillCooldownMs(slot, spec, host.stats, host.derived, host.buffs,
    host.easyMode, host.sharedSkillUpgrades?.(slot).up) + extra;
  return { castMs: cast > 0.02 ? cast * 1000 : 0, actionMs: 0, cooldownMs };
}

/** 依轉換後的施放屬性計算三段時長，額外冷卻由呼叫端另計。 */
function phasedDuration(slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost) {
  const up = host.sharedSkillUpgrades?.(slot).up;
  const mod = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, up);
  return phasedActive(spec, host.stats, host.buffs, mod.cdBonus,
    (host.readBuff?.('castHaste') ?? 0) + (slot.id === spec.id ? host.derived.ext['cast:' + spec.id] ?? 0 : 0));
}

/** 用本輪的屬性建立主動技能計時，保留已消耗的固定步零頭。 */
function beginPhases(slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost): void {
  const timing = phasedDuration(slot, spec, host);
  const clock = slot.phases ??= { id: slot.id, castMs: 0, actionMs: 0, cooldownMs: 0 };
  resetExpeditionClock(clock, timing);
  clock.cooldownMs += host.extraSkillCooldownMs?.(spec.id) ?? 0;
  slot.castingTotalMs = clock.castMs;
  slot.maxCooldownMs = clock.actionMs + clock.cooldownMs;
  if (slot.readyOnLearn) {
    // 剛選到的新技能立刻進入詠唱並出手，出手後才開始第一輪冷卻。
    slot.readyOnLearn = false;
    clock.actionMs = clock.cooldownMs = 0;
  }
  slot.castingMs = activeCastMs(clock);
  slot.cooldownMs = clock.actionMs + clock.cooldownMs;
}

/** 三段時間在同一步連續扣除。沒有目標時只重試出手，不能重跑詠唱或抽回音。 */
function tickPhasedSkill(
  slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost, dtMs: number,
  mode: 'normal' | 'silenced' = 'normal',
): void {
  if (!slot.phases) beginPhases(slot, spec, host);
  const clock = slot.phases!;
  // 受擊或天賦只能縮短獨立冷卻，不能跳過固定動作。
  if (!slot.retrying) clock.cooldownMs = Math.min(clock.cooldownMs, Math.max(0, slot.cooldownMs - clock.actionMs));
  if (mode === 'silenced') {
    // 只消耗等待時間。丟棄跨過冷卻終點的餘量，避免解除沉默時補算詠唱。
    const delay = (clock.retryMs ?? 0) + clock.actionMs + clock.cooldownMs;
    advanceExpeditionClock(clock, Math.min(dtMs, delay));
    slot.cooldownMs = (clock.retryMs ?? 0) + clock.actionMs + clock.cooldownMs;
    if (clock.castMs >= slot.castingTotalMs - 1e-7) slot.castingMs = 0;
    return;
  }
  const waiting = clock.actionMs + clock.cooldownMs > 1e-7;
  let idle = false;
  // 動作與冷卻走完後，周圍沒有敵人就不開始詠唱（剛選完技能也一樣）。讀條一旦開始，結束就出手並進冷卻。
  if (!slot.isBasic && !slot.retrying && !clock.retryMs && spec.type !== SkillType.Buff
    && clock.castMs >= slot.castingTotalMs - 1e-7 && !host.findNearestEnemy(castCheckReach(slot, spec, host))) {
    if (!waiting) {
      slot.castingMs = 0;
      slot.cooldownMs = 0;
      return;
    }
    // 一個步長跨過冷卻終點時，餘量不能偷跑進詠唱條：此步只走到冷卻終點。
    dtMs = Math.min(dtMs, clock.actionMs + clock.cooldownMs);
    idle = true;
  }
  const rest = advanceExpeditionClock(clock, dtMs);
  // 詠唱條剛開始跑的那一步播放起手聲，與舊版 beginCast 一致。
  if (rest < 0 && waiting && !slot.isBasic && !slot.retrying && clock.castMs > 0
    && clock.actionMs + clock.cooldownMs <= 1e-7) {
    host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.35), 2);
  }
  if (rest >= 0) {
    slot.retrying = false;
    // 詠唱開始時已固定的落點優先，與畫面上的範圍圈一致。
    const stored = slot.groundCast;
    slot.groundCast = undefined;
    const area = stored ? stored.area : readCastingArea(slot, spec, host);
    if (area === null) slot.retrying = true;
    else releaseSkill(slot, spec, host, area ? { origin: { x: host.playerX, y: host.playerY }, area } : undefined);
    if (slot.retrying) clock.retryMs = 150;
    if (rest > 0) advanceExpeditionClock(clock, rest);
  }
  slot.castingMs = idle && clock.actionMs + clock.cooldownMs <= 1e-7 ? 0 : activeCastMs(clock);
  // 詠唱開始當下就固定範圍，讓範圍提示從第一格詠唱就顯示。
  if (slot.castingMs > 0 && !slot.isBasic && slot.groundCast === undefined) {
    const area = readCastingArea(slot, spec, host);
    if (area) slot.groundCast = { origin: { x: host.playerX, y: host.playerY }, area };
  } else if (slot.castingMs <= 0) slot.groundCast = undefined;
  slot.cooldownMs = (clock.retryMs ?? 0) + clock.actionMs + clock.cooldownMs;
}
