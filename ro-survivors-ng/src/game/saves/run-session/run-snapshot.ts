import type { HuntSnapshot } from '../../modes/expedition/hunt';
import type { MirrorImage } from '../../skills/mirror-image';
import type { IncomingDamageSnapshot } from './incoming-damage';

/** 保存入場裝備。 */
interface RunLoadout {
  readonly equipped: Readonly<Record<string, string>>;
  readonly gear: readonly JsonRecord[];
}

/** 保留歷代存檔的可選欄位，解讀前由各領域驗證。 */
type JsonRecord = Readonly<Record<string, unknown>>;
/** 保持原有 Map 寫入 JSON 時的鍵值順序。 */
type Pair<Value> = readonly [string, Value];
/** 記錄技能識別碼與升級順序，供續玩還原。 */
export interface RunWeaponSnapshot extends JsonRecord {
  readonly id: string;
  readonly history: readonly unknown[];
}
/** 記錄局內道具的原始數值序列。 */
export interface RunItemSnapshot extends JsonRecord {
  readonly vals: readonly unknown[];
}
/** 保存狀態持續時間、觸發餘數及堆疊次數。 */
export interface RunPlayerStatusSnapshot {
  readonly id: string;
  readonly remainingMs: number;
  readonly durationMs: number;
  readonly tickAccMs: number;
  readonly stacks: number;
}

/** 只存在作弊局的狀態。備份白名單不收錄這類快照。 */
export interface RunCheatState {
  readonly commands: readonly string[];
  readonly attributes?: Readonly<Partial<Record<'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk', number>>>;
  readonly god?: boolean;
  readonly materials?: Readonly<Record<string, number>>;
  readonly crit?: number;
  readonly double?: number;
  readonly speed?: number;
  readonly towerFloor?: number;
  readonly towerScore?: number;
  readonly towerHighest?: number;
}

/** 本局續玩資料。金字塔的版本化欄位可省略，讓既有快照繼續可讀。 */
export interface RunSnapshotV1 {
  readonly v: 1;
  /** 既有存檔沒有欄位，續玩沿用舊戰鬥規則。 */
  readonly overflowRules?: 1;
  /** 僅新制一般出征寫入。舊存檔的技能池和戰鬥行為維持原樣。 */
  readonly secondJobSkillRules?: 1;
  /** 保存地屬性附加在普通出征的剩餘時間與武器增幅。 */
  readonly endowQuake?: { readonly remainingMs: number; readonly value: number };
  /** 缺省時續玩沿用舊技能池，避免重抽或解鎖不同候選。 */
  readonly skillPoolRules?: 1;
  readonly phasedSkills?: 1;
  readonly monsterDefenseRules?: 1;
  /** 保存職業專屬 MVP 倍率，舊場次缺省時沿用首領通用倍率。 */
  readonly mvpSkillRules?: 1;
  /** 啟用時凱阿希在非致死受擊結算後回血。 */
  readonly kaahiPostHitHealRules?: 1;
  /** 只有啟用預警反擊的場次才將離開傷害區視為還擊踢觸發條件。 */
  readonly dodgeCounterRules?: 1;
  /** 保存拳聖光環脈衝與流星追擊版本，舊場次缺省時沿用原規則。 */
  readonly starSkillRules?: 1;
  /** 依快照或重播版本決定天賦分組與技能成長規則。 */
  readonly talentGrowthRules?: 1;
  /** 舊檔只有傷害總量，新遠征另存命中與擊殺數以重現結算。 */
  readonly skillCounts?: Readonly<Record<string, { hits: number; kills: number }>>;
  readonly fieldRoute?: import('../../stages/first-expedition').FieldRoute;
  /** 只有啟用裝備尋寶的遠征與狩獵保存這個版本。 */
  readonly fieldDiscoveryRules?: 1;
  /** 只有刺客試玩會保存分身、保底計時與投射物批次。 */
  readonly assassinTrial?: { readonly id: import('../../talents/assassin-trials').AssassinTrialId;
    readonly state: import('../../runtime/assassin-trial-state').AssassinTrialState };
  /** 保存正式局已啟用的刺客連斬、保底計時與投射物批次。 */
  readonly assassinTalents?: import('../../runtime/assassin-trial-state').AssassinTrialState;
  readonly expeditionPlan?: import('../../equipment/loadouts/expedition').ExpeditionPlan;
  /** 本局使用調降後的前期經驗曲線。缺少欄位時使用原作曲線。 */
  readonly earlyExpRules?: 1;
  /** 本局一般生成從整關怪物聯集抽（原作 mixPool）。缺少欄位時沿用逐波怪物池。 */
  readonly stageMixPoolRules?: 1;
  /** 本局使用 1.4 原作遭遇（獸人村、迷宮原生物種組合）。舊快照省略時沿用既有波次。 */
  readonly nativeEncounterRules?: 1;
  /** 本局套用原作怪物縮放（`g.damage` 爬升、`mobHp`、`mobAtk`）。缺少欄位時沿用滿值傷害。 */
  readonly monsterScalingRules?: 1;
  /** 本局投射物目標數為同時瞄準的不同敵人數（原作 `Gt.fire`）。缺少欄位時沿用單一瞄準。 */
  readonly projectileTargetsRules?: 1;
  /** 標準多目標技能納入獨立目標數加成。沒有此版本時沿用原施放行為。 */
  readonly multiTargetRules?: 1;
  /** 保存本局啟用的技能原子版本。使用舊執行器時省略。 */
  readonly skillAtomsRules?: 1 | 2 | 3 | 4;
  /** 原子執行器的資料型延遲工作與續玩狀態。 */
  readonly skillAtomState?: unknown;
  /** 用於檢查這一局能否交給目前的首領行為樹。 */
  readonly bossTreeRules?: number;
  /** 行為樹所用的場次亂數、時鐘及排程識別碼。 */
  readonly bossTreeState?: unknown;
  /** 有值時使用原作關卡爬升、取整及最終 MVP 登場規則。 */
  readonly stageRampRules?: 1;
  /** 保存特殊副本的 1.4.0 挑戰名單。省略時保留原有首領排程。 */
  readonly arenaChallengeRules?: 1;
  /** 本局採用新版傷害藥水倍率。缺省時保留原作倍率。 */
  readonly damagePotionRules?: 1;
  /** 本局寶箱重抽只從寶箱池抽。舊快照省略時沿用舊行為。 */
  readonly chestRerollRules?: 1;
  /** 滿 HP 時保留地上的肉。缺省時維持舊版拾取規則。 */
  readonly meatPickupRules?: 1;
  /** 1 = 首領裝備機率上限 90%。舊快照省略時沿用原作的高難度飽和規則。 */
  readonly bossLootRules?: 1;
  /** 本局一般掉落使用 T1～T7 詞綴階級。舊快照省略時沿用舊數值規則。 */
  readonly affixTierRules?: 1;
  /** 本局掉落帶裝備效果。舊快照省略時不產生效果。 */
  readonly gearEffectRules?: 1 | 2;
  /** 本局的裝備效果 ID；舊快照省略時視為沒有作用中的效果。 */
  readonly gearEffectIds?: readonly string[];
  /** 效果的冷卻、計時、計數與累計觸發次數。 */
  readonly gearEffectState?: unknown;
  /** 一般裝備使用依部位加權的詞綴池。 */
  readonly affixPoolRules?: 1 | 2;
  /** 1 表示支援有效等級詞綴的掉落和結算。 */
  readonly skillLevelAffixRules?: 1;
  /** 入場實例與孔位資料，供新規則續玩。 */
  readonly affixLoadout?: RunLoadout;
  /** 1 = 原作 0 傷害技能不套用退回傷害。舊快照省略時沿用舊版的 14 點基礎傷害。 */
  readonly zeroDamageSkillRules?: 1;
  readonly deadTargetMultiHitRules?: 1;
  /** 保留同局的結算識別碼，續玩仍用原值。 */
  readonly runId?: string;
  /** 保存本局出發的局外據點，供續玩及結束時返回。 */
  readonly returnHub?: 'south-gate';
  /** 新制戰鬥保存入場裝備，續玩時使用同一份孔位和詞條。 */
  readonly forgeLoadout?: RunLoadout;
  readonly cheat?: RunCheatState;
  readonly savedAt?: number;
  readonly stage: string;
  readonly time: number;
  readonly level?: number;
  readonly exp?: number;
  readonly expNext?: number;
  readonly pendingLevelUps?: number;
  readonly autoPick?: 1;
  readonly pyramidPlayer?: JsonRecord;
  readonly pyramidModifiers?: JsonRecord;
  readonly closeAt?: number;
  readonly autoChest?: 1;
  /** 遊戲 1.4.0 的單機平衡版本。舊續玩省略。 */
  readonly standaloneBalanceRules?: 1;
  readonly combatBalanceRules?: 1;
  /** 通關後依角色等級調整怪物強度。舊快照省略。 */
  readonly dynamicLevelRules?: 1;
  /** 怪物與首領依怪物等級曲線動態計算。舊快照省略。 */
  readonly monsterLevelRules?: 1;
  /** 本局使用擴充遭遇的新裝備掉落表。舊快照省略。 */
  readonly expansionGearRules?: 1;
  readonly banked?: readonly unknown[];
  readonly hp?: number;
  readonly zeny?: number;
  readonly kills?: number;
  readonly bossKills?: number;
  readonly chestsOpened?: number;
  /** 已接受的祭壇詛咒與已出現的祭壇數。舊快照省略。 */
  readonly altarCurses?: readonly string[];
  readonly altarsSpawned?: number;
  readonly revivesUsed?: number;
  readonly nextBoss?: number;
  readonly mvpUntil?: number;
  readonly lootUntil?: number;
  readonly combo?: JsonRecord;
  readonly nextEliteAt?: number;
  readonly hostLag?: number;
  readonly gate?: JsonRecord;
  readonly glastRoute?: import('../../stages/glast_heim/rescue-route').RescueRoute;
  readonly hunt?: HuntSnapshot;
  /** 新狩獵局與巢穴保留必要階段及有主召喚。舊局維持開局規則。 */
  readonly bossPhaseRules?: 1;
  readonly difficulty?: JsonRecord;
  /** 開局時鎖定的擴充內容旗標（續玩時保持開局設定，不隨設定頁即時切換）。 */
  readonly expandedContent?: boolean;
  /** 擴充模式：玩家進行中的異常狀態（續玩還原）。 */
  readonly playerStatuses?: readonly RunPlayerStatusSnapshot[];
  /** 擴充模式：硬控解除後的同狀態免疫倒數（ms，key 為狀態 ID）。 */
  readonly playerStatusImmunityMs?: Readonly<Record<string, number>>;
  /** 擴充模式（E4）：天地樹果釀每局一次的保命回血是否已觸發（續玩不重置）。 */
  readonly yggdrasilBrewUsed?: 1;
  readonly perks?: JsonRecord;
  readonly hand?: JsonRecord;
  readonly drops?: JsonRecord;
  readonly festivalRare?: JsonRecord;
  readonly disc?: readonly unknown[];
  readonly mobLoot?: unknown;
  readonly mirrorImage?: MirrorImage;
  readonly player: Readonly<{ x: number; y: number }>;
  readonly charExp: Readonly<{ base?: number; job?: number; level?: number; exp?: number }>;
  readonly weapons: readonly RunWeaponSnapshot[];
  readonly slots: readonly unknown[];
  readonly passives: readonly (readonly unknown[])[];
  readonly passiveRank: readonly (readonly unknown[])[];
  readonly runItems: readonly Pair<RunItemSnapshot>[];
  readonly runLoot: readonly JsonRecord[];
  readonly runCards: readonly number[];
  readonly runEggs?: readonly number[];
  readonly runJewels?: readonly unknown[];
  readonly runBalls?: readonly number[];
  readonly mvpsKilled?: readonly string[];
  readonly bosses: readonly JsonRecord[];
  readonly pickups: readonly JsonRecord[];
  readonly killsBy?: readonly Pair<number>[];
  readonly dmgLog?: readonly Pair<readonly Pair<number>[]>[];
  readonly dmgSince?: readonly Pair<number>[];
  readonly dmgMax?: readonly Pair<number>[];
  /** 新版保存已承受的實際 HP 傷害。舊版省略。 */
  readonly incomingDamage?: IncomingDamageSnapshot;
}
