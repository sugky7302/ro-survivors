import {
  SKILL_REGISTRY,
  skillLevelValue,
  skillPrimaryCount,
  SkillTag,
  SkillType,
  type ActiveSkillSpec,
} from '@entities/skill';
import type { BattleCastVisual } from '../battle-state';
import { queryTalentExt } from '../player/player-init';
import { type RuntimeSkillSlot, type SkillExecutionHost, type SkillGroundCast } from './skill-execution-host';
import { computeEffectiveSkillMod } from './skill-modifiers';

/** 依技能和施放方向計算區域中心。 */
export function skillZoneCenter(
  skillId: string,
  host: SkillExecutionHost,
  target: SkillGroundCast['origin'],
  radius: number,
  count: number,
  index: number,
  origin = { x: host.playerX, y: host.playerY },
): SkillGroundCast['origin'] {
  const facing = Math.atan2(target.y - origin.y, target.x - origin.x);
  switch (skillId) {
    case 'fire_wall': {
      // 原作 jf：火牆沿施放方向的垂直線排列。
      const offset = (index - (count - 1) / 2) * 61.2 * host.stats.areaMult;
      return { x: target.x - Math.sin(facing) * offset, y: target.y + Math.cos(facing) * offset * 0.75 };
    }
    case 'caltrops': {
      if (index === 0) return target;
      const gap = radius * 34 / 28;
      const distance = Math.max(gap, (count - 1) * gap / (Math.PI * 2));
      const angle = facing + (index - 1) / (count - 1) * Math.PI * 2;
      return { x: target.x + Math.cos(angle) * distance, y: target.y + Math.sin(angle) * distance * 0.75 };
    }
    default: {
      const angle = index / count * Math.PI * 2;
      const distance = count === 1 ? 0 : radius * 0.65;
      return { x: target.x + Math.cos(angle) * distance, y: target.y + Math.sin(angle) * distance };
    }
  }
}

/** 放大技能基礎範圍，供區域判定與詠唱提示共同使用。 */
export function scaledSkillArea(baseRadius: number, host: SkillExecutionHost, areaFactor: number): number {
  return baseRadius * host.stats.areaMult * areaFactor;
}

/** 取得持續區域的中心與各格範圍。目標選取沿用技能釋放規則。 */
export function planSkillZone(
  spec: ActiveSkillSpec, host: SkillExecutionHost, eff: ReturnType<typeof computeEffectiveSkillMod>,
  center?: SkillGroundCast['origin'],
) {
  const range = skillLevelValue(spec.id, 'range', 1) ?? spec.range ?? 340;
  const target = center ?? host.findNearestEnemy(range * eff.reachFactor);
  if (!target) return null;
  const baseRadius = skillLevelValue(spec.id, 'radius', 1) ?? spec.radius ?? 95;
  const radius = scaledSkillArea(baseRadius, host, eff.areaFactor);
  const zoneCount = skillPrimaryCount(spec, eff.countBonus);
  return { target, radius, zoneCount };
}

/** 取得範圍攻擊的中心、單次命中半徑及隨機散布上限。 */
export function planSkillArea(
  spec: ActiveSkillSpec, host: SkillExecutionHost, eff: ReturnType<typeof computeEffectiveSkillMod>,
  deityRank: number, center?: SkillGroundCast['origin'],
) {
  const referenceRange = skillLevelValue(spec.id, 'range', 1);
  const range = referenceRange ?? spec.range;
  const radius = skillLevelValue(spec.id, 'radius', 1) ?? spec.radius;
  const splash = skillLevelValue(spec.id, 'splash', 1);
  const area = skillLevelValue(spec.id, 'area', 1);
  let baseRadius = splash ?? referenceRange ?? radius ?? 145;
  if (spec.id === 'sword_dance' && queryTalentExt(host.derived, 'danceReach') > 0) {
    baseRadius = Math.max(baseRadius, 145 * host.stats.reachMult);
  }
  const areaFactor = host.stats.areaMult * eff.areaFactor;
  const greaterFan = spec.id === 'fan_of_knives' && deityRank > 0;
  const waveBaseRadius = referenceRange === undefined
    ? baseRadius * areaFactor * (greaterFan ? 1.35 : 1)
    : baseRadius * host.stats.reachMult * eff.reachFactor;
  const ranged = splash !== undefined || spec.tags.includes(SkillTag.RangedStrike) || spec.tags.includes(SkillTag.Ground);
  let x = center?.x ?? host.playerX;
  let y = center?.y ?? host.playerY;
  if (ranged) {
    const reach = (range ?? 360) * eff.reachFactor;
    const target = center ?? host.findNearestEnemy(reach * (spec.tags.includes(SkillTag.Melee) ? host.stats.reachMult : 1));
    if (!target) return null;
    x = target.x;
    y = target.y;
  } else if (SKILL_REGISTRY[spec.id]?.needEnemies !== false
    && host.findEnemiesInRadius(x, y, waveBaseRadius + 30).length === 0) {
    return null;
  }
  const ticks = skillLevelValue(spec.id, 'ticks', 1) ?? spec.ticks;
  const hits = Math.max(1, (ticks ?? 1) + (ticks === undefined ? 0 : eff.countBonus));
  const scatterRadius = area === undefined ? undefined : area * areaFactor;
  return { x, y, hits, waveBaseRadius, scatterRadius, area, areaFactor, greaterFan };
}

/** 取得本次詠唱的地面範圍。無有效落點時回傳 null，無地面範圍的技能回傳 undefined。 */
export function readCastingArea(
  slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost,
): BattleCastVisual['area'] | null {
  if (spec.type !== SkillType.Aoe && spec.type !== SkillType.Zone && spec.type !== SkillType.Control) return undefined;
  const effective = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, host.sharedSkillUpgrades?.(slot)?.up);
  const eff = usesMarketCry(slot, spec) && (host.readBuff?.('marketCry') ?? 0) > 0
    ? { ...effective, countBonus: effective.countBonus + 1 } : effective;
  const self = { x: host.playerX, y: host.playerY };
  switch (spec.id) {
    case 'grand_cross': return { ...self, radius: scaledSkillArea(spec.radius ?? 160, host, eff.areaFactor) };
    case 'volcano':
    case 'deluge': return host.findNearestEnemy(300) ? { ...self, radius: scaledSkillArea(140, host, eff.areaFactor) } : null;
    case 'signum_crucis': return { ...self, radius: scaledSkillArea(spec.radius ?? 140, host, eff.areaFactor) };
    case 'aqua_benedicta': {
      const target = host.findNearestEnemy(360);
      return target ? { x: target.x, y: target.y, radius: scaledSkillArea(spec.radius ?? 110, host, eff.areaFactor) } : null;
    }
  }
  if (spec.type === SkillType.Zone) {
    const zone = planSkillZone(spec, host, eff);
    if (!zone) return null;
    const { target, radius, zoneCount } = zone;
    let coverage = radius;
    for (let i = 0; i < zoneCount; i++) {
      const point = skillZoneCenter(spec.id, host, target, radius, zoneCount, i);
      coverage = Math.max(coverage, Math.hypot(point.x - target.x, point.y - target.y) + radius);
    }
    return { x: target.x, y: target.y, radius: coverage };
  }
  if (spec.type === SkillType.Control) {
    const radius = skillLevelValue(spec.id, 'radius', 1) ?? spec.radius ?? 200;
    return { ...self, radius: scaledSkillArea(radius, host, eff.areaFactor) };
  }
  const area = planSkillArea(spec, host, eff, host.deityRank?.(spec.id) ?? 0);
  if (!area) return null;
  return { x: area.x, y: area.y,
    radius: area.waveBaseRadius * (1 + Math.max(0, spec.grow ?? 0) * (area.hits - 1)) + (area.scatterRadius ?? 0) };
}

/** 判斷技能是否使用趁勢叫賣的特殊施放條件。 */
export function usesMarketCry(slot: RuntimeSkillSlot, spec: ActiveSkillSpec): boolean {
  return !slot.isBasic && spec.type !== SkillType.Buff && spec.type !== SkillType.Orbit && spec.id !== 'zeny_rain';
}
