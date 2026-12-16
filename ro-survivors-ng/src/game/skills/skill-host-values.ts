import type { ForgeSkillEffect } from '../equipment/forge-skill-effect';
import type { SkillModDelta } from './skill-upgrade-values';
import type { CombatArea, CombatAreaBounds } from '../combat/combat-area';

export type { SkillPoint, SkillHitGroup, SkillFalconTiming } from '../combat/hit';

/** 描述詠唱提示的中心與半徑，範圍包含散布或多格落點。 */
export type SkillArea = CombatAreaBounds;

/** 描述目前技能可要求繪製的地面形狀，線段延伸長度以 radius 表示。 */
export type SkillAreaFxShape = Extract<CombatArea, { readonly kind: 'line' }>;

/** 選擇技能地面特效，由戰場轉接至對應的渲染事件。 */
export type SkillAreaFxKey = 'arrows';

/** 提供技能施放與提示所需的唯讀角色數值，保留裝備詞綴是否啟用的差異。 */
export interface SkillStats {
  readonly int: number;
  readonly dex: number;
  readonly matk: number;
  /** 固定攻速只縮短普攻間隔。 */
  readonly flatAspd?: number;
  readonly attackRate?: number;
  readonly elementResists?: Readonly<Record<string, number>>;
  readonly damageMult: number;
  readonly critChance: number;
  readonly critMult: number;
  readonly doubleChance: number;
  readonly pierceChance: number;
  readonly haste: number;
  readonly castHaste: number;
  readonly areaMult: number;
  readonly areaBase: number;
  readonly areaRun: number;
  readonly reachMult: number;
  readonly projSpeedMult: number;
  readonly extraProjectiles: number;
  readonly zenyMult: number;
  readonly potionMult: number;
  readonly skillMods: Readonly<Record<string, SkillModDelta>>;
  readonly equipmentSkillMods?: Readonly<Record<string, SkillModDelta>>;
  readonly forgeSkillAffixes?: readonly ForgeSkillEffect[];
  readonly gearProjectiles?: number;
}

export type { SkillDerivedPower } from '../combat/damage.types';

/** 提供施放與提示所需的增益數值，即時讀寫仍經由 Host 命令。 */
export interface SkillBuffs {
  readonly blessing: number;
  readonly crit: number;
  readonly trueSight: number;
  readonly haste: number;
  readonly basicAttackRate?: number;
  readonly adrenaline: number;
}
