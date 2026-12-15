import type { SkillHitFlags } from '../skills';

/** 描述命中結算後可供外部讀取的怪物異常狀態。 */
export interface BattleMonsterStatuses {
  readonly poisonMs: number;
  readonly poisonStacks: number;
  readonly poisonDps: number;
  readonly burnMs: number;
  readonly burnDps: number;
  readonly bleedMs: number;
  readonly bleedDps: number;
  readonly slowMs: number;
  readonly slowFactor: number;
  readonly blindMs?: number;
  readonly zenyMarkMs?: number;
  /** 擴充模式（E3）：怪物睡眠／詛咒／沉默剩餘毫秒（為 0 時省略，保持黃金結構相容）。 */
  readonly sleepMs?: number;
  readonly curseMs?: number;
  readonly silenceMs?: number;
  readonly stunMs: number;
  readonly freezeMs: number;
  readonly petrifyMs: number;
  readonly vulnMs: number;
  readonly vulnMult: number;
  readonly markedMs: number;
}

/** 提供技能倍率與天賦擴充的唯讀資料，保留平衡規則的相容旗標。 */
export interface SkillDerivedPower {
  readonly scalingStats?: Readonly<Record<'agi' | 'vit' | 'luk', number>>;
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
