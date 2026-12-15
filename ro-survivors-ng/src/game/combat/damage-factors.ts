import { DEF_FORMULA_CONSTANT } from '../equipment/refine.catalog';
import { elementMultiplier } from '../monsters/combat-tables';
import type { SKILL_DIMENSIONS } from '../skills/expedition-skill';

/** 新設計的八種傷害元素。舊相剋表的 shadow 對應暗屬性。 */
export type DamageElement = (typeof SKILL_DIMENSIONS.element)[number];

/** 獨立增傷的唯一歸屬。每個來源在裝備異動時只分派一次。 */
export interface IndependentBonus {
  readonly group: 'refine' | 'mvp' | 'talent' | 'card';
  readonly bonus: number;
}

/** 配置異動時編譯同組加算、跨組乘算的倍率。 */
export function independentMultiplier(bonuses: readonly IndependentBonus[]): number {
  const groups = { refine: 0, mvp: 0, talent: 0, card: 0 };
  for (const effect of bonuses) groups[effect.group] += effect.bonus;
  return (1 + groups.refine) * (1 + groups.mvp) * (1 + groups.talent) * (1 + groups.card);
}

/** 防禦資料與攻擊元素分開。穿透採比例，僅削弱對應防禦。 */
export interface HitDefense {
  readonly def?: number;
  readonly mdef?: number;
  readonly element?: DamageElement;
  readonly elementLevel?: number;
  readonly resistances?: Partial<Record<DamageElement, number>>;
  readonly vulnerability?: number;
}

/** 技能或怪物招式提供的攻擊資訊。混合傷害必須明示物理占比。 */
export interface HitModifiers {
  readonly physicalShare?: number;
  readonly ignoreDef?: number;
  readonly ignoreMdef?: number;
  readonly increased?: number;
  readonly independent?: number;
  readonly specialized?: number;
  readonly element?: DamageElement;
  readonly target?: HitDefense;
  readonly details?: boolean;
}

/** 只在要求戰鬥明細時回傳七項數值。護盾與回血在傷害確定後另計。 */
export interface DamageFactors {
  readonly base: number;
  readonly additive: number;
  readonly independent: number;
  readonly critical: number;
  readonly elemental: number;
  readonly specialized: number;
  readonly mitigation: number;
}

/** 從現有四階相剋表取八元素交集，不改寫技能原始屬性。 */
export function affinity(attack: DamageElement, target: HitDefense): number {
  const defense = target.element ?? 'neutral';
  return elementMultiplier(attack === 'dark' ? 'shadow' : attack, defense === 'dark' ? 'shadow' : defense, target.elementLevel);
}

/** 先分攤物魔原傷，套用各自防禦後合計。抗性最多減免 75%，最後才計易傷。 */
export function mitigation(
  share: number, element: string, modifiers?: HitModifiers, def = 0, mdef = 0, vulnerability = 0,
  armorBreakStacks = 0, extraResistance = 0, ghostDefense = false,
): number {
  const target = modifiers?.target;
  const p = modifiers?.physicalShare ?? share;
  if (!(p >= 0 && p <= 1)) throw new RangeError('物理占比必須介於零與一。');
  // 每層破甲先移除一成物防，再對剩餘防禦套用本次攻擊的穿透率。
  const remainingArmor = Math.max(0, 1 - Math.max(0, armorBreakStacks) / 10);
  const armor = Math.max(0, target?.def ?? def) * remainingArmor * Math.max(0, 1 - Math.max(0, modifiers?.ignoreDef ?? 0));
  const ward = Math.max(0, target?.mdef ?? mdef) * Math.max(0, 1 - Math.max(0, modifiers?.ignoreMdef ?? 0));
  const k = DEF_FORMULA_CONSTANT;
  // 念防禦分別作用於兩個分支，避免物魔雙防差異使抗性跨分支相乘。
  const physical = p * k / (k + armor) * (ghostDefense ? 0.65 : 1);
  const magical = (1 - p) * k / (k + ward) * (ghostDefense ? (element === 'neutral' ? 0.65 : 1.25) : 1);
  const defended = physical + magical;
  const resistance = (target?.resistances?.[element as DamageElement] ?? 0) + extraResistance;
  return defended * (1 - Math.min(0.75, resistance)) * (1 + (target?.vulnerability ?? 0) + vulnerability);
}
