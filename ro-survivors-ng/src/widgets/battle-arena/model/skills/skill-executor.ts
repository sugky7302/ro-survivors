import { BASIC_ATTACK_CAP_MS, rollOverflow } from '@entities/character';
import {
  ACTIVE_SKILL_SPECS,
  skillLevelValue,
  SkillTag,
  SkillType,
  type ActiveSkillSpec,
  type SkillHitFlags,
} from '@entities/skill';
import { DOUBLE_CAST_ECHO_DELAY_SEC, castTimeSeconds } from '../battle-constants';
import { skillCastVolume } from '../battle-skill-audio';
import {
  type RuntimeSkillSlot,
  type SkillExecutionHost,
  type SkillGroundCast,
  type SkillHitContext,
  type SkillTargetRef,
} from './skill-execution-host';
import {
  computeEffectiveSkillMod,
  skillBaseCastTime,
  readAttackSpeed,
  canEcho,
  computeSkillCooldownMs,
} from './skill-modifiers';
import { executeActiveSkill, directSkillReach } from './active-skill-casts';
import { readCastingArea, usesMarketCry } from './skill-area-plans';
export type { RuntimeSkillSlot, SkillExecutionHost, SkillTargetRef } from './skill-execution-host';
export { getSkillCountUnit } from '@entities/skill';
export { getActiveSkillSpec, isPassiveSkill, createRuntimeSkillSlot, toPublicSkillSlot } from './skill-slots';
export {
  sharedSkillUpgrades,
  computeEffectiveSkillMod,
  computeSkillCooldownMs,
  basicAttackOverflowForStats,
  skillTooltipStats,
} from './skill-modifiers';
export { getSkillCountCardsRemaining, getSkillAspectRemaining, rollSkillUpgrade, applySkillUpgrade } from './skill-upgrades';
export { executeActiveSkill } from './active-skill-casts';

/** 原作 nk.onPlayerHit：回擊攻擊者，再打擊玩家周圍的其他敵人。 */
export function counterPlayerHit(slot: RuntimeSkillSlot, attacker: SkillTargetRef, host: SkillExecutionHost): void {
  if (slot.id !== 'counter_kick' || slot.cooldownMs > 0) return;
  const spec = ACTIVE_SKILL_SPECS[slot.id]!;
  const eff = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode);
  const radius = (spec.radius ?? 90) * host.stats.areaMult * eff.areaFactor;
  const rawDamage = spec.dmgBase * eff.dmgFactor;
  startSkillCooldown(slot, spec, host);
  host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
  host.emitFx(host.playerX, host.playerY, radius, 'fx_counter_kick', 450);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound));

  const hit = (target: SkillTargetRef, damage: number, hitFlags: SkillHitFlags): void => {
    host.dealDirectDamage({
      targetId: target.id,
      rawDamage: damage,
      skillId: spec.id,
      isBasic: false,
      element: spec.element,
      hitFlags,
      fromX: host.playerX,
      fromY: host.playerY,
    });
  };
  hit(attacker, rawDamage * 1.5, { knock: 260, ...spec.hit });
  for (const enemy of host.findEnemiesInRadius(host.playerX, host.playerY, radius)) {
    if (enemy.id !== attacker.id) hit(enemy, rawDamage, { knock: 180 });
  }
}

/**
 * 推進單一技能槽位計時（含冷卻、詠唱、雙重施法回音與 ha.cast 鉤子回調）。
 * 對齊 bundle `Weapon.step(dt, game)` 與 `Weapon.release`。
 */
export function tickSkillSlot(
  slot: RuntimeSkillSlot,
  dtMs: number,
  host: SkillExecutionHost,
): void {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (!spec) return;
  if (spec.id === 'counter_kick') {
    slot.cooldownMs = Math.max(0, slot.cooldownMs - dtMs);
    return;
  }

  if (slot.echoes?.length) tickSkillEchoes(slot, dtMs, host);
  if (slot.echoDelayMs > 0) {
    slot.echoDelayMs -= dtMs;
    if (slot.echoDelayMs <= 0) {
      slot.echoDelayMs = 0;
      const groundCast = slot.echoGroundCast;
      slot.echoGroundCast = undefined;
      executeActiveSkill(slot, host, { x: slot.echoAimX, y: slot.echoAimY }, undefined, groundCast);
    }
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

  // 冷卻以原始普攻間隔記帳。星火只在有效的步進增加進度，頻率仍受普攻上限限制。
  const rate = slot.isBasic && host.buffs.basicAttackRate
    ? Math.max(1, Math.min(host.buffs.basicAttackRate, slot.maxCooldownMs / BASIC_ATTACK_CAP_MS)) : 1;
  slot.cooldownMs -= dtMs * rate;
  const atAttackCap = host.overflowRules && slot.isBasic && (rate > 1
    ? slot.maxCooldownMs <= BASIC_ATTACK_CAP_MS * rate : slot.maxCooldownMs === BASIC_ATTACK_CAP_MS);
  if (slot.cooldownMs > (atAttackCap ? 1e-6 : 0)) return;

  const castSec = castTimeSeconds(skillBaseCastTime(spec), spec.castKind, host.stats.dex, host.stats.castHaste);
  if (castSec > 0.02) {
    const range = castCheckReach(slot, spec, host);
    if (spec.type !== SkillType.Buff && !host.findNearestEnemy(range)) {
      slot.cooldownMs = 150;
      return;
    }
    const area = readCastingArea(slot, spec, host);
    if (area === null) {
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
  const fired = executeActiveSkill(slot, castHost, undefined, undefined, groundCast);
  if (!fired) {
    slot.cooldownMs = 150;
    return;
  }

  slot.casts += 1;
  host.onSkillCastComplete?.(spec.id);

  startSkillCooldown(slot, spec, host, attack);

  if (usesMarketCry(slot, spec)) host.spendBuff?.('marketCry');

  if (!canEcho(spec)) return;
  const windWalk = !slot.isBasic && host.spendBuff?.('windWalk');
  const chance = host.stats.doubleChance;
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
    const remainingMs = copyIndex * DOUBLE_CAST_ECHO_DELAY_SEC * 1000;
    echoes.push({ remainingMs, aimX: host.aimX, aimY: host.aimY, groundCast, copyIndex });
  }
  echoes.sort((a, b) => a.remainingMs - b.remainingMs);
}

/** 到期的回音直接執行技能，不重新啟動冷卻或排回音。 */
function tickSkillEchoes(slot: RuntimeSkillSlot, dtMs: number, host: SkillExecutionHost): void {
  const echoes = slot.echoes!;
  for (const echo of echoes) echo.remainingMs -= dtMs;
  while (echoes[0] && echoes[0].remainingMs <= 1e-6) {
    const { aimX, aimY, groundCast, copyIndex } = echoes.shift()!;
    const echoHost = copyIndex === 1
      ? { ...host, consumeSelfHp: undefined }
      : withSkillHitContext(host, { extraEcho: true });
    executeActiveSkill(slot, echoHost, { x: aimX, y: aimY }, undefined, groundCast);
  }
}

/** 保留發動時的倍率和來源，即使命中發生在之後的模擬步。 */
function withSkillHitContext(host: SkillExecutionHost, hitContext: SkillHitContext): SkillExecutionHost {
  return {
    ...host,
    skillHitContext: { ...host.skillHitContext, ...hitContext },
    ...(hitContext.extraEcho && {
      consumeSelfHp: undefined, freeDeityCast: undefined, castFrostDiverBolt: undefined,
    }),
    dealDirectDamage: (hit) => host.dealDirectDamage({
      ...hit, ...((hitContext.extraEcho || (hit.isBasic && !hit.part)) && { hitContext }),
    }),
    spawnProjectile: (projectile) => host.spawnProjectile({
      ...projectile, ...((hitContext.extraEcho || projectile.isBasic) && { hitContext: { ...projectile.hitContext, ...hitContext } }),
    }),
    spawnZone: (zone) => host.spawnZone({ ...zone, ...(hitContext.extraEcho && { hitContext }) }),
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
  slot.cooldownMs = cdMs + (attack?.capped ? Math.min(0, slot.cooldownMs) : 0);
}
