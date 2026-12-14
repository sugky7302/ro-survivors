import { ADVANCED_SKILLS } from './advanced-skills.catalog';
import { castAdvancedSkill } from './advanced-casts';
import { lookupCast, lookupSecondJobCast } from './casts/registry';
import { getSkillProgram } from './skill-programs.catalog';
import { executeSkillAtoms } from './skill-atom-executor';
import { elementBoltTargetDelay, findBoltFallback, findNearestBoltReplacement } from './skill-bolt-targets';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import { SKILL_REGISTRY } from './skill-registry.catalog';
import { deityScale, MAGE_DEITY } from './deity-values.constants';
import { skillBurstCount, skillPrimaryCount } from './skill-tooltip-stats';
import { skillLevelValue } from './skill-level-curve.rules';
import { SkillTag, SkillType } from './skill.constants';
import type { ActiveSkillSpec } from './skill-specs.schema';
import type { SkillModDelta } from './skill-upgrade-values';
import { ZERO_DAMAGE_SKILL_IDS } from '../combat/battle-constants';
import {
  COLD_BOLT_CAST_SOUNDS,
  COLD_BOLT_CAST_VOLUME,
  ELEMENT_BOLT_FLIGHT_MS,
  ELEMENT_BOLT_SKILLS,
  FIRE_BOLT_CAST_SOUNDS,
  skillCastVolume,
  skillHitVolume,
  SOUL_STRIKE_FLIGHT_MS,
  thunderstormImpactSound,
} from './battle-skill-audio';
import { computeSkillPower } from '../combat/damage-pipeline';
import { queryTalentExt } from '../characters/stats/compute-battle-stats';
import { applyDeityStatusInRadius, bounceCartRevolution, endDeityScatter, scheduleJudex } from './skill-deity-effects';
import { findClusterSpot, type ClusterSpot } from '../combat/cluster-targeting';
import { executeSecondJobSkill } from './second-job-casts';
import {
  createDamageNumberSeries,
  type RuntimeSkillSlot,
  type SkillExecutionHost,
  type SkillGroundCast,
  type SkillTargetRef,
} from './skill-execution-host';
import { computeEffectiveSkillMod, mergeSkillHitFlags, effectiveProjectileCounts, getEffectVal } from './skill-modifiers';
import { usesMarketCry, scaledSkillArea, planSkillArea, planSkillZone, skillZoneCenter } from './skill-area-plans';
import { executeDedicatedSkill } from './dedicated-skill-casts';
import { executeArrowShower, executeDoubleStrafe, chainLightning } from './skill-projectile-casts';

/** Conduit 的位元依火、水、風排列，對齊原作 Zh 和 wk。 */
/** 原作 Frost Diver 的冰柱在出手 550 ms 後判定命中。 */
const FROST_DIVER_FLIGHT_MS = 550;

/** 原作 kt.delay 的秘法射擊飛行時間。 */
const ARCANE_SHOT_FLIGHT_MS = 180;

/** 原作 kt.delay 的神聖之光落點延遲。 */
const HOLY_LIGHT_IMPACT_MS = 100;

/** 原作 Kt 當下結算近戰傷害。用短暫的固定時間分開出手與命中回饋。 */
const MELEE_HIT_FEEDBACK_MS = 100;

/** 原作 kt 在同一目標上發射多支元素箭的間距。 */
const ELEMENT_BOLT_BURST_GAP_MS = 100;

/** 雷暴 STR 在第 12 格（60 fps）首次觸地。 */
const THUNDERSTORM_FIRST_HIT_MS = 200;

/** 原作 kt 在飛行期間尋找替代目標的範圍。 */
const ELEMENT_BOLT_FALLBACK_RANGE = 180;

/** 原作 kt 的雷擊落點可選擇 450 世界單位內的備援目標。 */
const ELEMENT_BOLT_IMPACT_FALLBACK_RANGE = 450;

/** 將條件傷害與治療效果放在實際事件邊界。延後發動的事件共用當次施放的數值。 */
function withForgeSkillEvents(
  host: SkillExecutionHost, spec: ActiveSkillSpec, eff: ReturnType<typeof computeEffectiveSkillMod>,
  slot: RuntimeSkillSlot, up?: SkillModDelta,
): SkillExecutionHost {
  if (!eff.forge) return host;
  const healing = eff.forge.healing;
  const damageFor = (id: string, element: string, damage: number): number => {
    if (id !== spec.id || element === spec.element || eff.dmgFactor === 0) return damage;
    const actual = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, up, element);
    return damage * actual.dmgFactor / eff.dmgFactor;
  };
  return {
    ...host,
    healPlayer: (amount) => host.healPlayer(amount * healing),
    dealDirectDamage: (event) => host.dealDirectDamage(event.finalDamage ? event : {
      ...event, rawDamage: damageFor(event.skillId, event.element, event.rawDamage),
    }),
    spawnProjectile: (event) => host.spawnProjectile({
      ...event, rawDamage: damageFor(event.skillId, event.element, event.rawDamage),
    }),
    spawnZone: (event) => host.spawnZone({
      ...event,
      rawDamagePerTick: damageFor(event.skillId, event.element, event.rawDamagePerTick),
      healPerTick: event.healPerTick === undefined ? undefined : event.healPerTick * healing,
    }),
  };
}

/** 原作 kt 從出手特效到命中判定的時間。 */
const DELAYED_MULTI_SKILLS: Readonly<Partial<Record<string, number>>> = {
  holy_light: HOLY_LIGHT_IMPACT_MS,
  earth_spike: 200,
};

/** 按本局程式版本釋放技能。未遷移的技能沿用既有執行路徑。 */
export function executeActiveSkill(
  slot: RuntimeSkillSlot,
  host: SkillExecutionHost,
  aimOverride?: { readonly x: number; readonly y: number },
  targetOverride?: SkillTargetRef,
  groundCast?: SkillGroundCast,
): boolean {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (!spec) return false;
  const handler = lookupCast(spec.id);
  if (handler?.onPlayerHit) return false;

  const reg = SKILL_REGISTRY[slot.id];
  if (reg?.lowHpThreshold && host.playerHp > host.playerMaxHp * reg.lowHpThreshold) {
    return false;
  }

  const baseValue = (key: string): number | undefined => skillLevelValue(spec.id, key, 1);
  const deityRank = host.deityRank?.(spec.id) ?? 0;
  const upgrades = host.sharedSkillUpgrades?.(slot);
  const upAtCast = upgrades?.up ?? slot.mods;
  const modifiers = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, upAtCast);
  const effective = (spec.type === 'single' || spec.aspects.includes('targets')) &&
    (host.readBuff?.('targets') ?? 0) > 0
    ? { ...modifiers, targetsBonus: modifiers.targetsBonus + 1 } : modifiers;
  host = withForgeSkillEvents(host, spec, effective, slot, upAtCast);
  const marketCry = usesMarketCry(slot, spec) ? host.readBuff?.('marketCry') ?? 0 : 0;
  const eff = marketCry > 0 ? {
    ...effective,
    dmgFactor: effective.dmgFactor * (1 + marketCry),
    countBonus: effective.countBonus + 1,
  } : effective;
  // 原作 dmg 為 0 的技能（冰凍術、挑釁、治療、輔助區域等）本體不造成傷害；
  // 二轉技能等原作有傷害、只是資料省略 dmgBase 者仍沿用 14 點基礎傷害。
  const zeroDamage = host.zeroDamageSkillRules !== false && ZERO_DAMAGE_SKILL_IDS.has(spec.id);
  const baseDmg = spec.dmgBase > 0 ? spec.dmgBase : zeroDamage ? 0 : 14;
  const rawDamage = baseDmg * eff.dmgFactor;
  const hitFlags = mergeSkillHitFlags(spec.hit, host.derived.skillHitMods[spec.id]);

  const advanced = ADVANCED_SKILLS.get(spec.id);
  if (advanced) {
    return castAdvancedSkill(advanced, slot, host, eff, hitFlags, groundCast, () => {
      // 抄襲只借用普通傷害技，排除進階技能以防遞迴，不消耗被複製技能的冷卻。
      const source = host.ownedSkills?.find(other => !other.isBasic && !ADVANCED_SKILLS.has(other.id) &&
        (ACTIVE_SKILL_SPECS[other.id]?.dmgBase ?? 0) > 0);
      if (!source) return false;
      const boost = 0.65 * (1 + (host.stats.skillMods[slot.id]?.dmg ?? 0) + slot.mods.dmg);
      return executeActiveSkill(source, {
        ...host,
        dealDirectDamage: hit => host.dealDirectDamage({ ...hit, rawDamage: hit.rawDamage * boost }),
        spawnProjectile: shot => host.spawnProjectile({ ...shot, rawDamage: shot.rawDamage * boost }),
        spawnZone: zone => host.spawnZone({ ...zone, rawDamagePerTick: zone.rawDamagePerTick * boost }),
      });
    });
  }

  if (lookupSecondJobCast(spec.id)) {
    if (!host.secondJobSkillRules) return false;
    const radius = scaledSkillArea(spec.radius ?? 0, host, eff.areaFactor);
    return executeSecondJobSkill(spec, host, slot, rawDamage, hitFlags, radius, eff.durationFactor, groundCast);
  }

  const impacts = host.skillAtoms;
  const program = impacts && getSkillProgram(spec.id, host.skillAtomsRules ?? 1);
  const multiTargetBonus = host.multiTargetRules ? eff.targetsBonus : 0;
  if (program && impacts) {
    const reach = directSkillReach(spec, host, baseValue('range') ?? spec.range, eff.reachFactor);
    const counts = spec.type === SkillType.Projectile ? effectiveProjectileCounts(spec, host.stats, eff) : undefined;
    const volleys = spec.type === SkillType.Aoe ? baseValue('volleys') : undefined;
    return executeSkillAtoms(program, {
      spec, slot, host, impacts, rawDamage, targetOverride, deityRank,
      hitFlags: spec.type === SkillType.Single
        ? mergeSkillHitFlags(hitFlags, undefined, { knock: hitFlags.knock ?? 40 }) : hitFlags,
      area: spec.type === SkillType.Aoe && volleys === undefined
        ? planSkillArea(spec, host, eff, deityRank, groundCast?.area) : undefined,
      coneVolleys: volleys === undefined ? 0 : Math.max(1, volleys + eff.countBonus),
      areaFactor: eff.areaFactor, durationFactor: eff.durationFactor, damageFactor: eff.dmgFactor,
      countBonus: eff.countBonus, multiTargetBonus, burst: skillBurstCount(spec, eff.effectRank),
      reach,
      direct: spec.type === SkillType.Single ? {
        targets: skillPrimaryCount(spec, eff.targetsBonus + eff.countBonus), reach,
        conePct: reg?.conePct ?? 0,
        splashRadius: (baseValue('splash') ?? reg?.slamRadius ?? spec.splash ?? 0) * host.stats.areaMult * eff.areaFactor,
        splashPct: spec.splashPct ?? 0.6,
        feedbackDelayMs: !slot.isBasic && spec.tags.includes(SkillTag.Melee) ? MELEE_HIT_FEEDBACK_MS : 0,
      } : undefined,
      orbit: spec.type === SkillType.Orbit ? {
        count: skillPrimaryCount(spec, eff.countBonus),
        radius: (baseValue('radius') ?? spec.radius ?? 90) * host.stats.areaMult * eff.areaFactor,
        hitRadius: 32 * host.stats.areaMult * eff.areaFactor,
        durationMs: Math.round((baseValue('duration') ?? spec.duration ?? 8) * 1000 * eff.durationFactor),
        tickMs: Math.max(200, Math.round((spec.tick ?? 0.45) * 1000)),
        speed: (spec.speed ?? 2.8) * (1 + eff.speedBonus),
      } : undefined,
      projectile: counts && {
        host, impacts, spec, isBasic: slot.isBasic, rawDamage, hitFlags, aimOverride, reach,
        radius: baseValue('radius') ?? spec.radius, basePierce: baseValue('pierce') ?? spec.pierce ?? 0,
        pierceBonus: eff.pierceBonus, targetsBonus: eff.targetsBonus, speedBonus: eff.speedBonus,
        durationFactor: eff.durationFactor, areaFactor: eff.areaFactor, nativeCount: counts.native,
        totalCount: counts.total, staggerMs: reg?.stagger ? Math.round(reg.stagger * 1000) : 0,
      },
      blessingDamage: getEffectVal(spec, 'dmg', eff.effectRank, 0.12),
      blessHaste: queryTalentExt(host.derived, 'blessHaste'),
    });
  }

  // 1. 先執行專屬技能處理器（覆蓋所有 custom onFire 與含特殊 ie() 規則之技能）
  const dedicated = executeDedicatedSkill(spec, eff, rawDamage, hitFlags, host, upgrades?.rank ?? slot.level, groundCast);
  if (dedicated !== null) {
    if (dedicated) {
      host.emitSkillCast(spec.id, host.facingX, host.facingY, !slot.isBasic);
    }
    return dedicated;
  }

  const referenceRange = baseValue('range');
  const range = referenceRange ?? spec.range;
  const radius = baseValue('radius') ?? spec.radius;
  const duration = baseValue('duration') ?? spec.duration;
  const rules = handler?.standardRules;

  // 2. 標準 8 種原型管線（支援 cone、slam、stagger、zoneSlow、danceReach、fervorCharges 等完整細節）
  const cast: StandardCast = {
    slot, host, spec, aimOverride, targetOverride, groundCast, handler, reg, baseValue,
    deityRank, eff, rawDamage, hitFlags, multiTargetBonus, range, radius, duration, rules,
  };
  switch (spec.type) {
    case SkillType.Buff: return castBuff(cast);

    case SkillType.Single: return castSingle(cast);

    case SkillType.Aoe: return castAoe(cast);

    case SkillType.Control: return castControl(cast);

    case SkillType.Projectile: return castProjectile(cast);

    case SkillType.Multi: return castMulti(cast);

    case SkillType.Zone: return castZone(cast);

    case SkillType.Orbit: return castOrbit(cast);
  }
}

/** 單體、投射物與多目標的詠唱前檢查和實際選取共用射程。 */
export function directSkillReach(
  spec: ActiveSkillSpec, host: SkillExecutionHost, range: number | undefined, reachFactor: number,
): number {
  if (spec.type === SkillType.Single) {
    return (range ?? (spec.tags.includes(SkillTag.Melee) ? 130 : 320)) * host.stats.reachMult * reachFactor;
  }
  return (range ?? 420) * reachFactor;
}

/** 共用施放時已結算的數值，避免各原型重讀增益或重算傷害。 */
interface StandardCast {
  readonly slot: RuntimeSkillSlot;
  readonly host: SkillExecutionHost;
  readonly spec: ActiveSkillSpec;
  readonly aimOverride?: { readonly x: number; readonly y: number };
  readonly targetOverride?: SkillTargetRef;
  readonly groundCast?: SkillGroundCast;
  readonly handler: ReturnType<typeof lookupCast>;
  readonly reg: (typeof SKILL_REGISTRY)[string];
  readonly baseValue: (key: string) => number | undefined;
  readonly deityRank: number;
  readonly eff: ReturnType<typeof computeEffectiveSkillMod>;
  readonly rawDamage: number;
  readonly hitFlags: ReturnType<typeof mergeSkillHitFlags>;
  readonly multiTargetBonus: number;
  readonly range?: number;
  readonly radius?: number;
  readonly duration?: number;
  readonly rules: NonNullable<ReturnType<typeof lookupCast>>['standardRules'];
}

/** 套用增益並發出施放事件，回傳是否成功施放。 */
function castBuff({
  host, spec, eff,
}: StandardCast): boolean {
  const firstEff = spec.effects?.[0];
  const dur = Math.round(10000 * eff.durationFactor);
  if (firstEff) {
    const val = getEffectVal(spec, firstEff.key, eff.effectRank, 0.15);
    host.applyBuff(firstEff.key === 'dmg' ? 'damage' : firstEff.key, val, dur);
  } else {
    host.applyBuff('damage', 0.15, dur);
  }
  host.emitFx(host.playerX, host.playerY, 65, `fx_${spec.id}`, 500);
  host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
  return true;
}

/** 處理單體鎖定與追加目標，回傳是否成功施放。 */
function castSingle({
  slot, host, spec, handler, reg, baseValue, deityRank, eff, rawDamage, hitFlags, range, radius, rules,
}: StandardCast): boolean {
  const reach = directSkillReach(spec, host, range, eff.reachFactor);
  const targetCount = skillPrimaryCount(spec, eff.targetsBonus + eff.countBonus);
  // 秘法射擊以優先層級決定中心候選，同層沿用敵群評分與質心。
  let targets: SkillTargetRef[];
  let clusterSpot: ClusterSpot | null = null;
  if (spec.target === 'cluster') {
    const clusterR = 140 * host.stats.areaMult * eff.areaFactor;
    clusterSpot = findClusterSpot({
      enemies: host.findEnemiesInRadius(host.playerX, host.playerY, reach)
        .filter((enemy) => Math.hypot(enemy.x - host.playerX, enemy.y - host.playerY) <= reach),
      playerX: host.playerX,
      playerY: host.playerY,
      radius: clusterR,
      rng: host.rng,
    });
    targets = clusterSpot ? [clusterSpot.target] : [];
  } else {
    targets = host.findNearestEnemies(targetCount, reach);
  }
  if (targets.length === 0) return false;

  if (spec.id === 'holy_smite' && deityRank > 0) {
    const fervor = getEffectVal(spec, 'fervor', eff.effectRank, 8) + queryTalentExt(host.derived, 'fervorCharges');
    host.applyBuff('fervor', 1, 60000, Math.round(fervor) + 2);
  }

  if (spec.id === 'holy_light') {
    const fervor = queryTalentExt(host.derived, 'fervorCharges');
    if (fervor > 0) host.applyBuff('fervor', 1, 10000, Math.round(fervor));
  }

  const primary = targets[0]!;
  // cluster 技能的落點是敵群質心，而非中心敵人的位置。
  const hitCenter = clusterSpot ? { x: clusterSpot.x, y: clusterSpot.y } : { x: primary.x, y: primary.y };
  const dx = primary.x - host.playerX;
  const dy = primary.y - host.playerY;
  const len = Math.hypot(dx, dy) || 1;
  // 第 1 級的凍結時間由技能效果與天賦決定。
  const frostDiver = spec.id === 'frost_diver';
  const freeze = frostDiver
    ? getEffectVal(spec, 'freeze', eff.effectRank, 2.25)
      + (host.derived.skillHitMods[spec.id]?.freeze ?? 0)
    : hitFlags.freeze;
  const singleFlags = mergeSkillHitFlags({ ...hitFlags, freeze }, undefined, { knock: hitFlags.knock ?? 40 });

  const slamFx = rules?.single?.slamFx;
  const slamFactor = slamFx ? Number(hitFlags['slam'] ?? 0) : 0;
  const splash = slamFactor > 0 ? reg?.slamRadius ?? 0
    : baseValue('splash') ?? reg?.slamRadius ?? spec.splash ?? 0;
  const splashRadius = splash * host.stats.areaMult * eff.areaFactor;
  const hitSet = new Set<number>(targets.map((t) => t.id));
  const feedbackDelayMs = !slot.isBasic && spec.tags.includes(SkillTag.Melee) ? MELEE_HIT_FEEDBACK_MS : 0;
  /** 近戰命中特效與延後的命中音效一同送出。 */
  const emitImpact = (x: number, y: number, radius: number, fx: string, durationMs: number): void => {
    const show = () => {
      host.emitFx(x, y, radius, fx, durationMs);
      if (fx === 'fx_mammonite' || fx === 'fx_holy_smite') {
        host.emitSfx('ef_hit2', skillHitVolume('ef_hit2'), 8);
      }
      if (fx === 'fx_mammonite') {
        host.scheduleAction(30, () => host.emitSfx('ef_coin2', skillHitVolume('ef_coin2', 1.4), 8));
      }
    };
    if (feedbackDelayMs > 0) host.scheduleAction(feedbackDelayMs, show);
    else show();
  };

  host.emitSkillCast(spec.id, dx / len, dy / len, !slot.isBasic);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
  if (spec.id === 'arcane_shot') {
    host.emitFx(host.playerX, host.playerY, 0, 'fx_arcane_shot_cast', ARCANE_SHOT_FLIGHT_MS, hitCenter);
  } else if (frostDiver) {
    for (const target of targets) {
      host.emitFx(host.playerX, host.playerY, 0, 'fx_frost_diver_trail', FROST_DIVER_FLIGHT_MS, target);
    }
  } else {
    handler?.onLaunch?.(host);
  }

  /** 依近戰或投射物的規則執行同一組直接命中。 */
  const strike = (): void => {
    for (const aim of targets) {
      const target = frostDiver && host.findEnemyById ? host.findEnemyById(aim.id) : aim;
      if (!target) continue;
      host.dealDirectDamage({
        targetId: target.id,
        rawDamage,
        skillId: spec.id,
        isBasic: slot.isBasic,
        element: spec.element,
        hitFlags: singleFlags,
        feedbackDelayMs,
        fromX: host.playerX,
        fromY: host.playerY,
      });
      const impact = frostDiver ? target : hitCenter;
      emitImpact(impact.x, impact.y, 44, `fx_${spec.id}`, frostDiver ? 1000 : 320);
      if (spec.id === 'arcane_shot' && target.id === primary.id) {
        const mark = deityRank > 0 ? 0.2 + 0.02 * (deityRank - 1) : 0;
        host.applyArcanePull?.(hitCenter, 140 * host.stats.areaMult * eff.areaFactor, mark, computeSkillPower(spec, host.derived));
      }
      if (frostDiver && deityRank > 0 && target.id === primary.id) {
        host.castFrostDiverBolt?.(target.id);
      }

      // 扇形揮擊（reg.conePct / reg.coneDeg）或震波重擊（reg.slamRadius）或濺射（spec.splash）
      if (reg?.conePct && reg.conePct > 0) {
        for (const extra of host.findEnemiesInRadius(host.playerX, host.playerY, reach)) {
          if (hitSet.has(extra.id)) continue;
          host.dealDirectDamage({
            targetId: extra.id,
            rawDamage: rawDamage * reg.conePct,
            skillId: spec.id,
            isBasic: slot.isBasic,
            element: spec.element,
            hitFlags: singleFlags,
            feedbackDelayMs,
            fromX: host.playerX,
            fromY: host.playerY,
          });
        }
      }
      if (splashRadius > 0) {
        const splashPct = slamFactor > 0 ? slamFactor : spec.splashPct ?? 0.6;
        if (slamFactor > 0 && slamFx) emitImpact(hitCenter.x, hitCenter.y, splashRadius, slamFx.key, slamFx.durationMs);
        for (const extra of host.findEnemiesInRadius(hitCenter.x, hitCenter.y, splashRadius)) {
          if (hitSet.has(extra.id)) continue;
          if (slamFactor > 0) hitSet.add(extra.id);
          host.dealDirectDamage({
            targetId: extra.id,
            rawDamage: rawDamage * splashPct,
            skillId: spec.id,
            isBasic: slot.isBasic,
            element: spec.element,
            hitFlags: singleFlags,
            feedbackDelayMs,
            fromX: hitCenter.x,
            fromY: hitCenter.y,
          });
        }
      }
    }
  };
  const impactDelayMs = frostDiver ? FROST_DIVER_FLIGHT_MS : spec.id === 'arcane_shot' ? ARCANE_SHOT_FLIGHT_MS : 0;
  if (impactDelayMs > 0) host.scheduleAction(impactDelayMs, strike);
  else strike();

  return true;
}

/** 依落點結算範圍攻擊，回傳是否成功施放。 */
function castAoe({
  slot, host, spec, groundCast, handler, baseValue, deityRank, eff, rawDamage, hitFlags, radius, rules,
}: StandardCast): boolean {
  const volleys = baseValue('volleys');
  if (volleys !== undefined) {
    const pulses = Math.max(1, volleys + eff.countBonus);
    return executeArrowShower(slot, spec, host, rawDamage, hitFlags, pulses, host.stats.areaMult * eff.areaFactor);
  }
  const plan = planSkillArea(spec, host, eff, deityRank, groundCast?.area);
  if (!plan) return false;
  const { x: centerX, y: centerY, waveBaseRadius, hits, scatterRadius, area, areaFactor, greaterFan } = plan;
  const scatterInterval = scatterRadius !== undefined ? spec.tick : undefined;
  const arrowRain = spec.id === 'arrow_rain';
  if (arrowRain) {
    // 原作 eW 在出手時顯示散布區與射向空中的箭。
    host.emitFx(centerX, centerY, waveBaseRadius + (scatterRadius ?? 0), 'fx_arrow_rain_circle', 1950,
      { x: host.playerX, y: host.playerY });
  }
  const thunderstorm = spec.id === 'thunderstorm';
  if (thunderstorm) {
    // soul_linker Cn 的 fxStart，在整組雷暴開始時播放一次 STR。
    host.emitFx(centerX, centerY, waveBaseRadius, 'fx_thunderstorm', 1000);
    if (!spec.sound) host.emitSfx('magician_thunderstorm', skillCastVolume('magician_thunderstorm', 0.45), 2);
  }
  const bouncingCart = spec.id === 'cart_revolution' && deityRank > 0;
  const zenyRain = spec.id === 'zeny_rain';
  const zenyAdvance = zenyRain && deityRank > 0;
  const zenyHits = new Set<number>();
  const hitDelayMs = zenyRain ? 550 : Math.round((scatterInterval ?? spec.burstGap ?? 0.25) * 1000);
  let firstHitMs = scatterInterval === undefined ? 0 : Math.round((spec.burstGap ?? 0) * 1000);
  if (arrowRain) firstHitMs = 550;
  if (thunderstorm) firstHitMs = THUNDERSTORM_FIRST_HIT_MS;
  if (spec.id === 'fire_pillar') {
    host.emitFx(centerX, centerY, waveBaseRadius, 'fx_fire_pillar_cast', 1100);
  }
  if (spec.id === 'cart_revolution') {
    firstHitMs = Math.round(400 / Math.max(0.01, 1 + eff.speedBonus));
  } else if (spec.id === 'poison_bomb' || spec.id === 'fire_arrow') {
    firstHitMs = Math.round((spec.burstGap ?? 0) * 1000);
  }
  if (handler?.areaVisualMs || ['poison_bomb', 'cart_revolution', 'fire_arrow'].includes(spec.id)) {
    const visualMs = handler?.areaVisualMs?.(firstHitMs) ?? firstHitMs;
    host.emitFx(host.playerX, host.playerY, waveBaseRadius, `fx_${spec.id}_cast`, visualMs, { x: centerX, y: centerY });
  }
  if (zenyRain) {
    firstHitMs = 300;
    host.emitFx(centerX, centerY, waveBaseRadius, zenyAdvance ? 'fx_zeny_advance' : 'fx_zeny_rain_cast',
      firstHitMs + hits * hitDelayMs);
  }
  const numberSeries = hits > 1 || bouncingCart
    ? createDamageNumberSeries(host, firstHitMs + Math.max((hits - 1) * hitDelayMs, bouncingCart ? 600 : 0))
    : undefined;
  rules?.area?.emitStart?.(host, { x: centerX, y: centerY, radius: waveBaseRadius }, (hits - 1) * hitDelayMs, deityRank);

  /** 在落點結算。落點音效按波播放，與落點範圍內的目標數量無關。 */
  const applyWave = (waveIdx: number): void => {
    let waveX = centerX;
    let waveY = centerY;
    if (area !== undefined) {
      const angle = host.rng() * Math.PI * 2;
      const distance = Math.sqrt(host.rng()) * area * areaFactor;
      waveX += Math.cos(angle) * distance;
      waveY += Math.sin(angle) * distance * 0.7;
    }
    const waveRadius = waveBaseRadius * (1 + (spec.grow ?? 0) * waveIdx);
    const enemies = host.findEnemiesInRadius(waveX, waveY, waveRadius);
    if (thunderstorm && enemies.length > 0) {
      const { sound, volume, limit } = thunderstormImpactSound(waveIdx);
      host.emitSfx(sound, volume, limit);
    }
    const impactSound = arrowRain ? 'hit_arrow'
      : zenyRain ? 'ef_coin'
      : spec.id === 'poison_bomb' ? 'ef_venomsplasher'
      : spec.id === 'cart_revolution' ? 'ef_magnumbreak' : undefined;
    if (impactSound) host.emitSfx(impactSound, skillHitVolume(impactSound), 3);
    if (!thunderstorm && !rules?.area?.hideWaveFx) {
      host.emitFx(waveX, waveY, waveRadius, zenyAdvance ? 'fx_zeny_advance_pulse' : `fx_${spec.id}`, 450);
    }
    const waveDmg = rawDamage * (waveIdx === 0 ? 1 : spec.repeatHit ?? 1) * (greaterFan ? 1.3 : 1);
    for (const e of enemies) {
      host.dealDirectDamage({
        targetId: e.id,
        rawDamage: waveDmg,
        ...(numberSeries && { numberSeries }),
        skillId: spec.id,
        isBasic: slot.isBasic,
        element: spec.element,
        hitFlags: zenyAdvance && !zenyHits.has(e.id) ? { ...hitFlags, stun: 1.2 } : hitFlags,
        fromX: waveX,
        fromY: waveY,
      });
      if (zenyAdvance) zenyHits.add(e.id);
    }
    if (bouncingCart && waveIdx === 0) {
      bounceCartRevolution(host, { x: waveX, y: waveY, radius: waveBaseRadius,
        skillId: spec.id, rawDamage, element: spec.element, numberSeries }, new Set(enemies.map((enemy) => enemy.id)));
    }
  };

  for (let i = 0; i < hits; i++) {
    const delay = firstHitMs + hitDelayMs * i;
    // 即使首波為零延遲，也交給下一次排程更新。
    host.scheduleAction(delay, () => applyWave(i));
  }

  if (deityRank > 0 && spec.id === 'sand_attack') {
    // P9 @3000593：前方 0.6 倍距離，範圍是攻擊距離的一半。
    const target = host.findNearestEnemy(waveBaseRadius);
    const angle = target ? Math.atan2(target.y - centerY, target.x - centerX)
      : Math.atan2(host.facingY, host.facingX);
    const x = centerX + Math.cos(angle) * waveBaseRadius * 0.6;
    const y = centerY + Math.sin(angle) * waveBaseRadius * 0.6;
    host.emitFx(x, y, waveBaseRadius * 0.5, 'fx_sandstorm', 3000);
    for (let i = 1; i <= 7; i++) {
      host.scheduleAction(i * 400, () => {
        applyDeityStatusInRadius(host, x, y, waveBaseRadius * 0.5, spec.id, { blind: 1.5, slow: 0.5, slowTime: 3 });
      });
    }
  }
  if (deityRank > 0 && spec.id === 'poison_bomb') {
    // D9 @3003710：落地 0.45 秒，毒霧每半秒作用，持續四秒。
    const poisonDps = 11 * getEffectVal(spec, 'poison', eff.effectRank, 1) * host.derived.powerMelee;
    host.scheduleAction(450, () => host.emitFx(centerX, centerY, waveBaseRadius, 'fx_toxic_cloud', 4000));
    for (let i = 1; i <= 8; i++) {
      host.scheduleAction(450 + i * 500, () => {
        applyDeityStatusInRadius(host, centerX, centerY, waveBaseRadius, spec.id, { poisonDps, slow: 0.5, slowTime: 0.6 });
      });
    }
  }
  if (deityRank > 0 && area !== undefined) {
    endDeityScatter(host, {
      x: centerX, y: centerY, radius: area * areaFactor, skillId: spec.id,
      rawDamage, element: spec.element, hitFlags,
    }, spec.radius ?? waveBaseRadius, hits, firstHitMs + hitDelayMs * hits, deityRank);
  }
  host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
  return true;
}

/** 套用控場效果，回傳是否成功施放。 */
function castControl({
  host, spec, groundCast, deityRank, eff, rawDamage, hitFlags, radius, rules,
}: StandardCast): boolean {
  const { x, y } = groundCast?.area ?? { x: host.playerX, y: host.playerY };
  const controlRadius = scaledSkillArea(radius ?? 200, host, eff.areaFactor);
  const targets = host.findEnemiesInRadius(x, y, controlRadius);
  if (targets.length === 0) return false;

  const silentium = spec.id === 'decrease_agi' && deityRank > 0
    ? 0.15 + 0.02 * (deityRank - 1)
    : 0;
  const slowTime = getEffectVal(spec, 'slow', eff.effectRank, hitFlags.slowTime ?? 3);
  /** 固定本次控場的效果等級，供逐擊及收尾使用。 */
  const effectValue = (key: string, fallback: number): number => getEffectVal(spec, key, eff.effectRank, fallback);
  const controlFlags = mergeSkillHitFlags(
    hitFlags,
    rules?.control?.hitFlags?.(effectValue),
    silentium > 0 ? { weak: silentium, weakTime: slowTime, mark: silentium, markTime: slowTime } : undefined,
  );

  for (const e of targets) {
    host.dealDirectDamage({
      targetId: e.id,
      rawDamage: spec.dmgBase > 0 ? rawDamage : 1,
      skillId: spec.id,
      isBasic: false,
      element: spec.element,
      hitFlags: silentium > 0 ? { ...controlFlags, slow: 0.5, slowTime } : controlFlags,
      fromX: x,
      fromY: y,
    });
    rules?.control?.emitHit?.(host, e);
  }

  rules?.control?.finish?.(host, controlRadius, targets.length, deityRank, effectValue);
  host.emitFx(x, y, controlRadius, `fx_${spec.id}`, 500);
  host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
  return true;
}

/** 建立投射物及發射排程，回傳是否成功施放。 */
function castProjectile({
  slot, host, spec, aimOverride, targetOverride, reg, baseValue, deityRank, eff, rawDamage, hitFlags, range, radius, rules,
}: StandardCast): boolean {
  const reach = directSkillReach(spec, host, range, eff.reachFactor);
  if (spec.id === 'double_strafe') {
    return executeDoubleStrafe(host, slot, spec, eff, reach, rawDamage, hitFlags, deityRank, targetOverride);
  }
  const formation = rules?.projectileFormation;
  const shieldRing = formation?.ringWithDeity === true && deityRank > 0;
  const target = host.findNearestEnemy(reach);
  if (!target && !aimOverride && !shieldRing) return false;

  // 原作 `Gt.fire`：目標數＝同時瞄準的不同敵人數（`Hr`／`nearestEnemies`），
  // 每個目標各發 `count` 枚投射物；敵人不足時只瞄準現有的數量。
  // 舊續玩與舊塔樓重播沒有旗標，維持單一瞄準方向。
  const multiTarget = host.projectileTargetsRules === true ? Math.max(1, 1 + eff.targetsBonus) : 1;
  const aimTargets: readonly (SkillTargetRef | undefined)[] = aimOverride
    ? [undefined]
    : multiTarget > 1
      ? (host.findNearestEnemies(multiTarget, reach) as SkillTargetRef[])
      : [target ?? undefined];
  if (aimTargets.length === 0 && !shieldRing) return false;
  const dirX = aimOverride ? aimOverride.x : target ? target.x - host.playerX : host.aimX;
  const dirY = aimOverride ? aimOverride.y : target ? target.y - host.playerY : host.aimY;
  const baseAngle = Math.atan2(dirY, dirX);

  const projectileCounts = effectiveProjectileCounts(spec, host.stats, eff);
  const totalCount = projectileCounts.total;
  // 原作 `Gt`：每枚投射物都是完整傷害，不因目標數變多而平分。
  const damagePerProjectile = rawDamage * (projectileCounts.native / totalCount);
  const spread = spec.spread ?? (totalCount > 1 ? 0.16 : 0);
  const speed = (spec.speed ?? 480) * host.stats.projSpeedMult * (1 + eff.speedBonus);
  const lifeSec = (spec.life ?? Math.max(0.45, reach / Math.max(120, speed))) * eff.durationFactor;
  const projectileRadius = (radius ?? 18) * host.stats.areaMult * eff.areaFactor;
  const basePierce = baseValue('pierce') ?? spec.pierce ?? 0;
  const extraPierce = host.rng() < host.stats.pierceChance + eff.pierceBonus + (host.readBuff?.('trueSightPierce') ?? 0) ? 1 : 0;
  const projectileCount = shieldRing ? totalCount * Math.max(1, 1 + eff.targetsBonus) : totalCount;
  const staggerMs = reg?.stagger ? Math.round(reg.stagger * 1000) : 0;
  if (formation) host.emitSkillCast(spec.id, Math.cos(baseAngle), Math.sin(baseAngle), !slot.isBasic);

  // 原作對每個選中的敵人各發 `count` 枚；敵人不足時只有現有目標。
  const volleyAngles = shieldRing
    ? [null]
    : aimTargets.length > 0
      ? aimTargets.map((entry) => entry ? Math.atan2(entry.y - host.playerY, entry.x - host.playerX) : baseAngle)
      : [baseAngle];
  let fired = 0;
  for (const volleyAngle of volleyAngles) {
    for (let i = 0; i < projectileCount; i++, fired++) {
      const offset = totalCount === 1 ? 0 : (i - (totalCount - 1) / 2) * spread;
      const angle = volleyAngle === null ? fired / projectileCount * Math.PI * 2 : volleyAngle + offset;
      if (formation) {
        host.emitFx(host.playerX, host.playerY, projectileRadius, formation.fx, formation.windupMs,
          { x: host.playerX + Math.cos(angle) * formation.previewOffset, y: host.playerY + Math.sin(angle) * formation.previewOffset });
      }
      const launch = (): void => {
        const start = { x: host.playerX, y: host.playerY };
        const origin = formation ? host.readPlayerPosition?.() ?? start : start;
        host.spawnProjectile({
          skillId: spec.id,
          isBasic: slot.isBasic,
          x: origin.x + (formation ? formation.launchOffset * Math.cos(angle) : 0),
          y: origin.y + (formation ? formation.launchOffset * Math.sin(angle) : 0),
          ...(formation && { leadShield: i === 0 }),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: projectileRadius,
          ttlMs: Math.round(lifeSec * 1000),
          // 原作：穿透只看貫穿機率與技能本身的 pierce，與目標數無關。
          // 舊續玩與舊重播沒有 projectileTargetsRules，仍把目標數算進穿透，
          // 否則同種子重播的命中序列會改變。
          pierce: basePierce + extraPierce + (host.projectileTargetsRules === true ? 0 : eff.targetsBonus),
          rawDamage: damagePerProjectile,
          ...(i >= projectileCounts.native && !shieldRing && { hitContext: { suppressEquipmentProcs: true } }),
          element: spec.element,
          fx: `fx_${spec.id}`,
          hitFlags,
        });
        if (formation && spec.sound) {
          host.emitSfx(spec.sound, skillCastVolume(spec.sound, formation.soundRelativeVolume), formation.soundLimit);
        }
      };
      const delay = (formation?.windupMs ?? 0) + (shieldRing ? 0 : i * staggerMs);
      if (delay <= 0) launch();
      else host.scheduleAction(delay, launch);
    }
  }

  if (!formation) {
    host.emitSkillCast(spec.id, Math.cos(baseAngle), Math.sin(baseAngle), !slot.isBasic);
    if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.4));
  }
  return true;
}

/** 排程多段攻擊與命中效果，回傳是否成功施放。 */
function castMulti({
  slot, host, spec, targetOverride, handler, deityRank, eff, rawDamage, hitFlags, multiTargetBonus, range, radius,
}: StandardCast): boolean {
  const reach = directSkillReach(spec, host, range, eff.reachFactor);
  // 聖靈召喚神祇「靈魂充能」：取目標數時一併帶入充能，並在同一施放清空（原作 bonusTargets(fire)）。
  const soulCharge = spec.id === 'soul_strike' && host.deityCombatRules !== false && host.takeSoulCharge
    ? host.takeSoulCharge() : 0;
  const totalTargets = skillPrimaryCount(spec, eff.countBonus + multiTargetBonus) + soulCharge;
  const burst = skillBurstCount(spec, eff.effectRank);
  const pool = targetOverride ? [targetOverride] : spec.target === 'random'
    ? host.findRandomEnemies(totalTargets, reach)
    : host.findNearestEnemies(totalTargets, reach);
  if (pool.length === 0) return false;

  const isElementBolt = ELEMENT_BOLT_SKILLS.has(spec.id);
  const originalBoltRules = isElementBolt && host.deadTargetMultiHitRules;
  const tracked = originalBoltRules ? pool.map((target) => host.trackEnemy?.(target.id)) : [];
  const holyLight = spec.id === 'holy_light';
  const delayMs = handler?.flightMs ?? DELAYED_MULTI_SKILLS[spec.id];
  const flightMs = isElementBolt ? ELEMENT_BOLT_FLIGHT_MS
    : spec.id === 'soul_strike' ? SOUL_STRIKE_FLIGHT_MS : delayMs ?? 0;
  // 原作 kt 以每個已選目標的段序號安排出手。神聖之光保留既有目標排程。
  const groupedFlight = flightMs > 0 && !holyLight;
  const gapMs = isElementBolt ? ELEMENT_BOLT_BURST_GAP_MS : Math.round((spec.burstGap ?? 0.15) * 1000);
  const first = pool[0]!;
  const dx = first.x - host.playerX;
  const dy = first.y - host.playerY;
  const len = Math.hypot(dx, dy) || 1;

  const fireBolt = spec.id === 'firebolt';
  const coldBolt = spec.id === 'coldbolt';
  const lightningBolt = spec.id === 'lightning';
  // 雷擊術神祇的跳擊比例；舊續玩與舊重播不啟用。
  const chainFlag = hitFlags['chain'];
  const chainFraction = lightningBolt && host.deityCombatRules !== false && typeof chainFlag === 'number'
    ? chainFlag : 0;
  const castIndex = slot.casts;
  // 有獨立目標數加成時，敵人不足不把餘下的目標數轉成追加命中。
  const eachSelectedTarget = groupedFlight || targetOverride || multiTargetBonus !== 0;
  const strikeCount = (eachSelectedTarget ? pool.length : totalTargets) * burst;
  const lastTarget = pool[pool.length - 1]!;
  const lastImpactMs = flightMs + (groupedFlight ? (burst - 1) * gapMs : (strikeCount - 1) * gapMs)
    + (isElementBolt ? elementBoltTargetDelay(castIndex, lastTarget.id, pool.length - 1, pool.length) : 0);
  const numberSeries = burst > 1 || strikeCount > pool.length
    ? createDamageNumberSeries(host, lastImpactMs)
    : undefined;

  host.emitSkillCast(spec.id, dx / len, dy / len, true);
  // 原作雷擊聲在落地播放。新版把它當作出手聲，命中仍播放撞擊變體。
  if (spec.sound && !fireBolt && !coldBolt) {
    if (lightningBolt) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.4), 3);
    else host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
  }
  for (let i = 0; i < strikeCount; i++) {
    const targetIndex = Math.floor(i / burst) % pool.length;
    const target = pool[targetIndex]!;
    /** 先播放這一發的飛行或落下動畫，等抵達才結算。 */
    const strike = (): void => {
      const launchTarget = flightMs > 0 && host.findEnemyById ? host.findEnemyById(target.id) : target;
      let aim = launchTarget ?? undefined;
      if (originalBoltRules) {
        const point = launchTarget ?? tracked[targetIndex]?.() ?? target;
        if (!launchTarget || (point.incomingBoltDamage ?? 0) >= point.hp) {
          aim = findNearestBoltReplacement(host, point, ELEMENT_BOLT_FALLBACK_RANGE, true)
            ?? (i % burst === 0 ? point : undefined);
        }
      } else if (!aim && isElementBolt) {
        aim = findBoltFallback(host, target, ELEMENT_BOLT_FALLBACK_RANGE, reach, host.playerX, host.playerY);
      }
      if (!aim) return;
      const releaseBolt = originalBoltRules ? host.reserveBoltDamage?.(aim.id, rawDamage * 0.9) : undefined;
      if (fireBolt) {
        // 依施放與發射序號輪替，避免消耗戰鬥亂數。
        const variant = (castIndex + i) % FIRE_BOLT_CAST_SOUNDS.length;
        host.emitSfx(FIRE_BOLT_CAST_SOUNDS[variant]!, skillCastVolume(FIRE_BOLT_CAST_SOUNDS[variant]!, 0.35), 4);
      } else if (coldBolt) {
        // 照原作每發輪替三種冰箭出手聲，不消耗戰鬥亂數。
        const variant = (castIndex + i) % COLD_BOLT_CAST_SOUNDS.length;
        host.emitSfx(
          COLD_BOLT_CAST_SOUNDS[variant]!,
          skillCastVolume(COLD_BOLT_CAST_SOUNDS[variant]!, COLD_BOLT_CAST_VOLUME),
          4,
        );
      }
      if (flightMs > 0) {
        const launchFx = lightningBolt ? 'fx_lightning_cloud'
          : holyLight || handler?.flightMs ? `fx_${spec.id}_cast` : `fx_${spec.id}`;
        host.emitFx(aim.x, aim.y, holyLight ? (spec.splash ?? 80) : 40, launchFx, flightMs);
      }

      /** 落點使用仍可命中的目標。元素箭可在抵達時改打落點附近的活敵。 */
      const impact = (): void => {
        releaseBolt?.();
        const current = flightMs > 0 && host.findEnemyById ? host.findEnemyById(aim.id) : aim;
        let hit = current ?? undefined;
        if (!hit && originalBoltRules) {
          hit = findNearestBoltReplacement(host, aim, ELEMENT_BOLT_IMPACT_FALLBACK_RANGE, false);
        } else if (!hit && lightningBolt) {
          hit = findBoltFallback(host, aim, ELEMENT_BOLT_IMPACT_FALLBACK_RANGE, reach, host.playerX, host.playerY);
        }
        if (!hit) return;
        if (lightningBolt) host.emitFx(hit.x, hit.y, 40, 'fx_lightning', 300);
        host.dealDirectDamage({
          targetId: hit.id,
          rawDamage,
          ...(numberSeries && { numberSeries }),
          skillId: spec.id,
          isBasic: false,
          element: spec.element,
          hitFlags,
          fromX: host.playerX,
          fromY: host.playerY,
        });
        // 雷擊術神祇「連鎖閃電」：主雷命中後向附近敵人跳擊，跳擊不再觸發連鎖。
        if (lightningBolt && chainFraction > 0) {
          chainLightning(host, {
            from: { x: hit.x, y: hit.y },
            rawDamage,
            element: spec.element,
            skillId: spec.id,
            hitFlags,
            fraction: chainFraction,
            visited: new Set([hit.id]),
          });
        }
        if (flightMs === 0 || holyLight || handler?.impactFx) host.emitFx(hit.x, hit.y, 40, `fx_${spec.id}`, 300);
        if (spec.id === 'holy_light' && deityRank > 0) {
          scheduleJudex(host, {
            x: hit.x, y: hit.y, radius: (spec.splash ?? 80) * host.stats.areaMult * eff.areaFactor,
            skillId: spec.id, rawDamage, element: spec.element,
          }, deityRank);
        }
      };
      if (flightMs > 0) host.scheduleAction(flightMs, impact);
      else impact();
    };
    const targetDelay = isElementBolt ? elementBoltTargetDelay(castIndex, target.id, targetIndex, pool.length) : 0;
    const delay = targetDelay + (groupedFlight ? i % burst : i) * gapMs;
    if (delay <= 0) strike();
    else host.scheduleAction(delay, strike);
  }

  return true;
}

/** 建立持續區域，回傳是否成功施放。 */
function castZone({
  host, spec, groundCast, reg, deityRank, eff, rawDamage, hitFlags, radius, duration,
}: StandardCast): boolean {
  const zone = planSkillZone(spec, host, eff, groundCast?.area);
  if (!zone) return false;
  const { target, radius: zoneRadius, zoneCount } = zone;
  const durationMs = Math.round((duration ?? 6) * 1000 * eff.durationFactor);
  const tickMs = Math.max(200, Math.round((spec.tick ?? 0.5) * 1000));
  const zoneFlags = mergeSkillHitFlags(hitFlags, reg?.zoneSlow ? { slow: 0.25, slowTime: 1 } : undefined);

  for (let i = 0; i < zoneCount; i++) {
    const point = skillZoneCenter(spec.id, host, target, zoneRadius, zoneCount, i, groundCast?.origin);
    host.spawnZone({
      skillId: spec.id,
      kind: spec.id === 'fire_wall' ? 'wall' : 'ground',
      x: point.x,
      y: point.y,
      radius: zoneRadius,
      ttlMs: durationMs,
      tickMs,
      rawDamagePerTick: rawDamage,
      element: spec.element,
      fx: `fx_${spec.id}`,
      hitFlags: zoneFlags,
      wallSpin: spec.id === 'fire_wall' && deityRank > 0
        ? { x: target.x, y: target.y, speed: Math.PI / 4 }
        : undefined,
    });
  }

  host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
  return true;
}

/** 建立環繞效果，回傳是否成功施放。 */
function castOrbit({
  host, spec, deityRank, eff, rawDamage, hitFlags, radius, duration,
}: StandardCast): boolean {
  const isSight = spec.id === 'sight';
  const orbCount = skillPrimaryCount(spec, eff.countBonus);
  const orbitRadius = (radius ?? 90) * host.stats.areaMult * eff.areaFactor;
  const durationMs = Math.round((duration ?? 8) * 1000 * eff.durationFactor);
  const tickMs = Math.max(200, Math.round((spec.tick ?? 0.45) * 1000));
  const orbitSpeed = (spec.speed ?? 2.8) * (1 + eff.speedBonus);

  for (let i = 0; i < orbCount; i++) {
    const angle = (i / orbCount) * Math.PI * 2;
    host.spawnZone({
      skillId: spec.id,
      kind: 'orbit',
      x: host.playerX + Math.cos(angle) * orbitRadius,
      y: host.playerY + Math.sin(angle) * orbitRadius,
      radius: 32 * host.stats.areaMult * eff.areaFactor,
      ttlMs: durationMs,
      tickMs,
      rawDamagePerTick: rawDamage,
      element: spec.element,
      fx: `fx_${spec.id}`,
      hitFlags,
      orbitAngle: angle,
      orbitRadius,
      orbitSpeed,
      sightPulse: isSight && deityRank > 0
        ? { radius: MAGE_DEITY.sightPulseRadiusMeters * 60 * host.stats.areaMult, damage: rawDamage * deityScale('sight', deityRank) }
        : undefined,
    });
  }

  host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
  if (spec.sound) {
    host.emitSfx(spec.sound, skillCastVolume(spec.sound, isSight ? 0.35 : 0.45), isSight ? 2 : undefined);
  }
  return true;
}
