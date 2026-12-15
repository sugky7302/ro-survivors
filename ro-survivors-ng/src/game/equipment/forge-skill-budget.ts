import { ForgeSkillEffectKind, type ForgeSkillEffect } from './forge-skill-effect';
import { getSkill } from '../skills/skills.rules';
import { getSkillCountUnit, SkillCountUnit } from '../skills/skill-count-unit';
import { SkillKind, SkillTag, SkillType } from '../skills/skill.constants';
import type { ActiveSkillSpec } from '../skills/skill-specs.schema';

/** 局內使用的裝備預算比例，上限以技能基準為單位。 */
export const FORGE_SKILL_CAPS = {
  damage: 0.35,
  combinedDamage: 2.5,
  area: 0.30,
  combinedArea: 1.8,
  cooldown: 0.20,
  combinedCooldown: 0.40,
  projectiles: 1,
  combinedProjectiles: 4,
  healing: 0.20,
} as const;

/** 元素條件必須比對命中事件的有效元素。 */
const ELEMENT_TAGS = new Set<string>([SkillTag.Fire, SkillTag.Water, SkillTag.Wind, SkillTag.Earth, SkillTag.Holy, 'dark', 'neutral', 'poison']);

/** 已檢查實際執行器與計數單位的增發技能。 */
const EXTRA_PROJECTILE_SKILLS = new Set(['arrow_repel', 'shuriken']);

/** 按技能規格的可調參數判斷，面積標籤或 Aoe 原型本身不足以得到資格。 */
export function canForgeAdjustRadius(spec: ActiveSkillSpec): boolean {
  return spec.aspects.includes('area');
}

/** 技能目錄將職業起始技能標為 Basic。戰鬥規格的武器普攻另外有 basic 標籤。 */
function isActiveCast(spec: ActiveSkillSpec): boolean {
  const kind = getSkill(spec.id)?.kind;
  return kind === SkillKind.Active || (kind === SkillKind.Basic && !spec.tags.includes('basic'));
}

/** 有基礎冷卻的主動技能才可套用技能冷卻詞條。 */
export function canForgeAdjustCooldown(spec: ActiveSkillSpec): boolean {
  return spec.cdBase > 0 && isActiveCast(spec);
}

/** 只允許在逐技能表內的實際主投射物計數上增發。 */
export function canForgeAddProjectile(spec: ActiveSkillSpec): boolean {
  return EXTRA_PROJECTILE_SKILLS.has(spec.id) && isActiveCast(spec) &&
    spec.type === SkillType.Projectile && spec.tags.includes(SkillTag.Projectile) &&
    getSkillCountUnit(spec.id) === SkillCountUnit.Projectile;
}

/** 先保留基準發數和局內卡片，再分配最多一個額外主投射物。 */
export function forgeProjectileCounts(base: number, cards: number, gear: number, cap = Infinity) {
  const native = Math.min(cards, Math.min(base + FORGE_SKILL_CAPS.combinedProjectiles, cap));
  const equipment = Math.max(0, Math.min(Math.floor(gear), FORGE_SKILL_CAPS.projectiles,
    Math.min(cap, base + FORGE_SKILL_CAPS.combinedProjectiles) - native));
  return { native, total: native + equipment };
}

/** 檢查混合效果的每項條件。元素標籤只採當次事件的屬性。 */
function matches(effect: ForgeSkillEffect, spec: ActiveSkillSpec, element: string): boolean {
  if (!Number.isFinite(effect.value) || effect.value <= 0 || (effect.requiresRadius && !canForgeAdjustRadius(spec))) return false;
  if (effect.stat === ForgeSkillEffectKind.Element) {
    if (effect.skill !== element || !ELEMENT_TAGS.has(element)) return false;
  } else if (effect.skill && effect.skill !== spec.id) {
    return false;
  }
  return effect.tags?.every((tag) => ELEMENT_TAGS.has(tag)
    ? tag === element : (spec.tags as readonly string[]).includes(tag)) ?? true;
}

/** 加總同類效果。所有條件同時成立時，每條只加一次。 */
export function forgeSkillEffects(effects: readonly ForgeSkillEffect[], spec: ActiveSkillSpec, element: string) {
  const sum = { damage: 0, area: 0, cd: 0, count: 0, healing: 0 };
  for (const effect of effects) {
    if (!matches(effect, spec, element)) continue;
    switch (effect.stat) {
      case ForgeSkillEffectKind.Element:
      case ForgeSkillEffectKind.ShapeDamage:
        sum.damage += effect.value;
        break;
      case ForgeSkillEffectKind.Summon:
        if (spec.tags.includes(SkillTag.Summon)) sum.damage += effect.value;
        break;
      case ForgeSkillEffectKind.Healing:
        if (spec.tags.includes(SkillTag.Healing)) sum.healing += effect.value;
        break;
      case ForgeSkillEffectKind.Area:
        if (canForgeAdjustRadius(spec)) sum.area += effect.value;
        break;
      case ForgeSkillEffectKind.Cooldown:
        if (canForgeAdjustCooldown(spec)) sum.cd += effect.value;
        break;
      case ForgeSkillEffectKind.Projectile:
        if (effect.skill && canForgeAddProjectile(spec)) sum.count += effect.value;
        break;
    }
  }
  return sum;
}

/** 天賦結算後為基準，裝備及局內卡片增量合併後再套上限。 */
export function forgeDamageFactor(talent: number, gear: number, cards: number): number {
  const base = Math.max(0, 1 + talent);
  return Math.min(base * FORGE_SKILL_CAPS.combinedDamage, base + Math.min(base * FORGE_SKILL_CAPS.damage, gear) + cards);
}
