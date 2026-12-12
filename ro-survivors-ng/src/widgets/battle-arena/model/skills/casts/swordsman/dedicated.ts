import { createDamageNumberSeries, type LineageDedicatedCastInput } from '../../skill-execution-host';

/** 增加減傷，並在神祇啟用時依最大生命提供防護。 */
export function castEndure(
  { host, ie, durMs, deityRank, effectValue, castVolume }: LineageDedicatedCastInput,
): boolean {
  if (host.findEnemiesInRadius(host.playerX, host.playerY, 240).length === 0) return false;
  const val = Math.min(0.5, effectValue('reduction', 0.24));
  const secs = 8 + ie('endureSecs');
  host.applyBuff('reduction', val, durMs(secs));
  if (deityRank > 0) {
    // @2972995：Bastion 容量取最大生命的 20%，每階追加 5 個百分點。
    host.raiseBastion?.(host.playerMaxHp * (0.2 + 0.05 * (deityRank - 1)), durMs(secs));
  }
  const healPct = ie('endureHeal');
  if (healPct > 0) host.healPlayer(host.playerMaxHp * healPct);
  host.emitFx(host.playerX, host.playerY, 70, 'fx_endure', 600);
  host.emitSfx('ef_endure', castVolume('ef_endure'));
  return true;
}

/** 在生命低於門檻時啟動回復。 */
export function castHpRecovery(
  { host, durMs, deityRank, effectValue, castVolume }: LineageDedicatedCastInput,
): boolean {
  if (host.playerHp >= host.playerMaxHp * (deityRank > 0 ? 0.8 : 0.85)) return false;
  const pctPerSec = effectValue('heal', 0.01);
  const duration = durMs(deityRank > 0 ? 10 : 8);
  host.applyBuff('regen', host.playerMaxHp * pctPerSec, duration);
  if (deityRank > 0) host.plantYggdrasil?.(duration);
  host.emitFx(host.playerX, host.playerY, 60, 'fx_heal', 700);
  host.emitSfx('heal', castVolume('heal', 0.4));
  return true;
}

/** 在附近有敵人時啟動限時格擋。 */
export function castAutoGuard(
  { host, ie, durMs, effectValue, castVolume }: LineageDedicatedCastInput,
): boolean {
  if (host.findEnemiesInRadius(host.playerX, host.playerY, 260).length === 0) return false;
  const block = effectValue('block', 0.25) + ie('guardCap');
  host.applyBuff('autoguard', Math.min(0.85, block), durMs(12));
  host.emitFx(host.playerX, host.playerY, 64, 'fx_auto_guard', 900);
  host.emitSfx('ef_endure', castVolume('ef_endure'));
  return true;
}

/** 對仍可命中的主目標結算兩次擊打，並將命中歸入同一群組。 */
export function castBowlingBash(
  { spec, eff, hitFlags, host, castVolume, mergeHitFlags }: LineageDedicatedCastInput,
): boolean {
  const reach = 140 * host.stats.reachMult * eff.reachFactor;
  const target = host.findNearestEnemy(reach);
  if (!target) return false;
  const dmg = 28 * eff.dmgFactor;
  const splashR = 110 * host.stats.areaMult * eff.areaFactor;
  const numberSeries = createDamageNumberSeries(host, 100);
  /** 只在主目標仍可命中時播放揮擊和命中聲。 */
  const strike = (): void => {
    const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
    if (!current || current.dead) return;
    host.emitSfx('ef_bash', castVolume('ef_bash'));
    host.dealDirectDamage({
      targetId: target.id,
      rawDamage: dmg,
      numberSeries,
      skillId: spec.id,
      isBasic: false,
      element: 'neutral',
      hitFlags: mergeHitFlags(hitFlags, { knock: 200, sound: 'ef_hit2' }),
      fromX: host.playerX,
      fromY: host.playerY,
    });
    for (const other of host.findEnemiesInRadius(target.x, target.y, splashR)) {
      if (other.id === target.id) continue;
      host.dealDirectDamage({
        targetId: other.id,
        rawDamage: dmg * 0.65,
        numberSeries,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags: mergeHitFlags(hitFlags, { knock: 200 }),
        fromX: target.x,
        fromY: target.y,
      });
    }
  };
  host.scheduleAction(0, strike);
  host.scheduleAction(100, strike);
  host.emitFx(target.x, target.y, splashR, 'fx_bowling_bash', 400);
  return true;
}

/** 在射程內有敵人時啟動加速及暴擊增益。 */
export function castSpearQuicken(
  { host, ie, durMs, effectValue, castVolume }: LineageDedicatedCastInput,
): boolean {
  if (!host.findNearestEnemy(450)) return false;
  const dur = durMs(10);
  const haste = effectValue('haste', 25);
  host.applyBuff('haste', haste, dur);
  host.applyBuff('crit', 0.04 + ie('quickenCrit'), dur);
  host.applyBuff('quicken', 1, dur);
  host.emitFx(host.playerX, host.playerY, 64, 'fx_spear_quicken', 600);
  host.emitSfx('ac_concentration', castVolume('ac_concentration'));
  return true;
}

/** 以已鎖定的位置結算生命消耗及範圍命中。 */
export function castGrandCross(
  { spec, eff, rawDamage, hitFlags, host, ie, areaX, areaY, castVolume, mergeHitFlags }: LineageDedicatedCastInput,
): boolean {
  const radius = (spec.radius ?? 160) * host.stats.areaMult * eff.areaFactor;
  const enemies = host.findEnemiesInRadius(areaX, areaY, radius);
  if (enemies.length === 0) return false;
  const hpCostPct = Math.max(0, 0.15 - ie('gcCost'));
  if (hpCostPct > 0 && host.consumeSelfHp) {
    host.consumeSelfHp(Math.round(host.playerHp * hpCostPct));
  }
  const gcHeal = ie('gcHeal');
  if (gcHeal > 0) host.healPlayer(host.playerMaxHp * gcHeal);
  for (const e of enemies) {
    host.dealDirectDamage({
      targetId: e.id,
      rawDamage,
      skillId: spec.id,
      isBasic: false,
      element: 'holy',
      hitFlags: mergeHitFlags(hitFlags, { knock: 90 }),
      fromX: areaX,
      fromY: areaY,
    });
  }
  host.emitFx(areaX, areaY, radius, 'str_cross', 500);
  host.emitSfx('ef_signum', castVolume('ef_signum'));
  return true;
}

/** 從原有優先序鎖定目標，依距離計算延遲命中。 */
export function castChargeAttack(
  { spec, eff, hitFlags, host, ie, effectValue, castVolume, mergeHitFlags, strongestTarget }: LineageDedicatedCastInput,
): boolean {
  const reach = 360 * host.stats.reachMult * eff.reachFactor;
  const target = strongestTarget(reach);
  if (!target) return false;
  const dist = Math.hypot(target.x - host.playerX, target.y - host.playerY);
  const distBonus = 1 + Math.min(1, dist / Math.max(1, reach));
  const stun = effectValue('stun', 0.8);
  host.scheduleAction(200, () => {
    const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
    if (!current || current.dead) return;
    host.dealDirectDamage({
      targetId: target.id,
      rawDamage: 26 * eff.dmgFactor * distBonus,
      skillId: spec.id,
      isBasic: false,
      element: 'neutral',
      hitFlags: mergeHitFlags(hitFlags, { stun, knock: 140, sound: 'ef_hit2' }),
      fromX: host.playerX,
      fromY: host.playerY,
    });
  });
  const pathPct = ie('chargePath');
  if (pathPct > 0) {
    const midX = (host.playerX + target.x) / 2;
    const midY = (host.playerY + target.y) / 2;
    for (const other of host.findEnemiesInRadius(midX, midY, Math.max(70, dist / 2))) {
      if (other.id === target.id) continue;
      host.dealDirectDamage({
        targetId: other.id,
        rawDamage: 26 * eff.dmgFactor * pathPct,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags: { knock: 90 },
        fromX: host.playerX,
        fromY: host.playerY,
      });
    }
  }
  host.emitFx(target.x, target.y, 70, 'fx_charge_attack', 400);
  host.emitSfx('ef_bash', castVolume('ef_bash'));
  return true;
}

/** 選定盾擊落點並依場上順序結算範圍命中。 */
export function castShieldCharge(
  { spec, eff, hitFlags, host, effectValue, castVolume, mergeHitFlags }: LineageDedicatedCastInput,
): boolean {
  const target = host.findNearestEnemy(360);
  if (!target) return false;
  const radius = 85 * host.stats.areaMult * eff.areaFactor;
  const stunChance = effectValue('stun', 0.3);
  for (const e of host.findEnemiesInRadius(target.x, target.y, radius)) {
    host.dealDirectDamage({
      targetId: e.id,
      rawDamage: 24 * eff.dmgFactor,
      skillId: spec.id,
      isBasic: false,
      element: 'neutral',
      hitFlags: mergeHitFlags(hitFlags, { stun: 1.2, stunChance, knock: 240 }),
      fromX: host.playerX,
      fromY: host.playerY,
    });
  }
  host.emitFx(target.x, target.y, radius, 'fx_shield_charge', 400);
  host.emitSfx('ef_shieldpress', castVolume('ef_shieldpress'));
  return true;
}
