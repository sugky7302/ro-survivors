import type { ForgeSkillEffect } from '@entities/item';
import type { SkillHitFlags, SkillModDelta } from '@entities/skill';
import type { CombatArea, CombatAreaBounds } from '../combat/combat-area';

/** 以世界座標表示瞄準點或施放起點。 */
export interface SkillPoint {
  readonly x: number;
  readonly y: number;
}

/** 描述詠唱提示的中心與半徑，範圍包含散布或多格落點。 */
export type SkillArea = CombatAreaBounds;

/** 描述目前技能可要求繪製的地面形狀，線段延伸長度以 radius 表示。 */
export type SkillAreaFxShape = Extract<CombatArea, { readonly kind: 'line' }>;

/** 選擇技能地面特效，由戰場轉接至對應的渲染事件。 */
export type SkillAreaFxKey = 'arrows';

/** 以物件身分識別同一次施放的各次命中，結束時間使用模擬時鐘。 */
export interface SkillHitGroup {
  readonly endsAtMs: number;
  readonly echoesOnDeadTarget?: true;
}

/** 指定獵鷹抵達、停留及俯衝次數，供命中與畫面共用。 */
export interface SkillFalconTiming {
  readonly outMs: number;
  readonly stayMs: number;
  readonly dives: number;
}

/** 提供技能施放與提示所需的唯讀角色數值，保留裝備詞綴是否啟用的差異。 */
export interface SkillStats {
  readonly int: number;
  readonly dex: number;
  readonly matk: number;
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

/** 提供技能倍率與天賦擴充的唯讀資料，保留平衡規則的相容旗標。 */
export interface SkillDerivedPower {
  readonly standaloneBalanceRules?: boolean;
  readonly powerMelee: number;
  readonly powerRanged: number;
  readonly powerMagic: number;
  readonly powerHybrid: number;
  readonly jumpMelee: number;
  readonly jumpRanged: number;
  readonly jumpMagic: number;
  readonly jumpHybrid: number;
  readonly skillMelee: number;
  readonly skillRanged: number;
  readonly skillMagic: number;
  readonly skillHybrid: number;
  readonly basicExpBonus: number;
  readonly hybridDmg: number;
  readonly ext: Readonly<Record<string, number>>;
  readonly skillHitMods: Readonly<Record<string, Readonly<SkillHitFlags>>>;
  readonly skillLevelSources?: Readonly<Record<string, number>>;
}

/** 提供施放與提示所需的增益數值，即時讀寫仍經由 Host 命令。 */
export interface SkillBuffs {
  readonly blessing: number;
  readonly crit: number;
  readonly trueSight: number;
  readonly haste: number;
  readonly basicAttackRate?: number;
  readonly adrenaline: number;
}
