import type { IncomingDamageSummary } from './combat/incoming-damage-log';
import type { AttackSpeedRow } from './combat/attack-speed';
import type { FalconFlightEvent } from './player/falcon-timing';
import type { ForgeSkillEffect } from '@entities/item';
import type { RunCheatState } from '@entities/run-session';
import type { CheatCommand } from '@features/cheat-commands';
/**
 * 戰鬥模擬核心公開契約（純 TypeScript，零 Angular / Three.js / DOM 依賴）。
 * 供渲染層（t27）、戰鬥 HUD（t26）與無畫面單元測試共同消費。
 * 所有介面與欄位維持向後相容。
 */

import type { JobId } from '@entities/job';
import type { AccountStash, GearInstance } from '@entities/account-stash';
import type { AchievementProgress, PerkId } from '@entities/achievement';
import type { CardStatusInflictModifier } from '@entities/card';
import type { Character, CharacterLook } from '@entities/character';
import type { WornCosmetics } from '@entities/cosmetics';
import type { DifficultyConfig, DifficultyPace } from '@entities/difficulty';
import type { MonsterTier } from '@entities/monster';
import type { PetCollection } from '@entities/pet';
import type { RunSnapshotV1 } from '@entities/run-session';
import type { SkillTooltipStat } from '@entities/skill';
import type { ExpandedStatusId } from '@entities/status-effect';
import type { TowerProgress } from '@entities/tower';
import type { WalkCellGeometry, WalkGrid } from '@shared/lib/walk-grid';

/** 戰鬥模擬生命週期狀態 */
export const BattlePhase = {
  Running: 'running',
  Paused: 'paused',
  Picker: 'picker',
  Victory: 'victory',
  Defeat: 'defeat',
} as const;
/** 由 BattlePhase 常數取得可用值。 */
export type BattlePhase = (typeof BattlePhase)[keyof typeof BattlePhase];

/** 單步更新輸入（由鍵盤／搖桿／觸控轉換，數值範圍 [-1, 1]） */
export interface BattleInput {
  readonly moveX: number;
  readonly moveY: number;
  /** 點擊移動在此步內可前進的最遠距離。 */
  readonly waypointDistance?: number;
  /** 選用：手動瞄準方向（單位向量），未提供時自動鎖定最近敵人或朝向移動方向 */
  readonly aimX?: number;
  readonly aimY?: number;
  /** 選用：觸發手動開啟累積升級（Bank）選單 */
  readonly openBank?: boolean;
}

/** 地圖邊界與可行走查詢（純函式介面，避免依賴 DOM / Canvas / Three.js） */
export interface BattleMapBounds {
  readonly width: number;
  readonly height: number;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly isWalkable?: (x: number, y: number) => boolean;
  readonly walkCells?: WalkCellGeometry;
  /** 已載入的地形遮罩。追蹤流場與點地尋路共用這份資料。 */
  readonly walkGrid?: WalkGrid;
}

/** 角色實戰完整屬性表（對齊 bundle bJ） */
export interface BattlePlayerStats {
  readonly str: number;
  readonly agi: number;
  readonly vit: number;
  readonly int: number;
  readonly dex: number;
  readonly luk: number;
  readonly atk: number;
  readonly matk: number;
  readonly atkRanged: number;
  readonly def: number;
  readonly armor: number;
  readonly maxHp: number;
  readonly maxHpPct: number;
  readonly damageMult: number;
  readonly damageReduction: number;
  readonly critChance: number;
  readonly critMult: number;
  readonly doubleChance: number;
  readonly pierceChance: number;
  readonly flee: number;
  readonly speedMult: number;
  readonly speedBase: number;
  readonly haste: number;
  readonly castHaste: number;
  readonly areaMult: number;
  readonly areaBase: number;
  readonly areaRun: number;
  readonly reachMult: number;
  readonly reachBase: number;
  readonly projSpeedMult: number;
  readonly extraProjectiles: number;
  readonly pickupRadius: number;
  readonly regen: number;
  readonly regenStill: number;
  readonly regenMoving: number;
  readonly regen5: number;
  readonly regenPct5: number;
  readonly lifesteal: number;
  readonly levelUpHeal: number;
  readonly expMult: number;
  readonly zenyMult: number;
  readonly discovery: number;
  readonly potionMult: number;
  readonly potionDropMult: number;
  readonly bossUndeadMult: number;
  readonly bossEliteMult: number;
  readonly lowHpDamage: number;
  readonly lowHpBleed: number;
  readonly poisonDmg: number;
  readonly dotDmg: number;
  readonly poisonStack: number;
  readonly poisonTime: number;
  readonly poisonSlow: number;
  readonly poisonVuln: number;
  readonly poisonSpread: number;
  readonly stunChance: number;
  readonly petrifyChance: number;
  readonly revives: number;
  readonly chestDiscount: number;
  readonly freeChest: number;
  readonly extraGemChance: number;
  /** 技能專屬增幅（來自裝備詞綴、寶石與天賦，skillId -> 數值修飾） */
  readonly skillMods: Readonly<Record<string, Readonly<BattleSkillModDelta>>>;
  /** 新制戰鬥獨立記錄裝備部分，避免把天賦計入預算。 */
  readonly equipmentSkillMods?: Readonly<Record<string, Readonly<BattleSkillModDelta>>>;
  /** 依實際命中元素和技能能力結算的裝備效果。 */
  readonly forgeSkillAffixes?: readonly ForgeSkillEffect[];
  /** 裝備提供的全域增發。其餘全域發數來自原本的天賦與局內效果。 */
  readonly gearProjectiles?: number;
}

/** 單一技能之詞綴／天賦／寶石／升級增量 */
export interface BattleSkillModDelta {
  readonly dmg: number;
  readonly cd: number;
  readonly area: number;
  readonly reach: number;
  readonly count: number;
  readonly targets: number;
  readonly pierce: number;
  readonly speed: number;
  readonly duration: number;
  readonly effect: number;
}

/** 升級歷程單筆記錄（相容 RunWeaponSnapshot.history） */
export interface BattleSkillUpgradeEntry {
  readonly aspect: keyof BattleSkillModDelta;
  readonly rarity: number;
  readonly amount: number;
  readonly effect?: string;
  readonly effectArgs?: Readonly<Record<string, string | number>>;
}

/** 同一次選卡計算所需的角色屬性與擴充效果。 */
export interface PickerPlayerValues {
  readonly stats: BattlePlayerStats;
  readonly derived: { readonly ext: Readonly<Record<string, number>> };
}

/** 比較選卡前與套用該卡後的實際戰鬥數值。 */
export interface PickerEffectPreview {
  readonly skill?: { readonly before?: BattleSkillTooltipStats; readonly after: BattleSkillTooltipStats };
  readonly player?: {
    readonly before: PickerPlayerValues;
    readonly after: PickerPlayerValues;
    /** 被動卡與非神器寶箱卡在遞減前的屬性加總。 */
    readonly runCardsBefore?: Readonly<Record<string, number>>;
  };
}

/** 分別保留局內、共享及裝備等級。 */
export interface BattleSkillLevelBreakdown {
  readonly run: number;
  readonly shared: number;
  readonly gear: 1;
  readonly effective: number;
  readonly capped: boolean;
}

/** 原作 o4 讀取的目前戰鬥數值。 */
export interface BattleSkillTooltipStats {
  readonly gearLevel?: BattleSkillLevelBreakdown;
  readonly damagePerHit: number;
  readonly damageBonus: number;
  /** 此技能自己的局內升級卡加總，供卡片與技能說明顯示。 */
  readonly cardUpgrades?: BattleSkillModDelta;
  /** 此技能的傷害卡經遞減後貢獻的加成。 */
  readonly effectiveCardDamage?: number;
  readonly cooldownMs: number;
  readonly baseCooldownMs: number;
  readonly castSeconds: number;
  readonly detail: readonly SkillTooltipStat[];
  readonly effects: readonly { key: string; value: number }[];
  /** 由戰鬥計算的實際機率與武器速度。 */
  readonly overflow?: {
    readonly critChance: number;
    readonly critMultiplier: number;
    readonly doubleChance?: number;
    readonly attack?: { readonly attacksPerSecond: number; readonly damageMultiplier: number };
  };
}

/** 詠唱的屬性光柱及落點提示，僅供場景呈現。 */
export interface BattleCastVisual {
  readonly element: string;
  /** 半徑涵蓋技能的全部地面判定區域，包括隨機散布或多格落點。 */
  readonly area?: { readonly x: number; readonly y: number; readonly radius: number };
}

/** 玩家已習得主動／普攻技能執行狀態 */
export interface BattleSkillSlotState {
  readonly gearLevel?: BattleSkillLevelBreakdown;
  readonly id: string;
  readonly isBasic: boolean;
  readonly level: number;
  readonly cooldownMs: number;
  readonly maxCooldownMs: number;
  /** 詠唱期間供畫面讀取的計時。 */
  readonly castingMs?: number;
  readonly castingTotalMs?: number;
  readonly castVisual?: BattleCastVisual;
  readonly mods: BattleSkillModDelta;
  readonly history: readonly BattleSkillUpgradeEntry[];
}

/** 玩家場內臨時增益狀態 */
export interface BattleBuffState {
  readonly id: string;
  readonly value: number;
  readonly remainingMs: number;
  readonly durationMs: number;
  readonly stacks: number;
}

/** 擴充模式：玩家身上的異常狀態快照（供 HUD、快照續玩與測試讀取）。 */
export interface BattlePlayerStatusState {
  readonly id: ExpandedStatusId;
  readonly remainingMs: number;
  readonly durationMs: number;
  readonly stacks: number;
}

/** 原作局內道具 6 個固定槽位 ID（`soul_linker` `uk` / `main` `Hi`）。 */
export const BattleRunItemSlotId = {
  Potion: 'potion',
  Elixir: 'elixir',
  Blessing: 'blessing',
  Dish: 'dish',
  Deity: 'deity',
  Skill: 'skill',
} as const;
/** 由 BattleRunItemSlotId 常數取得可用值。 */
export type BattleRunItemSlotId = (typeof BattleRunItemSlotId)[keyof typeof BattleRunItemSlotId];

/** 單一局內道具槽位狀態（對齊 `kp.slots` Map 項目 `{ item, vals, quality }`）。 */
export interface BattleRunItemSlotEntry {
  readonly item: string;
  readonly vals: readonly number[];
  readonly quality: number;
}

/** 玩家即時戰鬥狀態 */
export interface BattlePlayerState {
  readonly characterId: string;
  readonly name: string;
  readonly jobId: JobId;
  readonly promotionId?: JobId;
  readonly look: CharacterLook;
  readonly wornCosmetics: WornCosmetics;
  readonly petId?: string;
  readonly weaponItemId?: number;
  readonly weaponType?: string;
  readonly shieldItemId?: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly radius: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly level: number;
  readonly exp: number;
  readonly expNext: number;
  readonly pendingLevelUps: number;
  readonly bankedLevels: number;
  /** 已付費並等候從「升級」領取的寶箱數量。 */
  readonly bankedChests?: number;
  /** 是否為累積升級模式（原作 `banking`）。 */
  readonly bankMode: boolean;
  readonly invulnMs: number;
  readonly hitFlashMs: number;
  readonly attackAnimMs: number;
  readonly castAnimMs: number;
  readonly castElement?: string;
  readonly moving: boolean;
  readonly dead: boolean;
  readonly revivesLeft: number;
  readonly revivesUsed: number;
  readonly stats: BattlePlayerStats;
  readonly skills: readonly BattleSkillSlotState[];
  readonly passives: Readonly<Record<string, number>>;
  readonly runItems: Readonly<
    Record<string, { readonly stacks: number; readonly vals: readonly number[]; readonly quality?: number }>
  >;
  /** 原作槽位鍵局內道具表（每格最多 1 項，對齊 `kp.slots`）。 */
  readonly runItemSlots: Readonly<Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>>>;
  /** 是否已達 Lv 20 且可選擇技能 Deity（對齊 `Co.needsSkillDeity()`）。 */
  readonly needsSkillDeity: boolean;
  /** 目前已選擇的技能 Deity 目標技能 ID（未選擇時為 undefined）。 */
  readonly skillDeityId?: string;
  /** 目前技能 Deity 階級（Lv 20 起為 1，之後每 +10 級升 1 階，未選擇為 0）。 */
  readonly skillDeityRank: number;
  readonly buffs: readonly BattleBuffState[];
  /** 擴充模式：玩家進行中的異常狀態（非擴充模式或無狀態時省略，保持黃金結構相容）。 */
  readonly statuses?: readonly BattlePlayerStatusState[];
  /** 擴充模式：硬控解除後的同狀態免疫剩餘時間（ms，無免疫期時省略）。 */
  readonly statusImmunityMs?: Readonly<Partial<Record<ExpandedStatusId, number>>>;
  /** 擴充模式（E4）：本局是否已觸發天地樹果釀（未觸發或非擴充模式省略，保持黃金結構相容）。 */
  readonly yggdrasilBrewUsed?: boolean;
}

/** 怪物異常狀態 */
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

/** 怪物遠程／頭目蓄力預警區（供 3D 渲染層繪製紅圈／蓄力特效） */
export interface BattleAttackTelegraph {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly remainingMs: number;
  readonly totalMs: number;
  readonly fx: string;
}

/** 頭目預警區使用地面座標。直線的 radius 是長度。 */
export type BattleBossArea = Pick<BattleAttackTelegraph, 'x' | 'y' | 'radius'> & (
  | { readonly kind: 'circle' }
  | {
      readonly kind: 'ring';
      readonly innerRadius: number;
      /** 以世界座標角度表示可通過的缺口，省略時為完整環形。 */
      readonly gap?: { readonly angle: number; readonly width: number };
    }
  | { readonly kind: 'line'; readonly angle: number; readonly width: number }
  | { readonly kind: 'cone'; readonly angle: number; readonly halfAngle: number }
);

/** 選擇頭目預警的主色及對應的地面呈現。 */
export type BossWarningTint = 'poison' | 'safe' | 'shadow' | 'tier3' | 'deepTide';
export type BattleBossAttackTelegraph = BattleBossArea & BattleAttackTelegraph & {
  readonly id: number;
  readonly tint?: BossWarningTint;
};

/** 依招式選擇命中時的地面特效。 */
export type BattleBossAreaFx =
  | 'wave' | 'wave_cone' | 'wave_cross' | 'wave_inner' | 'deep_tide_wave'
  | 'sound' | 'slash' | 'gold' | 'gold_drop' | 'gold_dash' | 'dark' | 'shadow_smoke'
  | 'blaze' | 'blaze_cone' | 'blaze_line' | 'wood' | 'wood_line' | 'peach' | 'peach_line' | 'flour'
  | 'rose' | 'jade_line' | 'ink_burst' | 'wash'
  | 'charge' | 'venom' | 'shaman' | 'shaman_line' | 'seismic' | 'thunder' | 'arrows' | 'guards';

export interface BattleBossZone extends Pick<BattleAttackTelegraph, 'x' | 'y' | 'radius' | 'totalMs' | 'remainingMs'> {
  readonly id: number;
  readonly style: 'poison' | 'ink' | 'vortex' | 'rose_vortex' | 'fire' | 'web' | 'mochi';
}

export type BattleBossTraceArea = BattleBossArea & {
  readonly gapAngle?: number;
  readonly gapWidth?: number;
};

export interface BattleBossTrace {
  readonly id: number;
  readonly style: 'thunder' | 'spear' | 'guards' | 'net' | 'ink_sketch' | 'ink_stroke' | 'ink_seal' | 'ink_frame' | 'ink_clean' | 'ink_water';
  readonly areas: readonly BattleBossTraceArea[];
}

export interface BattleGoblinThrone {
  readonly mode: 'perch' | 'landing' | 'fight' | 'retreat';
  readonly round: number;
  readonly skillSlots: number;
}

export interface BattleBossBlade {
  readonly elevation?: number;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly radius: number;
}

export interface BattleBossDuel {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly grow: number;
  readonly opacity: number;
}

export interface BattleMoonBell {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly sealed: boolean;
  readonly tolled: boolean;
  readonly opacity: number;
  readonly remainingMs: number;
  readonly totalMs: number;
}

interface BattleBossFlightFx {
  readonly x: number;
  readonly y: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly radius: number;
  readonly durationMs: number;
}

/** 場上怪物實例狀態 */
export interface BattleMonsterState {
  readonly id: number;
  readonly defId: string;
  readonly name: string;
  readonly sprite: string;
  readonly tier: MonsterTier;
  readonly elite: boolean;
  readonly enraged: boolean;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly facingX: number;
  readonly facingY?: number;
  readonly radius: number;
  readonly scale: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly speed: number;
  readonly damage: number;
  readonly exp: number;
  readonly hitFlashMs: number;
  readonly attackCooldownMs: number;
  readonly rangedAttackAnimMs?: number;
  readonly meleeAttackAnimMs?: number;
  readonly hurtAnimMs?: number;
  readonly telegraph?: BattleAttackTelegraph;
  readonly bossTelegraphs?: readonly BattleBossAttackTelegraph[];
  readonly bossZones?: readonly BattleBossZone[];
  readonly moonBell?: BattleMoonBell;
  readonly bossDuel?: BattleBossDuel;
  readonly bossBanner?: { readonly x: number; readonly y: number; readonly radius: number };
  readonly bossBlades?: readonly BattleBossBlade[];
  readonly bossTraces?: readonly BattleBossTrace[];
  readonly bossInkVision?: boolean;
  readonly goblinThrone?: BattleGoblinThrone;
  readonly bossBurrowed?: boolean;
  readonly bossOpacity?: number;
  readonly isT3Unit?: boolean;
  readonly bossGuardMs?: number;
  readonly bossGuardHitMs?: number;
  readonly bossElevation?: number;
  readonly bossAttackAnimMs?: number;
  readonly statuses: BattleMonsterStatuses;
}

/** 場上投射物狀態 */
export interface BattleProjectileState {
  readonly id: number;
  readonly skillId: string;
  readonly owner: 'player' | 'monster';
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly angle: number;
  readonly pierceLeft: number;
  readonly ttlMs: number;
  readonly maxTtlMs: number;
  readonly fx: string;
  readonly element?: string;
  readonly returning?: boolean;
}

/** 場上區域／持續特效狀態（地板陣、光環、環繞物、圖騰、火牆） */
export interface BattleZoneState {
  readonly id: number;
  readonly skillId: string;
  readonly owner: 'player' | 'monster';
  readonly kind: 'aoe' | 'ground' | 'aura' | 'orbit' | 'totem' | 'wall';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly ttlMs: number;
  readonly maxTtlMs: number;
  readonly angle?: number;
  readonly fx: string;
  readonly strKey?: string;
  readonly element?: string;
}

/** 地面可拾取物種類 */
export const BattlePickupKind = {
  Gem: 'gem',
  Meat: 'meat',
  Magnet: 'magnet',
  Zeny: 'zeny',
  Chest: 'chest',
  Gear: 'gear',
  Card: 'card',
  Egg: 'egg',
  Jewel: 'jewel',
  Ball: 'ball',
  Shrine: 'shrine',
} as const;
/** 由 BattlePickupKind 常數取得可用值。 */
export type BattlePickupKind = (typeof BattlePickupKind)[keyof typeof BattlePickupKind];

export type BattleGemIcon = 'gem_blue' | 'gem_yellow' | 'gem_red';

/** 地面掉落物與互動點狀態 */
export interface BattlePickupState {
  readonly id: number;
  readonly kind: BattlePickupKind;
  readonly x: number;
  readonly y: number;
  readonly value: number;
  readonly gemIcon?: BattleGemIcon;
  readonly itemId?: number;
  readonly quality?: number;
  readonly jewelKey?: string;
  readonly ballIndex?: number;
  readonly cost?: number;
  readonly magnetizing: boolean;
  readonly petCarried?: boolean;
}

/** 連擊狀態（對應 bundle combo） */
export interface BattleComboState {
  readonly count: number;
  readonly tier: number;
  readonly timerMs: number;
  readonly maxTimerMs: number;
  readonly best: number;
  readonly expBonusMult: number;
  readonly dmgBonusMult: number;
}

/** 波次與計時狀態 */
export interface BattleWaveState {
  readonly stageId: string;
  readonly mapId: string;
  readonly stageTier: 1 | 2 | 3;
  readonly elapsedMs: number;
  readonly runLengthMs: number;
  readonly waveIndex: number;
  readonly hordeActive: boolean;
  readonly hordeRemainingMs: number;
  readonly nextBossIndex: number;
  readonly nextBossId: string | null;
  readonly nextBossAtMs: number | null;
  readonly activeBossIds: readonly number[];
  readonly festivalRitual?: { readonly x: number; readonly y: number; readonly elapsedMs: number };
  readonly mvpEnrageAtMs: number | null;
  readonly mvpEnraged: boolean;
  /** 勝利後 15 秒撿寶倒數截止時間（與 elapsedMs 同軸；非撿寶階段為 null）。 */
  readonly lootUntilMs: number | null;
  readonly kills: number;
  readonly bossKills: number;
  readonly killsByMonster: Readonly<Record<string, number>>;
}

/** 單一技能傷害統計 */
export interface BattleSkillDamageEntry {
  readonly skillId: string;
  readonly totalDamage: number;
  readonly hits: number;
  readonly kills: number;
  readonly maxHit: number;
  readonly sinceSec: number;
  readonly byPart: Readonly<Record<string, number>>;
}

/** 升級／寶箱／祭壇三選一選項種類 */
export const BattlePickerChoiceKind = {
  NewSkill: 'new_skill',
  UpgradeSkill: 'upgrade_skill',
  Passive: 'passive',
  RunItem: 'run_item',
  Deity: 'deity',
  Heal: 'heal',
  Zeny: 'zeny',
} as const;
/** 由 BattlePickerChoiceKind 常數取得可用值。 */
export type BattlePickerChoiceKind = (typeof BattlePickerChoiceKind)[keyof typeof BattlePickerChoiceKind];

/** 升級說明行的結構資料（由頁面層以目前語系翻譯後交給 widget）。 */
export interface BattlePickerUpgradeLine {
  readonly part: {
    readonly aspect: string;
    readonly amount: number;
    readonly parts?: readonly BattlePickerUpgradeLine['part'][];
    readonly text?: string;
    readonly textArgs?: Readonly<Record<string, string | number>>;
  };
  readonly current: number;
  readonly base: number;
}

/** 單一升級選項 */
export interface BattlePickerChoice {
  readonly id: string;
  readonly kind: BattlePickerChoiceKind;
  readonly targetId: string;
  readonly rarity: number;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly descriptionArgs?: Readonly<Record<string, string | number>>;
  readonly icon: string;
  readonly aspect?: keyof BattleSkillModDelta;
  readonly amount?: number;
  readonly effect?: string;
  readonly effectArgs?: Readonly<Record<string, string | number>>;
  /** 這張被動卡已擲出的各項屬性加成。 */
  readonly passiveBonuses?: Readonly<Record<string, number>>;
  readonly focused?: boolean;
  /** 徽章 key（原作卡片欄位 `badge`，如「Habilidad」或稀有度名）。 */
  readonly badgeKey?: string;
  /** 新鮮標記 key（原作卡片欄位 `fresh`，如「¡NUEVA!」）。 */
  readonly freshKey?: string;
  /** 副標（原作卡片欄位 `sub`）。 */
  readonly subKey?: string;
  /** 說明行結構（原作卡片欄位 `lines`；頁面層以目前語系翻譯）。 */
  readonly lines?: readonly BattlePickerUpgradeLine[];
  /** 原作 canRerollCard：此卡可單卡重抽。 */
  readonly canReroll?: boolean;
  /** 原作 canBanishUpgrade：此卡可單項強化放逐。 */
  readonly canBanishUpgrade?: boolean;
}

/** 待玩家抉擇的選卡狀態 */
export interface BattlePickerState {
  readonly source: 'level' | 'chest' | 'shrine' | 'deity' | 'bank';
  readonly level?: number;
  readonly chestCost?: number;
  readonly choices: readonly BattlePickerChoice[];
  readonly rerollsLeft: number;
  readonly rerollCardsLeft: number;
  readonly banishesLeft: number;
  readonly banishUpsLeft: number;
  readonly focusesLeft: number;
  readonly focusedIds: readonly string[];
  readonly banishedIds: readonly string[];
}

/** 本局累積戰利品帳本 */
export interface BattleLootLedger {
  readonly zeny: number;
  readonly kafra: number;
  readonly chestsOpened: number;
  readonly gear: readonly GearInstance[];
  readonly cards: readonly number[];
  readonly eggs: readonly number[];
  readonly jewels: readonly string[];
  readonly balls: readonly number[];
  readonly mvpsDefeated: readonly string[];
}

/** 無盡之塔戰鬥即時狀態（對應 bundle Xz） */
export interface BattleEndlessState {
  readonly floor: number;
  readonly maxFloor: number;
  /** 原作 `endless.floors`（Xz `get floors(){return this.preset!==null}`）：null=無盡波次模式，number=樓層模式的下一樓層。 */
  readonly floorsNext: number | null;
  readonly block: number;
  readonly themeId: string;
  readonly state: 'intro' | 'fight' | 'rest' | 'pick' | 'done';
  readonly timeLeftMs: number;
  readonly floorDurationMs: number;
  readonly score: number;
  readonly floorScore: number;
  readonly quota: number;
  readonly combo: number;
  readonly bestCombo: number;
  readonly comboMult: number;
  readonly comboLeftMs: number;
  readonly pointsEarned: number;
  readonly clearedFloors: number;
  readonly highestClearedFloor: number;
  readonly isMvpFloor: boolean;
  readonly failedReason?: 'boss' | 'quota';
  readonly announcementKey?: string;
  readonly announcementArgs?: Readonly<Record<string, string | number>>;
}

/** 無盡之塔結算摘要 */
export interface BattleEndlessSummary {
  readonly startFloor: number;
  readonly highestClearedFloor: number;
  /** 原作 `endless.floors`：null=無盡波次模式（結算顯示分數/最佳連擊），number=樓層模式（結算顯示「繼續下一層」）。 */
  readonly floorsNext: number | null;
  /** 原作 `Gg(a).bestWave`：`clearedFloors > 0 ? startFloor + clearedFloors - 1 : 0`。 */
  readonly bestWave?: number;
  readonly clearedFloors: number;
  readonly score: number;
  readonly pointsEarned: number;
  readonly bestCombo: number;
  readonly bloodSavageUnlocked: boolean;
  readonly failedReason?: 'boss' | 'quota';
}

/** 本局勝負結算摘要（供 pause-summary 與角色存檔結算使用） */
export interface BattleSummary {
  readonly cheat?: RunCheatState;
  readonly victory: boolean;
  readonly aborted: boolean;
  readonly stageId: string;
  readonly elapsedMs: number;
  readonly levelReached: number;
  readonly kills: number;
  readonly bossKills: number;
  readonly bestCombo: number;
  readonly baseExpGained: number;
  readonly jobExpGained: number;
  /** 該局 Job 經驗受關卡衰減且四捨五入後為零時，記錄衰減門檻。 */
  readonly zeroJobExpStageCap?: { readonly level: number; readonly rank: 1 | 2 };
  /** 本局取得少量 Job 經驗，四捨五入後為零。 */
  readonly jobExpRoundedToZero?: true;
  readonly zenyEarned: number;
  readonly kafraEarned: number;
  readonly mvpsDefeated: readonly string[];
  readonly lootGear: readonly GearInstance[];
  readonly lootCards: readonly number[];
  readonly lootEggs: readonly number[];
  readonly lootJewels: readonly string[];
  readonly runBalls: readonly number[];
  readonly killsByMonster: Readonly<Record<string, number>>;
  readonly damageBySkill: readonly BattleSkillDamageEntry[];
  readonly incomingDamage?: IncomingDamageSummary;
  readonly endless?: BattleEndlessSummary;
}

/** 從地面落點向上播放的圖集特效，選擇性疊加同位置的 STR。 */
export interface MonsterGroundSprite {
  readonly scale: number;
  readonly playbackRate: number;
  readonly str?: { readonly id: string; readonly scale: number };
}

/** 同一次施放的傷害浮字標記。只供畫面以物件身分識別，時間以模擬時鐘為準。 */
export interface DamageNumberSeries {
  readonly endsAtMs: number;
  readonly echoesOnDeadTarget?: true;
}

/** 戰鬥模擬輸出給畫面與音效的單次事件。 */
export type BattleEvent =
  | FalconFlightEvent
  | {
      readonly type: 'damage';
      readonly x: number;
      readonly y: number;
      readonly amount: number;
      readonly crit: boolean;
      /** 同一次命中的暴擊階級。 */
      readonly critTier?: number;
      readonly isPlayerTarget: boolean;
      readonly targetDefId?: string;
      readonly numberSeries?: DamageNumberSeries;
      readonly numberTargetId?: number;
      /** 累計浮字沿用這次命中已算出的屬性倍率判斷色票。 */
      readonly numberElementMult?: number;
      readonly numberFinishedAtMs?: number;
      readonly skillId: string;
      readonly element?: string;
      readonly status?: 'poison' | 'burn' | 'bleed';
      readonly part?: string;
    }
  | { readonly type: 'damage_number_echo'; readonly series: DamageNumberSeries; readonly targetId: number }
  | { readonly type: 'player_avoid'; readonly blocked: boolean; readonly defId?: string }
  | { readonly type: 'multi_cast'; readonly count: 3 | 4 }
  | { readonly type: 'life_drain'; readonly amount: number }
  | { readonly type: 'chest_open' }
  | { readonly type: 'heal'; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly type: 'shake'; readonly durationMs: number; readonly magnitude: number }
  | { readonly type: 'boss_cast'; readonly monsterId: number; readonly nameKey: string }
  | {
      readonly type: 'boss_area_fx';
      readonly area: BattleBossArea;
      readonly style: BattleBossAreaFx;
      /** 怪物的範圍效果與預警共用地面繪製層。 */
      readonly terrainOverlay?: true;
    }
  | (BattleBossFlightFx & { readonly type: 'boss_bubble' })
  | (BattleBossFlightFx & {
      readonly type: 'boss_festival_projectile';
      readonly monsterId: number;
      readonly height: number;
      readonly style: 'peach' | 'mochi';
      readonly spin: number;
    })
  | (BattleBossFlightFx & { readonly type: 'boss_ember'; readonly monsterId: number; readonly height: number; readonly style?: 'shaman' })
  | {
      readonly type: 'fx';
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly fx: string;
      readonly strKey?: string;
      /** 怪物的落點效果須在地形上方顯示。 */
      readonly terrainOverlay?: true;
      readonly sprite?: string;
      readonly spriteOptions?: { readonly scale: number; readonly playbackRate: number };
      readonly groundSprite?: MonsterGroundSprite;
      readonly angle?: number;
      readonly durationMs?: number;
      readonly targetX?: number;
      readonly targetY?: number;
    }
  | { readonly type: 'castle_str'; readonly x: number; readonly y: number; readonly strKey: string; readonly radius: number }
  | {
      readonly type: 'castle_arrow';
      readonly x: number;
      readonly y: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly durationMs: number;
    }
  | {
      readonly type: 'sfx';
      readonly sound: string;
      readonly volume?: number;
      readonly limit?: number;
      readonly minIntervalMs?: number;
      readonly voiceKey?: string;
    }
  | {
      readonly type: 'speech';
      readonly x: number;
      readonly y: number;
      readonly textKey: string;
      readonly emote?: number;
      readonly sound?: string;
      readonly durationMs?: number;
      readonly fadeMs?: number;
    }
  | {
      readonly type: 'skill_cast';
      readonly skillId: string;
      readonly x: number;
      readonly y: number;
      readonly dirX: number;
      readonly dirY: number;
      readonly castAction: 'cast' | 'attack';
    }
  | {
      readonly type: 'monster_spawn';
      readonly monsterId: number;
      readonly defId: string;
      readonly tier: MonsterTier;
      readonly elite: boolean;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'monster_die';
      readonly monsterId: number;
      readonly defId: string;
      readonly tier: MonsterTier;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'boss_announce';
      readonly defId: string;
      readonly tier: 'mini' | 'mvp';
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'boss_enrage'; readonly monsterId: number; readonly defId: string }
  | {
      readonly type: 'announce';
      readonly key: string;
      readonly args?: Readonly<Record<string, string | number>>;
    }
  | {
      readonly type: 'loot_message';
      readonly key: string;
      readonly args?: Readonly<Record<string, string | number>>;
    }
  | { readonly type: 'chest_insufficient_zeny'; readonly have: number; readonly cost: number }
  /** 每殺角色經驗除錯事件（僅作弊局或開啟除錯事件時輸出，對齊 `Iw.kill`）。 */
  | {
    readonly type: 'char_exp';
    readonly defId: string;
    readonly mobLevel: number;
    /** 等級差懲罰取用的角色等級。 */
    readonly charLevel: number;
    readonly baseGain: number;
    readonly jobGain: number;
  }
  | { readonly type: 'horde_announce'; readonly durationMs: number }
  | { readonly type: 'level_up'; readonly level: number }
  | {
      readonly type: 'pickup';
      readonly kind: BattlePickupKind;
      readonly x: number;
      readonly y: number;
      readonly value: number;
      readonly itemId?: number;
    }
  | {
      readonly type: 'drop_reveal';
      readonly id: string;
      readonly kind: 'gear' | 'card' | 'egg';
      readonly itemId: number;
      readonly quality: number;
      readonly tier?: number;
      readonly affixes?: GearInstance['affixes'];
      readonly affixPoolRules?: 1 | 2;
      /** 本局一般掉落使用 T1～T7 詞綴階級；`false` 代表舊續玩或舊重播。 */
      readonly affixTierRules?: boolean;
    }
  | { readonly type: 'combo_tier'; readonly tier: number; readonly count: number }
  | { readonly type: 'revive'; readonly x: number; readonly y: number; readonly revivesLeft: number }
  | { readonly type: 'tower_theme'; readonly block: number; readonly themeId: string }
  | { readonly type: 'tower_floor_clear'; readonly floor: number; readonly points: number }
  | { readonly type: 'battle_end'; readonly victory: boolean };

/** 完整唯讀戰鬥狀態快照（每幀供 3D 渲染與節流後的 HUD signals 讀取） */
export interface BattleVendingState {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly ageMs: number;
  readonly fallProgress: number;
  readonly remainingMs: number;
  readonly deity: boolean;
}

/** 隨行寵物的畫面位置及目前的搬運階段。 */
export interface BattlePetState {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly moving: boolean;
  readonly action: 'follow' | 'seek' | 'return';
}

/** 提供渲染、操作與結算所需的當前戰況唯讀狀態。 */
export interface BattleState {
  readonly cheat?: RunCheatState;
  /** 新開局啟用。舊快照和舊重播省略。 */
  readonly overflowRules?: true;
  /** 本局使用依完整職系組成的升級選卡池。 */
  readonly skillPoolRules?: true;
  /** 本局使用調降後的前期經驗門檻。 */
  readonly earlyExpRules?: true;
  /** 本局一般生成與獸潮從整關怪物聯集抽（原作 mixPool）。舊快照和舊重播省略。 */
  readonly stageMixPoolRules?: true;
  /** 本局使用 1.4 原作遭遇（獸人村、迷宮的原生物種組合）。舊快照省略。 */
  readonly nativeEncounterRules?: true;
  /** 本局套用原作怪物縮放（`g.damage` 爬升、`mobHp`、`mobAtk`）。舊快照和舊重播省略。 */
  readonly monsterScalingRules?: true;
  /** 本局投射物目標數為同時瞄準的不同敵人數（原作 `Gt.fire`）。舊快照和舊重播省略。 */
  readonly projectileTargetsRules?: true;
  /** 本局標準多目標技能使用獨立目標數加成。舊局省略。 */
  readonly multiTargetRules?: true;
  /** 目前場次啟用技能原子程式。 */
  readonly skillAtomsRules?: 1 | 2 | 3 | 4;
  /** 啟用逐關爬升、原作取整及最終 MVP 登場規則。 */
  readonly stageRampRules?: true;
  /** 場次使用新版傷害藥水倍率，供錄製重播保存。 */
  readonly damagePotionRules?: true;
  /** 本局寶箱重抽只從寶箱池抽（新規則）。缺少欄位時沿用舊行為。 */
  readonly chestRerollRules?: true;
  /** 本局執行神祇的戰鬥效果（極寒、連鎖閃電、靈魂充能）。舊快照與舊重播省略。 */
  readonly deityCombatRules?: true;
  /** 本局以 HP 是否全滿決定能否拾取肉，供重播保存。 */
  readonly meatPickupRules?: true;
  readonly relicRuneRules?: true;
  /** 聖靈召喚神祇已累積、尚未用掉的靈魂充能層數；0 層時省略。 */
  readonly soulCharge?: number;
  /** 距最近一次獲得靈魂充能的戰鬥時間，供 HUD 排序。 */
  readonly soulChargeAgeMs?: number;
  /** 本局套用「首領不是必掉裝備」的機率上限。舊快照與舊重播省略。 */
  readonly bossLootRules?: true;
  /** 本局使用 1.4.0 的單機平衡與掉落規則。 */
  readonly standaloneBalanceRules?: true;
  /** 啟用時本局使用擴充遭遇的新裝備掉落表。 */
  readonly expansionGearRules?: true;
  /** 本局使用部位詞綴。未設定時沿用舊池。 */
  readonly affixPoolRules?: 1 | 2;
  /** 本局一般掉落使用 T1～T7 詞綴階級；舊續玩與舊重播為 false。 */
  readonly affixTierRules?: true;
  /** 本局掉落帶裝備效果。舊快照省略時不產生效果。 */
  readonly gearEffectRules?: 1 | 2;
  /** 已穿戴裝備的效果 ID，供 HUD 顯示。 */
  readonly gearEffectIds?: readonly string[];
  /** 效果的冷卻、計時、計數與累計觸發次數。 */
  readonly gearEffectState?: import('./gear-effects/gear-effect-state').GearEffectState;
  /** 本局使用有效等級詞綴。 */
  readonly skillLevelAffixRules?: true;
  /** 本局讓原作 0 傷害技能不套用退回傷害。舊快照與舊重播省略。 */
  readonly zeroDamageSkillRules?: true;
  readonly deadTargetMultiHitRules?: true;
  readonly phase: BattlePhase;
  readonly difficulty: DifficultyConfig;
  readonly autoPick?: boolean;
  readonly autoChest?: boolean;
  readonly autoDeity?: boolean;
  readonly mapBounds: BattleMapBounds;
  readonly player: BattlePlayerState;
  readonly pet?: BattlePetState;
  readonly monsters: readonly BattleMonsterState[];
  /** 過場演員供場景渲染，與可受傷的戰鬥怪物分開。 */
  readonly storyActor?: BattleMonsterState;
  readonly vendingMachines?: readonly BattleVendingState[];
  readonly projectiles: readonly BattleProjectileState[];
  readonly zones: readonly BattleZoneState[];
  readonly pickups: readonly BattlePickupState[];
  readonly combo: BattleComboState;
  readonly wave: BattleWaveState;
  readonly loot: BattleLootLedger;
  readonly damageLog: readonly BattleSkillDamageEntry[];
  readonly pendingPicker: BattlePickerState | null;
  readonly summary: BattleSummary | null;
  readonly endless?: BattleEndlessState;
}

/** 僅供整合測試使用的初始技能覆寫設定（不影響正式遊戲流程）。 */
export type BattleTestInitialSkill =
  | string
  | { readonly id: string; readonly level?: number };

/** 僅供整合測試使用的怪物生成規格（不影響正式遊戲流程）。 */
export interface BattleTestMonsterSpec {
  readonly defId: string;
  readonly x: number;
  readonly y: number;
  readonly hp?: number;
  readonly elite?: boolean;
  readonly tier?: MonsterTier;
  readonly isT3Unit?: boolean;
  readonly bornAtSec?: number;
  readonly statuses?: Partial<{
    readonly poisonMs: number;
    readonly poisonStacks: number;
    readonly poisonDps: number;
    readonly burnMs: number;
    readonly burnDps: number;
    readonly bleedMs: number;
    readonly bleedDps: number;
    readonly slowMs: number;
    readonly slowFactor: number;
    readonly stunMs: number;
    readonly freezeMs: number;
    readonly petrifyMs: number;
    readonly sleepMs: number;
    readonly curseMs: number;
    readonly silenceMs: number;
    readonly vulnMs: number;
    readonly vulnMult: number;
    readonly markedMs: number;
    readonly preyMs: number;
    readonly detectMarkMs: number;
    readonly detectMarkValue: number;
    readonly signumMs: number;
    readonly signumValue: number;
    readonly signumBurst: number;
  }>;
}

/**
 * 角色資訊視窗的一列分項（使用者 2026-12-08）。
 * 數值都已換成顯示單位並四捨五入成整數，`base + gear + run === total`。
 */
export interface BattleStatBreakdownRow {
  /** 語言 key 的最後一段，例如 `str`、`critChance`。 */
  readonly key: string;
  /** 角色自帶（基礎＋素質點＋天賦＋職業＋寵物）。 */
  readonly base: number;
  /** 裝備加成（裝備、精煉、卡片、寶石）。 */
  readonly gear: number;
  /** 局內加成（升級卡、局內道具、料理、祝福、神祇、塔強化）。 */
  readonly run: number;
  /** 總計，必定等於戰鬥實際使用的數值。 */
  readonly total: number;
  /** `percent` 的數值單位是整數百分比，`flat` 是整數點數。 */
  readonly unit: 'flat' | 'percent';
}

/** 戰鬥初始化設定 */
export interface BattleInitConfig {
  /** 舊重播和舊快照直接指定 false。 */
  readonly overflowRules?: boolean;
  /** 供續玩指定 S2 技能池。缺少時由新局的關卡與擴充設定決定。 */
  readonly secondJobSkillRules?: boolean;
  /** 舊快照及舊重播指定 false，保留開局時的選卡規則。 */
  readonly skillPoolRules?: boolean;
  /** 舊續玩與舊重播指定 false，使用原作經驗曲線。 */
  readonly earlyExpRules?: boolean;
  /** 舊續玩與舊重播指定 false，沿用逐波怪物池。 */
  readonly stageMixPoolRules?: boolean;
  /** 新局使用 1.4 原作遭遇；舊續玩與重播為 false。 */
  readonly nativeEncounterRules?: boolean;
  /** 新局套用原作的怪物縮放（`g.damage` 爬升、`mobHp`、`mobAtk`）；舊續玩與舊重播為 false。 */
  readonly monsterScalingRules?: boolean;
  /** 新局：投射物目標數＝同時瞄準的不同敵人數；舊續玩與舊重播為 false。 */
  readonly projectileTargetsRules?: boolean;
  /** 新局預設啟用獨立目標數。舊續玩與重播明確關閉。 */
  readonly multiTargetRules?: boolean;
  /** 缺省的新局啟用原子，續玩及重播由各自版本指定。 */
  readonly skillAtomsRules?: boolean | 1 | 2 | 3 | 4;
  /** 啟用逐關爬升、原作取整及最終 MVP 登場規則。 */
  readonly stageRampRules?: boolean;
  /** 特殊副本新局加入兩位挑戰首領。舊續玩明確關閉。 */
  readonly arenaChallengeRules?: boolean;
  /** 輸出 `char_exp` 除錯事件（作弊局一律輸出）。 */
  readonly debugEvents?: boolean;
  /** 舊續玩與重播傳入 false。新場次預設使用新版倍率。 */
  readonly damagePotionRules?: boolean;
  /** 寶箱重抽是否使用新規則；舊續玩與舊重播為 false。 */
  readonly chestRerollRules?: boolean;
  /** 舊續玩與舊重播指定 false，不執行神祇的戰鬥效果。 */
  readonly deityCombatRules?: boolean;
  /** 舊續玩與舊重播指定 false，沿用原作首領必掉的高難度飽和規則。 */
  readonly bossLootRules?: boolean;
  /** 由新局啟用，續玩與重播依各自保存的旗標。 */
  readonly standaloneBalanceRules?: boolean;
  /** 新局使用擴充遭遇的新裝備掉落表。續玩與重播依紀錄版本決定。 */
  readonly expansionGearRules?: boolean;
  /** 缺省使用版 2；續玩及重播依保存版本指定，未錄製效果時用 false。 */
  readonly gearEffectRules?: boolean | 1 | 2;
  /** 續玩時還原的裝備效果 ID。 */
  readonly gearEffectIds?: readonly string[];
  /** 續玩時還原的效果狀態。 */
  readonly gearEffectState?: import('./gear-effects/gear-effect-state').GearEffectState;
  /** 新局預設啟用部位詞綴，續玩及重播傳入錄製版本。 */
  readonly affixPoolRules?: 1 | 2 | boolean;
  readonly affixTierRules?: boolean;
  /** 續玩或重播可關閉未錄製的有效等級詞綴規則。 */
  readonly skillLevelAffixRules?: boolean;
  /** 續玩或重播使用錄製的入場裝備。 */
  readonly affixLoadout?: import('@shared/lib/storage').LoadoutRecord;
  /** 舊續玩與舊重播指定 false，dmgBase 0 的技能沿用舊版 14 點基礎傷害。 */
  readonly zeroDamageSkillRules?: boolean;
  readonly deadTargetMultiHitRules?: boolean;
  /** 新局預設在滿 HP 時保留肉。舊續玩與舊重播傳入 false。 */
  readonly meatPickupRules?: boolean;
  /** 舊有續玩快照要求保留原技能修飾規則。 */
  readonly forgeSkillRules?: boolean;
  /** 舊局續玩時保留星瀾的舊品質門檻。 */
  readonly legacyStarTide?: boolean;
  readonly character: Character;
  readonly stash: AccountStash;
  readonly stageId: string;
  readonly difficulty: DifficultyConfig;
  readonly isStory?: boolean;
  readonly useIncense?: boolean;
  readonly pets?: PetCollection;
  readonly wornCosmetics?: WornCosmetics;
  readonly achievementProgress?: AchievementProgress;
  readonly activePerks?: readonly PerkId[];
  readonly mapBounds?: BattleMapBounds;
  /** 無盡之塔起始樓層（僅 stageId === 'endless' 時生效） */
  readonly towerStartFloor?: number;
  /** 無盡之塔本角色已解鎖最高樓層上限（僅 stageId === 'endless' 時生效） */
  readonly towerMaxFloor?: number;
  /** 樓層模式（原作 `endless.preset !== null` / `mode:"floors"`）：true=「Por pisos」按樓層開始，false/未設=無盡波次模式。 */
  readonly towerFloorsMode?: boolean;
  /** 無盡之塔永久強化與預設技能快照（僅 stageId === 'endless' 時生效） */
  readonly towerProgress?: TowerProgress;
  /** 選用：塔連擊時間縮短秒數（預設 0，即原作 2026-12-02 bundle 的 `tS = 3` 秒；供連擊詛咒縮短測試與擴充） */
  readonly towerComboDecayReductionSec?: number;
  /** 選用：本局基礎種子（樓層模式抽卡固定種子 = seed ^ Math.imul(floor, 2654435761)）。未設定時以 0 為基礎。 */
  readonly seed?: number;
  /** 啟用擴充內容（預設 false，確保既有測試與原作黃金值不變；戰鬥頁開局時由 ExpandedContentSetting 傳入）。 */
  readonly expandedContent?: boolean;
  /** 僅供整合測試指定角色開場主動技能（未設定時不影響正式遊戲） */
  readonly testInitialSkills?: readonly BattleTestInitialSkill[];
  /** 僅供整合測試注入擴充狀態施加詞綴（未設定時僅依裝備擴充卡片彙整）。 */
  readonly testStatusInflictors?: readonly CardStatusInflictModifier[];
  /** 可注入決定性亂數 [0, 1)，測試可重現 */
  readonly rng?: () => number;
}

/** 戰鬥模擬器公開介面（純 TypeScript 類別實作） */
export interface BattleSimulator {
  /** 執行驗證過的局內指令。失敗時回傳系統訊息 key。 */
  applyCheat(command: CheatCommand): string | null;
  /** 初始化新的一場戰鬥 */
  init(config: BattleInitConfig): BattleState;
  /** 推進固定步長模擬（dtMs 單位為毫秒，內部會夾限單步上限避免數值爆走） */
  step(dtMs: number, input: BattleInput): BattleState;
  /** 取得目前唯讀戰鬥狀態 */
  getState(): BattleState;
  /** 角色資訊視窗的四欄分項（角色自帶／裝備／局內／總計），總計等於戰鬥實際值。 */
  statBreakdown(): readonly BattleStatBreakdownRow[];
  /** 角色資訊視窗的攻擊速度（ASPD）分項；沒有普攻槽或未啟用溢出規則時回傳 null。 */
  attackSpeedBreakdown(): {
    readonly row: AttackSpeedRow;
    /** 角色自帶階段的每秒普攻次數。 */
    readonly baseAttacksPerSecond: number;
    /** 戰鬥實際使用的每秒普攻次數。 */
    readonly attacksPerSecond: number;
    /** 逾時普攻換來的傷害倍率；未溢出時省略。 */
    readonly overflowDamageMultiplier?: number;
  } | null;
  previewPickerChoice(choice: BattlePickerChoice): PickerEffectPreview | undefined;
  /** 已習得的主動技能可查詢目前戰鬥數值。 */
  getSkillTooltipStats(skillId: string): BattleSkillTooltipStats | undefined;
  /** 取出並清空自上次呼叫以來累積的所有渲染／音效／HUD 事件 */
  drainEvents(): readonly BattleEvent[];
  /** 在 picker 階段選擇指定索引的選項 */
  choosePickerOption(index: number): BattleState;
  /** 重骰目前升級選項（消耗 1 次 reroll） */
  rerollPicker(): BattleState;
  /** 原作 rerollCard：單卡重抽（消耗 1 次 reroll） */
  rerollCard(index: number): BattleState;
  /** 禁用指定索引的選項（消耗 1 次 banish） */
  banishPickerOption(index: number): BattleState;
  /** 原作 banishUpgrade：單項強化放逐（消耗 1 次 banish） */
  banishUpgrade(index: number): BattleState;
  /** 鎖定關注指定索引的選項（消耗 1 次 focus，提升後續權重） */
  focusPickerOption(index: number): BattleState;
  /** 設定單機關卡倍速，供頁面調度固定步進。 */
  setBattleSpeed(pace: DifficultyPace): BattleState;
  /** 回報交給畫面之前需要暫停模擬的掉落展示。 */
  hasPendingDropReveal(): boolean;
  /** 原作 autoPick：自動選取目前與之後的一般升級卡。 */
  setAutoSelectSkills(value: boolean): BattleState;
  /** 原作 autoChest：自動寶箱。 */
  setAutoSelectChests(value: boolean): BattleState;
  /** 啟用或停止獨立的神祇自動選擇。 */
  setAutoSelectDeity(value: boolean): BattleState;
  /** 手動開啟累積升級（Bank）選單 */
  openBankedPicker(): BattleState;
  /** 手動開啟 Lv 20 技能 Deity 進化選單（對齊 `Co.openSkillDeity()`） */
  openSkillDeityPicker(): BattleState;
  /** 選擇指定技能作為本局 Deity 進化對象（對齊 `Co.chooseSkillDeity(id)`） */
  chooseSkillDeity(skillId: string): BattleState;
  /** 切換暫停／繼續（僅在 running 與 paused 間切換） */
  setPaused(paused: boolean): BattleState;
  /** 主動放棄本場戰鬥並產出失敗結算摘要 */
  abort(): BattleSummary;
  moveStoryPlayer(x: number, y: number): BattleState;
  spawnStoryBoss(id: string, x: number, y: number): BattleState;
  playStoryHighOrcCue(phase: 'windup' | 'impact', x: number, y: number): BattleState;
  completeStory(): BattleState;
  /** 僅供整合測試於指定位置建立指定怪物與狀態（不影響正式遊戲）。 */
  spawnTestMonster(spec: BattleTestMonsterSpec): number | null;
  /** 匯出與 entities/run-session 相容的 v1 暫存快照 */
  toSnapshot(savedAt?: number): RunSnapshotV1;
  /** 從 RunSnapshotV1 恢復既有戰鬥狀態 */
  fromSnapshot(snapshot: RunSnapshotV1, config: BattleInitConfig): BattleState;
}
