/** 無盡之塔型別。來源：build/soul_linker-JI7_ZzFw.js（樓層/強化/詛咒/神威字串），
 *  參考 my-ro-survivors/docs/tower-rules.md 的純數值（來源 work/tower-functional-catalog.json）。 */

import type { LoadoutRecord } from '../../saves/loadout-record';

/** 保存角色的樓層、塔點收支、強化及預選技能。 */
export interface TowerProgress {
  reached: number;
  best: number;
  earned: number;
  spent: number;
  ups: Record<string, number>;
  skills: string[];
}

/** 提供轉職狀態及已擊敗的 MVP，供計算開放樓層。 */
export interface TowerEligibility {
  advanced: boolean;
  defeatedMvpIds: readonly string[];
}

/** 描述單層的主題、怪物池、生成速度及通關條件。 */
export interface TowerFloorSpec {
  floor: number;
  block: number;
  local: number;
  themeId: string;
  mapId: 'endless';
  themeMapId: string;
  pool: string[];
  minis: string[];
  perSecond: number;
  basePerSecond: number;
  maximumAlive: number;
  monsterHpMultiplier: number;
  monsterDamageMultiplier: number;
  targetMonsterHp: number;
  targetMonsterDamage: number;
  bosses: Array<{ id: string; kind: 'mini' | 'mvp'; hp: number; damage: number; speedMultiplier: number; extraBehaviorIds: string[] }>;
  bossSpawnAfterSeconds: number;
  mvp: boolean;
  seconds: number;
  minimumScore: number;
  pointReward: number;
}

/** 塔內計算擊殺分數的敵人種類。 */
export const TowerKillKind = {
  Mob: 'mob',
  Mini: 'mini',
  Mvp: 'mvp',
} as const;
/** 由 TowerKillKind 常數取得可用值。 */
export type TowerKillKind = (typeof TowerKillKind)[keyof typeof TowerKillKind];

/** 本機最佳紀錄（不含線上排行榜）。 */
export interface TowerBestRecord {
  characterId: string;
  floor: number;
  score: number;
  clearedAt: number;
}

/** 限定實際挑戰時可切換的倍速。 */
export type TowerSpeed = 1 | 2 | 4;

/** 以連續 tick 數保存相同的量化移動方向。 */
export interface TowerReplayInputRun {
  readonly moveX: -1 | 0 | 1;
  readonly moveY: -1 | 0 | 1;
  readonly ticks: number;
}

/** 記錄選牌當下的 tick 與選項索引，供重播重現操作。 */
export interface TowerReplayPick {
  readonly tick: number;
  readonly choiceIndex: number;
}

/** 保存入塔時的角色配置，避免後續養成影響重播。 */
export interface TowerReplayBuildSnapshot {
  readonly level: number;
  readonly jobLevel: number;
  readonly stats: Readonly<Record<string, number>>;
  readonly talents: Readonly<Record<string, number>>;
  readonly skills: readonly string[];
  readonly towerUps: Readonly<Record<string, number>>;
  readonly equippedItemIds: readonly number[];
}

/** 本機無盡之塔重播紀錄（AD-8：只儲存與播放本機紀錄，不送後端）。 */
export interface LocalTowerReplay {
  /** 錄製時使用的首領版本。缺省代表舊重播。 */
  readonly bossTreeRules?: number;
  readonly id: string;
  readonly characterId: string;
  readonly characterName: string;
  readonly job: string;
  readonly promotion?: string;
  readonly startedAt: number;
  readonly startFloor: number;
  readonly maxFloor: number;
  readonly floorReached: number;
  readonly score: number;
  readonly seed: number;
  /** 舊紀錄未填欄位，播放時以 30 Hz 推進。 */
  readonly tickRate?: 30 | 60;
  /** 錄製時的溢出規則。缺省時播放舊規則。 */
  readonly overflowRules?: 1;
  /** 錄製時的職系技能池規則。缺省時用舊候選及順序重播。 */
  readonly skillPoolRules?: 1;
  /** 錄製時使用調降後的前期經驗曲線。缺少欄位時維持原作曲線。 */
  readonly earlyExpRules?: 1;
  /** 本局一般生成從整關怪物聯集抽（原作 mixPool）。缺少欄位時沿用逐波怪物池。 */
  readonly stageMixPoolRules?: 1;
  /** 錄製時使用 1.4 原作遭遇。缺少欄位時重播走既有波次。 */
  readonly nativeEncounterRules?: 1;
  /** 本局套用原作怪物縮放（`g.damage` 爬升、`mobHp`、`mobAtk`）。缺少欄位時沿用滿值傷害。 */
  readonly monsterScalingRules?: 1;
  /** 1.4.0 單機技能平衡版本，舊重播省略。 */
  readonly standaloneBalanceRules?: 1;
  readonly combatBalanceRules?: 1;
  /** 錄製時使用擴充遭遇的新裝備掉落表。舊重播省略。 */
  readonly expansionGearRules?: 1;
  /** 本局投射物目標數為同時瞄準的不同敵人數（原作 `Gt.fire`）。缺少欄位時沿用單一瞄準。 */
  readonly projectileTargetsRules?: 1;
  /** 錄製時標準多目標技能使用獨立目標數加成。舊重播省略。 */
  readonly multiTargetRules?: 1;
  /** 保留錄製當時的三段計時與怪物防禦規則。 */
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
  /** 只有錄製時開啟職業卡池才重現該規則。 */
  readonly officialTalents?: 1;
  readonly skillAtomsRules?: 1 | 2 | 3 | 4;
  /** 有值時使用原作關卡爬升、取整及最終 MVP 登場規則。 */
  readonly stageRampRules?: 1;
  /** 本局採用新版傷害藥水倍率。缺省時保留原作倍率。 */
  readonly damagePotionRules?: 1;
  /** 錄製時套用首領裝備機率上限。缺少欄位時沿用原作的高難度飽和規則。 */
  readonly bossLootRules?: 1;
  /** 錄製時使用部位詞綴池。缺少欄位時沿用舊池。 */
  readonly affixPoolRules?: number;
  readonly affixTierRules?: 1;
  /** 錄製時掉落帶裝備效果。缺少欄位時重播不產生效果。 */
  readonly gearEffectRules?: 1 | 2;
  /** 錄製所用的有效等級詞綴版本。 */
  readonly skillLevelAffixRules?: number;
  readonly chestRerollRules?: 1;
  /** 入場裝備實例與引用，包含各實例使用的詞綴、卡片與孔位。 */
  readonly affixLoadout?: LoadoutRecord;
  /** 錄製時讓原作 0 傷害技能不造成傷害。缺少欄位時沿用舊版退回傷害。 */
  readonly zeroDamageSkillRules?: 1;
  readonly deadTargetMultiHitRules?: 1;
  /** 錄製時執行神祇的戰鬥效果。缺少欄位時沿用舊戰鬥行為。 */
  /** 滿 HP 時保留地上的肉。缺省時重播舊版拾取規則。 */
  readonly meatPickupRules?: 1;
  readonly totalTicks: number;
  readonly runs: readonly TowerReplayInputRun[];
  readonly picks: readonly TowerReplayPick[];
  readonly build: TowerReplayBuildSnapshot;
}

/** 判斷進度或重播中的計數是否為非負整數。 */
export function nonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** 排除空值及陣列，供檢查進度與重播欄位。 */
export function plainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 檢查同一清單內的識別碼是否重複。 */
export function uniqueIds(ids: readonly unknown[]): boolean {
  return new Set(ids).size === ids.length;
}
