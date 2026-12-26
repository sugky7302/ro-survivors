import type { SkillAtom } from './skill-programs.schema';
import type { SkillHitFlags } from './skill-specs.schema';
import type { CombatDamageFeedback, CombatSoundFeedback } from '../events/combat';
import type { SkillHitGroup, SkillPoint } from './skill-host-values';

/** 供技能執行器讀取的精簡怪物目標描述 */
export interface SkillTargetRef extends SkillPoint {
  readonly id: number;
  readonly defId: string;
  readonly radius: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly incomingBoltDamage?: number;
  readonly isBoss: boolean;
  readonly isElite: boolean;
  readonly dead: boolean;
}

/** 把發動時的倍率與額外回音標記帶到實際命中。 */
export interface SkillHitContext {
  readonly attackMultiplier?: number;
  /** 盜賊系普攻的連擊副本。區別自然普攻與卡片分裂。 */
  readonly doubleAttack?: true;
  readonly extraEcho?: true;
  /** 只標記訓練紀錄中的複製命中，不改變再次觸發限制。 */
  readonly copy?: true;
  /** 延後命中仍需沿用最初施放來源。 */
  readonly triggerOrigin?: 'card' | 'talent';
  /** 增發命中可傷害怪物，但不增加裝備觸發次數。 */
  readonly suppressEquipmentProcs?: true;
  /** 殘留冰霜轉換的箭只套用局內與裝備效果。 */
  readonly convertedBolt?: true;
  /** 已選巫師天賦時保存自然冰箭施放序號，供第一枚實際命中辨識。 */
  readonly wizardColdBoltCast?: number;
  /** 試玩天賦的獨立傷害取樣種子，不消耗關卡與原招的亂數。 */
  readonly wizardTalentRollSeed?: number;
  /** 一次自然普攻的首個命中或主投射物可觸發匠擊。 */
  readonly artisanStrikeRadiusFactor?: number;
}

/** 實體投射物的發射資料，可保存後在指定步進還原。 */
export interface SkillProjectileSpawn extends SkillPoint {
  readonly skillAtom?: true;
  readonly hitContext?: SkillHitContext;
  readonly skillId: string;
  readonly isBasic: boolean;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly ttlMs: number;
  readonly pierce: number;
  readonly rawDamage: number;
  readonly element: string;
  readonly fx: string;
  readonly hitFlags?: SkillHitFlags;
  /** 一次盾擊以首面盾牌播放發射及消失回饋。 */
  readonly leadShield?: boolean;
  readonly returning?: boolean;
}

/** 釋放時凍結傷害與位置。延遲命中查詢當下目標與戰鬥狀態。 */
export interface AtomDamageSource {
  readonly skillId: string;
  readonly element: string;
  readonly rawDamage: number;
  readonly fromX: number;
  readonly fromY: number;
  readonly isBasic: boolean;
  readonly hitFlags: SkillHitFlags;
  readonly series?: SkillHitGroup;
  readonly hitContext?: SkillHitContext;
}

/** 保存元素箭與聖靈在登記時選定的發射設定。 */
export type BoltAtom = Extract<SkillAtom, { readonly type: 'Emit' }>;

/** 可進入續玩排程的技能原子。所有引用均為資料或穩定實體 ID。 */
export type SkillAtomTask =
  | { readonly kind: 'launch'; readonly atom: BoltAtom; readonly source: AtomDamageSource;
      target: SkillTargetRef; readonly reach: number; readonly enabledFallback: boolean;
      readonly firstInGroup: boolean; readonly soundIndex: number }
  | { readonly kind: 'impact'; readonly source: AtomDamageSource; readonly aim: SkillTargetRef;
      readonly impactRange?: number; readonly reservation?: number }
  | { readonly kind: 'pulse'; readonly source: AtomDamageSource; readonly wave: number;
      readonly radius: number; readonly scatter?: number; readonly sound: boolean }
  | { readonly kind: 'areaHit'; readonly source: AtomDamageSource; readonly radius: number;
      readonly fx: string; readonly durationMs: number; /** `cover` 表示以施放中心命中整個施放範圍，隨機落點只決定特效與擊退。 */
      readonly scatter?: { readonly area: number; readonly factor: number; readonly cover?: true } }
  | { readonly kind: 'coneVolley'; readonly source: AtomDamageSource; readonly radius: number;
      readonly angle: number; readonly halfAngle: number; readonly fx: string; readonly sound?: string }
  | { readonly kind: 'showFx'; readonly x: number; readonly y: number; readonly radius: number;
      readonly fx: string; readonly durationMs: number }
  | { readonly kind: 'playSound'; readonly event: CombatSoundFeedback & { readonly volume: number } }
  | { readonly kind: 'hitFeedback'; readonly targetId: number; readonly hurtSound?: string;
      readonly event: CombatDamageFeedback }
  | { readonly kind: 'projectile'; readonly projectile: SkillProjectileSpawn }
  | { readonly kind: 'zoneHit'; readonly source: AtomDamageSource; readonly targetId: number };

/** 原子到期時只需查目標、結算及發出呈現事件。 */
export interface SkillAtomImpactHost {
  rng(): number;
  spawnProjectile(params: SkillProjectileSpawn): void;
  showHitFeedback(task: Extract<SkillAtomTask, { kind: 'hitFeedback' }>): void;
  findEnemiesInRadius(x: number, y: number, radius: number): SkillTargetRef[];
  dealDirectDamage(params: {
    readonly targetId: number; readonly rawDamage: number; readonly skillId: string; readonly element: string;
    readonly hitFlags: SkillHitFlags; readonly fromX: number; readonly fromY: number; readonly isBasic: boolean;
    readonly numberSeries?: SkillHitGroup;
  }): void;
  emitFx(x: number, y: number, radius: number, fx: string, durationMs: number, target?: SkillPoint): void;
  emitSfx(sound: string, volume: number, limit?: number): void;
  findEnemyById(id: number): SkillTargetRef | null;
  trackedEnemy(id: number): SkillTargetRef | undefined;
  reserve(id: number, amount: number): boolean;
  release(id: number, amount: number): void;
  schedule(delayMs: number, task: SkillAtomTask): void;
  damageArea(source: AtomDamageSource, x: number, y: number, radius: number, options?: {
    readonly thunderstormWave?: number;
    readonly part?: string;
    readonly cone?: { readonly angle: number; readonly halfAngle: number };
    /** 擊退來源。省略時使用範圍中心。 */
    readonly knockFrom?: { readonly x: number; readonly y: number };
  }): void;
}
