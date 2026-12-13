import { SkillType } from './skill.constants';
import { SKILL_REGISTRY } from './skill-registry.catalog';
import type { ActiveSkillSpec } from './skill-specs.catalog';
import { getSkillCountUnit, SkillCountUnit } from './skill-count-unit';
import { skillLevelValue } from './skills.rules';

/** 尚未套用語系與單位格式的技能數值列。 */
export type SkillTooltipStat = { readonly labelKey: string } & (
  | { readonly textKey: string }
  | {
      readonly value: number;
      readonly format?: 'percent' | 'modifier' | 'seconds';
      readonly bonus?: number;
      readonly radiusMeters?: number;
      readonly capped?: boolean;
    }
);

/** 原作 kt.fire 以局內 rank 計算連擊。一般技能規格固定取第 1 級。 */
export function skillBurstCount(spec: ActiveSkillSpec, rank: number): number {
  switch (spec.id) {
    // 使用者要求三種箭術每升一級增加一發。施放與說明共用這個發數。
    case 'firebolt':
    case 'coldbolt':
    case 'lightning':
      return Math.max(1, rank);
    case 'soul_strike':
      return rank + 2;
    case 'earth_spike':
    case 'esma':
      return rank;
    default:
      return spec.burst ?? 1;
  }
}

/** 原作對各種技能計數單位使用不同標籤。 */
const COUNT_LABELS: Readonly<Record<SkillCountUnit, string>> = {
  objetivo: 'skill.tooltip.targets',
  proyectil: 'skill.tooltip.projectiles',
  pulso: 'skill.tooltip.pulses',
  andanada: 'skill.tooltip.volleys',
  celda: 'skill.tooltip.cells',
  orbe: 'skill.tooltip.orbs',
  flecha: 'skill.tooltip.projectiles',
  carga: 'skill.tooltip.charges',
};

/** 取得介面通用的技能計數標籤。 */
export function skillCountLabelKey(unit: SkillCountUnit): string {
  return COUNT_LABELS[unit];
}

/** 原作 Hs 的世界距離。 */
const WORLD_UNITS_PER_METER = 60;

/** 技能於戰鬥中套用後的數值修飾。靜態技能說明使用預設值。 */
interface SkillTooltipModifiers {
  readonly rank?: number;
  readonly count?: number;
  readonly countCapped?: boolean;
  readonly targets?: number;
  readonly area?: number;
  readonly areaCapped?: boolean;
  readonly reach?: number;
  readonly pierce?: number;
  readonly speed?: number;
  readonly duration?: number;
  readonly splashAreaFactor?: number;
}

/** 依技能原型計算一次施放的主要計數。使用第 1 級規格與累積加成。 */
export function skillPrimaryCount(spec: ActiveSkillSpec, bonus = 0): number {
  const count = skillLevelValue(spec.id, 'count', 1) ?? spec.count;
  const ticks = skillLevelValue(spec.id, 'ticks', 1) ?? spec.ticks;
  switch (spec.type) {
    case SkillType.Multi: return Math.max(1, (count ?? 3) + bonus * spec.countStep);
    case SkillType.Orbit: return Math.max(1, (count ?? 2) + bonus);
    case SkillType.Zone: {
      const cells = skillLevelValue(spec.id, 'cells', 1);
      return Math.max(1, cells === undefined ? Math.min(4, (count ?? 1) + bonus) : cells + bonus);
    }
    case SkillType.Aoe: return Math.max(1, (skillLevelValue(spec.id, 'volleys', 1) ?? ticks ?? count ?? 1) + bonus);
    default: return Math.max(1, (count ?? 1) + bonus);
  }
}

/** 組成技能共用數值列。使用各原型的單位與施放時的第 1 級基準。 */
export function skillTooltipStatsRows(spec: ActiveSkillSpec, mods: SkillTooltipModifiers = {}): SkillTooltipStat[] {
  const rows: SkillTooltipStat[] = [];
  const unit = spec.type === SkillType.Projectile ? SkillCountUnit.Projectile
    : spec.type === SkillType.Multi ? SkillCountUnit.Target : getSkillCountUnit(spec.id);
  const hasPrimaryCount = spec.type === SkillType.Multi || spec.type === SkillType.Projectile || spec.type === SkillType.Zone
    || spec.type === SkillType.Orbit || spec.aspects.includes('count') || spec.ticks !== undefined
    || (spec.type === SkillType.Single && (mods.targets ?? 0) > 0);
  if (hasPrimaryCount) {
    const base = skillPrimaryCount(spec);
    const extraTargets = spec.type === SkillType.Single || spec.type === SkillType.Multi ? mods.targets ?? 0 : 0;
    const total = skillPrimaryCount(spec, (mods.count ?? 0) + extraTargets);
    rows.push({ labelKey: COUNT_LABELS[unit], value: total, bonus: total - base, ...(mods.countCapped && { capped: true }) });
  }
  if (spec.type === SkillType.Multi && (spec.burst !== undefined || spec.isBolt)) {
    const base = skillBurstCount(spec, 1);
    const total = skillBurstCount(spec, Math.max(1, mods.rank ?? 1));
    rows.push({ labelKey: 'skill.tooltip.hitsPerTarget', value: total, bonus: total - base });
  }
  const targets = mods.targets ?? 0;
  if (spec.type !== SkillType.Single && spec.type !== SkillType.Multi && targets > 0) {
    rows.push({ labelKey: 'skill.tooltip.targets', value: 1 + targets, bonus: targets });
  }

  const pierce = skillLevelValue(spec.id, 'pierce', 1) ?? spec.pierce ?? 0;
  if (spec.type === SkillType.Projectile && pierce > 0) {
    rows.push(pierce >= 99
      ? { labelKey: 'skill.tooltip.pierce', textKey: 'skill.tooltip.pierceAll' }
      : { labelKey: 'skill.tooltip.pierce', value: pierce });
  }
  if (pierce < 99 && (spec.aspects.includes('pierce') || (mods.pierce ?? 0) > 0)) {
    rows.push({ labelKey: 'skill.tooltip.pierceChance', value: mods.pierce ?? 0, format: 'percent' });
  }

  for (const [aspect, label, value] of [
    ['area', 'skill.tooltip.area', mods.area ?? 0],
    ['reach', 'skill.tooltip.reach', mods.reach ?? 0],
    ['speed', spec.type === SkillType.Orbit ? 'skill.tooltip.orbitSpeed' : 'skill.tooltip.projectileSpeed', mods.speed ?? 0],
  ] as const) {
    if (spec.aspects.includes(aspect) || Math.abs(value) > 0.005) {
      rows.push({ labelKey: label, value, format: 'modifier', ...(aspect === 'area' && mods.areaCapped ? { capped: true } : {}) });
    }
  }

  const splashRadius = skillLevelValue(spec.id, 'splash', 1) ?? spec.splash;
  if (splashRadius !== undefined && splashRadius > 0) {
    rows.push({
      labelKey: 'skill.tooltip.splash',
      value: spec.splashPct ?? 0.6,
      format: 'percent',
      radiusMeters: splashRadius * (mods.splashAreaFactor ?? 1) / WORLD_UNITS_PER_METER,
    });
  }
  const cone = SKILL_REGISTRY[spec.id]?.conePct;
  if (cone !== undefined) rows.push({ labelKey: 'skill.tooltip.cone', value: cone, format: 'percent' });

  const duration = skillLevelValue(spec.id, 'duration', 1) ?? spec.duration;
  const bonus = mods.duration ?? 0;
  if (duration !== undefined) {
    rows.push({ labelKey: 'skill.tooltip.duration', value: duration * (1 + bonus), bonus, format: 'seconds' });
  } else if (spec.aspects.includes('duration') || Math.abs(bonus) > 0.005) {
    rows.push({ labelKey: 'skill.tooltip.duration', value: bonus, format: 'modifier' });
  }
  return rows;
}
