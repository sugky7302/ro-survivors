import { resolveRunReturnHub, type RunReturnHub } from './run-return-hub';
import type { IncomingDamageSnapshot } from './incoming-damage';
import { isLoadoutRecord, type LoadoutRecord } from '@shared/lib/storage';
import festivalSnapshot from '../data/festival-snapshot.data.json';
import snapshotStages from '../data/snapshot-stages.data.json';
import type { FestivalSnapshotBoss } from './festival-snapshot.schema';
import type { RunSnapshotStage, RunStageId } from './snapshot-stages.schema';

const FESTIVAL_BOSS_BALLS = festivalSnapshot.FESTIVAL_BOSS_BALLS as readonly FestivalSnapshotBoss[];

export const RUN_SNAPSHOT_PREFIX = 'ro-survivors.run.v1.';
/** v1 存檔允許的關卡及只供匯入的劇情旗標。 */
export const RUN_SNAPSHOT_STAGES = snapshotStages.stages as readonly RunSnapshotStage[];
const stageIds: ReadonlySet<string> = new Set(RUN_SNAPSHOT_STAGES.map(({ id }) => id));
const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
const characterIdPattern = /^[\w-]{1,40}$/;

export function isRunStage(id: string): id is RunStageId {
  return stageIds.has(id);
}

export function runSnapshotKey(characterId: string): `ro-survivors.run.v1.${string}` {
  if (!characterIdPattern.test(characterId)) throw new Error('快照角色識別碼無效。');
  return `${RUN_SNAPSHOT_PREFIX}${characterId}`;
}

type JsonRecord = Readonly<Record<string, unknown>>;
type Pair<Value> = readonly [string, Value];
export interface RunWeaponSnapshot extends JsonRecord {
  readonly id: string;
  readonly history: readonly unknown[];
}
export interface RunItemSnapshot extends JsonRecord {
  readonly vals: readonly unknown[];
}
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
  /**
   * 1 為海神，2 加入邪骸浪人與月夜貓，3 加入海盜之王與九尾狐，4 加入藍瘋兔、蝗蟲之王、波利之王與天使波利，
   * 5 加入深潮裂口的首領及菁英，6 加入妖君、流浪之狼、巴風特與獸人英雄，7 加入春兔、白衣女子、蛇王與深海異形，
   * 8 加入大腳龍蝦、狄奧斯、虎王與梅納海葵，9 加入舞獅、猴桃木、機木人與元宵童子，10 加入犬妖小隊與犬妖首領，
   * 11 加入龍蠅、吉芬龍蠅、巨蜈蚣與第三階薩滿施法者，12 加入邪骸戰士長、蛙王、啃咬白鼠與瘟疫白鼠，
   * 13 加入哥布林首領、營地與王座，14 加入俄塞里斯、卡崙、冰暴騎士與蒸汽哥布靈，
   * 15 加入鑽地白鼠、黃金蟲、幽靈波利與惡魔波利，16 加入獸人英雄與巴風特的新招式。
   * 缺少欄位時用舊控制器。
   */
  readonly bossTreeRules?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16;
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
  /** 本局執行冰箭術極寒、雷擊術連鎖與聖靈召喚充能。舊快照省略時沿用舊戰鬥行為。 */
  readonly deityCombatRules?: 1;
  /** 滿 HP 時保留地上的肉。缺省時維持舊版拾取規則。 */
  readonly meatPickupRules?: 1;
  /** 聖靈召喚神祇已累積、尚未用掉的靈魂充能層數。 */
  readonly soulCharge?: number;
  /** 1 = 首領裝備機率上限 90%。舊快照省略時沿用原作的高難度飽和規則。 */
  readonly bossLootRules?: 1;
  /** 本局一般掉落使用 T1～T7 詞綴階級。舊快照省略時沿用舊數值規則。 */
  readonly affixTierRules?: 1;
  /** 本局掉落帶裝備效果。舊快照省略時不產生效果。 */
  readonly gearEffectRules?: 1;
  /** 一般裝備使用依部位加權的詞綴池。 */
  readonly affixPoolRules?: 1 | 2;
  /** 1 表示支援有效等級詞綴的掉落和結算。 */
  readonly skillLevelAffixRules?: 1;
  /** 入場實例與孔位資料，供新規則續玩。 */
  readonly affixLoadout?: LoadoutRecord;
  /** 1 = 原作 0 傷害技能不套用退回傷害。舊快照省略時沿用舊版的 14 點基礎傷害。 */
  readonly zeroDamageSkillRules?: 1;
  readonly deadTargetMultiHitRules?: 1;
  /** 保留同局的結算識別碼，續玩仍用原值。 */
  readonly runId?: string;
  /** 保存本局出發的局外據點，供續玩及結束時返回。 */
  readonly returnHub?: typeof RunReturnHub.SouthGate;
  /** 新制戰鬥保存入場裝備，續玩時使用同一份孔位和詞條。 */
  readonly forgeLoadout?: {
    readonly equipped: Readonly<Record<string, string>>;
    readonly gear: readonly JsonRecord[];
    readonly runeWordChoice?: { readonly uid: string | null; readonly skill?: 'arrow_repel' | 'shuriken' };
    /** 1 表示星瀾以遺物為門檻。舊快照省略此欄。 */
    readonly relicRuneRules?: 1;
  };
  readonly cheat?: RunCheatState;
  readonly savedAt?: number;
  readonly stage: string;
  readonly time: number;
  readonly level?: number;
  readonly exp?: number;
  readonly expNext?: number;
  readonly pendingLevelUps?: number;
  readonly autoPick?: 1;
  readonly skillDeityPending?: 1;
  readonly pyramidPlayer?: JsonRecord;
  readonly pyramidModifiers?: JsonRecord;
  readonly closeAt?: number;
  readonly autoChest?: 1;
  /** 本局啟用自動選擇神祇，省略時由玩家選擇。 */
  readonly autoDeity?: 1;
  /** 遊戲 1.4.0 的單機平衡版本。舊續玩省略。 */
  readonly standaloneBalanceRules?: 1;
  /** 本局使用擴充遭遇的新裝備掉落表。舊快照省略。 */
  readonly expansionGearRules?: 1;
  readonly banked?: readonly unknown[];
  readonly hp?: number;
  readonly zeny?: number;
  readonly kills?: number;
  readonly bossKills?: number;
  readonly chestsOpened?: number;
  readonly revivesUsed?: number;
  readonly nextBoss?: number;
  readonly mvpUntil?: number;
  readonly lootUntil?: number;
  readonly combo?: JsonRecord;
  readonly nextEliteAt?: number;
  readonly hostLag?: number;
  readonly gate?: JsonRecord;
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

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 驗證可匯入的續玩版本與必要欄位，保留舊版可選設定。 */
export function isRunSnapshotV1(value: unknown, isStage: (id: string) => boolean = isRunStage): value is RunSnapshotV1 {
  if (!isRecord(value) || value['v'] !== 1 || typeof value['stage'] !== 'string' ||
    (!isStage(value['stage']) && !(value['stage'] === 'endless' && isRecord(value['cheat']))) || typeof value['time'] !== 'number' ||
    !Number.isFinite(value['time']) || value['time'] < 0) return false;
  if (value['returnHub'] !== undefined && !resolveRunReturnHub(value['stage'], value['returnHub'])) return false;
  const cheat = value['cheat'];
  if (cheat !== undefined && (!isRecord(cheat) || !Array.isArray(cheat['commands']) ||
    !cheat['commands'].length || !cheat['commands'].every(name => typeof name === 'string' && /^[a-z]+$/.test(name)) ||
    Object.entries(cheat).some(([key, field]) => {
      if (key === 'commands') return false;
      if (key === 'god') return typeof field !== 'boolean';
      if (key === 'materials') return !isRecord(field) || Object.entries(field).some(([id, n]) =>
        !/^\d+$/.test(id) || typeof n !== 'number' || !Number.isSafeInteger(n) || n <= 0);
      if (key === 'attributes') return !isRecord(field) || Object.entries(field).some(([id, n]) =>
        !['str', 'agi', 'vit', 'int', 'dex', 'luk'].includes(id) || typeof n !== 'number' || !Number.isFinite(n));
      return typeof field !== 'number' || !Number.isFinite(field) || field < 0;
    }))) return false;
  if (value['secondJobSkillRules'] !== undefined && value['secondJobSkillRules'] !== 1) return false;
  const endow = value['endowQuake'];
  if (endow !== undefined && (!isRecord(endow) ||
    !Number.isFinite(endow['remainingMs']) || !Number.isFinite(endow['value']))) return false;
  if (value['runId'] !== undefined && typeof value['runId'] !== 'string') return false;
  if (value['multiTargetRules'] !== undefined && value['multiTargetRules'] !== 1) return false;
  if (value['skillAtomsRules'] !== undefined && value['skillAtomsRules'] !== 1 &&
      value['skillAtomsRules'] !== 2 && value['skillAtomsRules'] !== 3 && value['skillAtomsRules'] !== 4) return false;
  if (value['bossTreeRules'] !== undefined && value['bossTreeRules'] !== 1 && value['bossTreeRules'] !== 2 && value['bossTreeRules'] !== 3 && value['bossTreeRules'] !== 4 && value['bossTreeRules'] !== 5 && value['bossTreeRules'] !== 6 && value['bossTreeRules'] !== 7 && value['bossTreeRules'] !== 8 && value['bossTreeRules'] !== 9 && value['bossTreeRules'] !== 10 && value['bossTreeRules'] !== 11 && value['bossTreeRules'] !== 12 && value['bossTreeRules'] !== 13 && value['bossTreeRules'] !== 14 && value['bossTreeRules'] !== 15 && value['bossTreeRules'] !== 16) return false;
  if (value['deityCombatRules'] !== undefined && value['deityCombatRules'] !== 1) return false;
  const affixPoolRules = value['affixPoolRules'];
  if (affixPoolRules !== undefined && affixPoolRules !== 1 && affixPoolRules !== 2) return false;
  if (value['skillLevelAffixRules'] !== undefined &&
      (value['skillLevelAffixRules'] !== 1 || affixPoolRules === undefined)) return false;
  if (value['chestRerollRules'] !== undefined && value['chestRerollRules'] !== 1) return false;
  if (value['affixLoadout'] !== undefined && !isLoadoutRecord(value['affixLoadout'])) return false;
  if (value['bossLootRules'] !== undefined && value['bossLootRules'] !== 1) return false;
  if (value['arenaChallengeRules'] !== undefined && value['arenaChallengeRules'] !== 1) return false;
  if (value['standaloneBalanceRules'] !== undefined && value['standaloneBalanceRules'] !== 1) return false;
  if (value['expansionGearRules'] !== undefined && value['expansionGearRules'] !== 1) return false;
  if (value['autoDeity'] !== undefined && value['autoDeity'] !== 1) return false;
  if (value['affixTierRules'] !== undefined && value['affixTierRules'] !== 1) return false;
  if (value['zeroDamageSkillRules'] !== undefined && value['zeroDamageSkillRules'] !== 1) return false;
  if (value['deadTargetMultiHitRules'] !== undefined && value['deadTargetMultiHitRules'] !== 1) return false;
  if (value['meatPickupRules'] !== undefined && value['meatPickupRules'] !== 1) return false;
  if (value['soulCharge'] !== undefined &&
    (typeof value['soulCharge'] !== 'number' || !Number.isSafeInteger(value['soulCharge']) || value['soulCharge'] < 0)) {
    return false;
  }
  const loadout = value['forgeLoadout'];
  if (loadout !== undefined && (!isRecord(loadout) || !isRecord(loadout['equipped']) ||
      (loadout['relicRuneRules'] !== undefined && loadout['relicRuneRules'] !== 1) ||
      !Object.values(loadout['equipped']).every((uid) => typeof uid === 'string') ||
      !Array.isArray(loadout['gear']) || !loadout['gear'].every(isRecord))) return false;
  const player = value['player'];
  const weapons = value['weapons'];
  const items = value['runItems'];
  if (!isRecord(player) || !Number.isFinite(player['x']) || !Number.isFinite(player['y']) ||
    !isRecord(value['charExp']) ||
    !Array.isArray(weapons) || !weapons.every((weapon) =>
      isRecord(weapon) && typeof weapon['id'] === 'string' && Array.isArray(weapon['history'])) ||
    !Array.isArray(items) || !items.every((entry) =>
      Array.isArray(entry) && isRecord(entry[1]) && Array.isArray(entry[1]['vals']))) return false;
  for (const key of ['runLoot', 'bosses', 'pickups']) {
    const list = value[key];
    if (!Array.isArray(list) || !list.every(isRecord)) return false;
  }
  for (const key of ['passives', 'passiveRank']) {
    const list = value[key];
    if (!Array.isArray(list) || !list.every(Array.isArray)) return false;
  }
  return Array.isArray(value['slots']) && Array.isArray(value['runCards']) &&
    ['killsBy', 'dmgLog', 'dmgSince', 'dmgMax'].every((key) => {
      const list = value[key];
      return list === undefined || (Array.isArray(list) && list.every(Array.isArray));
    }) &&
    ['runEggs', 'runJewels', 'runBalls', 'mvpsKilled'].every((key) => value[key] === undefined || Array.isArray(value[key])) &&
    (value['playerStatuses'] === undefined ||
      (Array.isArray(value['playerStatuses']) && value['playerStatuses'].every(isRecord))) &&
    (value['playerStatusImmunityMs'] === undefined || isRecord(value['playerStatusImmunityMs'])) &&
    (value['yggdrasilBrewUsed'] === undefined || value['yggdrasilBrewUsed'] === 1);
}

export function decodeRunSnapshot(raw: string, isStage?: (id: string) => boolean): RunSnapshotV1 | null {
  try {
    const value: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''), (key, child: unknown) => {
      if (unsafeKeys.has(key)) throw new Error('快照包含無效資料鍵。');
      return child;
    });
    return isRunSnapshotV1(value, isStage) ? value : null;
  } catch {
    return null;
  }
}

/** 讀取續玩資料的結果：區分「沒有資料」與「有資料但驗證失敗」，讓呼叫端能提示玩家。 */
export type RunSnapshotReadState = 'ok' | 'empty' | 'invalid';

/** 附帶讀取狀態的續玩資料。 */
export interface RunSnapshotInspection {
  readonly state: RunSnapshotReadState;
  readonly snapshot: RunSnapshotV1 | null;
}

/**
 * 解析續玩資料並回報狀態。
 * 舊版快照缺少新增的規則旗標時仍視為可用；只有真正無法通過驗證的資料才回報 `invalid`，
 * 讓呼叫端能提示玩家而不是靜靜丟棄。
 */
export function inspectRunSnapshot(
  raw: string | null,
  isStage: (id: string) => boolean = isRunStage,
): RunSnapshotInspection {
  if (raw === null) return { state: 'empty', snapshot: null };
  const snapshot = decodeRunSnapshot(raw, isStage);
  return snapshot ? { state: 'ok', snapshot } : { state: 'invalid', snapshot: null };
}

export function encodeRunSnapshot(snapshot: RunSnapshotV1): string {
  const json = JSON.stringify(snapshot);
  if (json === undefined || !decodeRunSnapshot(json)) throw new Error('無法序列化無效的 v1 快照。');
  return json;
}

export interface RunCaptureConditions {
  readonly characterId: string;
  readonly stage: string;
  readonly state: string;
  readonly dead: boolean;
  readonly settled: boolean;
  readonly story?: boolean;
  readonly coop?: boolean;
  readonly endless?: boolean;
  readonly cheated?: boolean;
}

export function canCaptureRun(conditions: RunCaptureConditions): boolean {
  const stage = RUN_SNAPSHOT_STAGES.find(({ id }) => id === conditions.stage);
  if (conditions.cheated && (stage || conditions.stage === 'endless')) {
    return characterIdPattern.test(conditions.characterId) && !conditions.dead && !conditions.settled;
  }
  return !!stage && !('story' in stage) && characterIdPattern.test(conditions.characterId) &&
    conditions.characterId !== 'dev' && conditions.state !== 'over' &&
    !conditions.dead && !conditions.settled && !conditions.story && !conditions.coop && !conditions.endless;
}

interface RunDamageMaps {
  readonly killsBy: ReadonlyMap<string, number>;
  readonly dmgLog: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly dmgSince: ReadonlyMap<string, number>;
  readonly dmgMax: ReadonlyMap<string, number>;
}

type MapKeys = keyof RunDamageMaps;
export interface RunSnapshotCapture extends Omit<RunSnapshotV1, MapKeys | 'v' | 'runItems' | 'savedAt' | 'hand'>,
  Partial<RunDamageMaps> {
  readonly runItems: ReadonlyMap<string, RunItemSnapshot>;
}

export interface RunCaptureHand {
  readonly hand?: JsonRecord;
  readonly levelUp: boolean;
  readonly openingChest: boolean;
  readonly bankOpen: boolean;
  readonly openingCost: number;
}

export function captureRunSnapshot(
  current: RunSnapshotCapture, savedAt: number, selection?: RunCaptureHand,
): RunSnapshotV1 {
  const { killsBy, dmgLog, dmgSince, dmgMax, runItems, ...persistent } = current;
  const activeHand = selection?.levelUp ? selection.hand : undefined;
  const keepChest = activeHand && Object.hasOwn(activeHand, 'chest') &&
    (selection?.openingChest || selection?.bankOpen);
  const keepLevel = activeHand && Object.hasOwn(activeHand, 'level') && (current.pendingLevelUps ?? 0) > 0;
  const refund = selection?.openingChest && !keepChest;
  const snapshot: RunSnapshotV1 = {
    ...persistent,
    v: 1, savedAt,
    zeny: refund ? (current.zeny ?? 0) + selection.openingCost : current.zeny,
    chestsOpened: refund ? Math.max(0, (current.chestsOpened ?? 0) - 1) : current.chestsOpened,
    hand: keepChest || keepLevel ? activeHand : undefined,
    runItems: [...runItems],
    killsBy: [...(killsBy ?? [])],
    dmgLog: [...(dmgLog ?? [])].map(([id, parts]) => [id, [...parts]]),
    dmgSince: [...(dmgSince ?? [])],
    dmgMax: [...(dmgMax ?? [])],
  };
  return structuredClone(snapshot);
}

function numericPairs(entries: readonly unknown[] = []): Map<string, number> {
  const result = new Map<string, number>();
  for (const entry of entries) {
    if (Array.isArray(entry) && typeof entry[0] === 'string' && !unsafeKeys.has(entry[0]) &&
      typeof entry[1] === 'number' && Number.isFinite(entry[1])) result.set(entry[0], entry[1]);
  }
  return result;
}

export interface RestoredRunSnapshot extends RunDamageMaps {
  readonly snapshot: RunSnapshotV1;
  readonly runItems: ReadonlyMap<string, RunItemSnapshot>;
}

export function restoreRunSnapshot(saved: RunSnapshotV1): RestoredRunSnapshot {
  const snapshot = structuredClone(saved);
  const dmgLog = new Map<string, Map<string, number>>();
  for (const [id, parts] of snapshot.dmgLog ?? []) {
    if (typeof id === 'string' && Array.isArray(parts)) dmgLog.set(id, numericPairs(parts));
  }
  return {
    snapshot, dmgLog,
    killsBy: numericPairs(snapshot.killsBy), dmgSince: numericPairs(snapshot.dmgSince), dmgMax: numericPairs(snapshot.dmgMax),
    runItems: new Map(snapshot.runItems.filter(([id]) => typeof id === 'string')),
  };
}

/** 回傳元宵節頭目掉落的球色。同組頭目全部擊敗後才發球。 */
export function festivalBallForDefeat(monsterId: string, hasAliveGroupSibling = false): number | undefined {
  return hasAliveGroupSibling ? undefined : FESTIVAL_BOSS_BALLS.find(({ id }) => id === monsterId)?.ball;
}

/** 讀取已發放的節慶球。舊版快照可用頭目擊殺紀錄還原。 */
export function festivalBallsFromSnapshot(snapshot: RunSnapshotV1): readonly number[] {
  if (snapshot.stage !== 'louyang') return [];
  if (Array.isArray(snapshot.runBalls)) {
    // 舊 Angular 的地面球只有 value 欄位，必須拾取才進 runBalls。
    // 原作使用 ref 欄位，新存檔沿用它來表示擊殺時已入帳。
    const legacyGroundBalls = snapshot.pickups.flatMap((pickup) =>
      pickup['kind'] === 'ball' && !Object.hasOwn(pickup, 'ref') && Object.hasOwn(pickup, 'value')
        ? [pickup['ball']] : []);
    return [...snapshot.runBalls, ...legacyGroundBalls].filter((ball) => ball === 0 || ball === 1 || ball === 2);
  }
  const kills = numericPairs(snapshot.killsBy);
  const seenGroups = new Set<string>();
  return FESTIVAL_BOSS_BALLS.flatMap(({ id, ball, group }) => {
    if ((kills.get(id) ?? 0) <= 0) return [];
    if (group) {
      if (seenGroups.has(group) || FESTIVAL_BOSS_BALLS.some((other) => other.group === group && (kills.get(other.id) ?? 0) <= 0)) return [];
      seenGroups.add(group);
    }
    return [ball];
  });
}

export function discardedRunResult(snapshot: RunSnapshotV1) {
  return {
    time: snapshot.time, level: snapshot.level ?? 1, kills: snapshot.kills ?? 0,
    bossKills: snapshot.bossKills ?? 0, mvps: snapshot.mvpsKilled ?? [], stage: snapshot.stage,
    win: false as const, loot: snapshot.runLoot, cards: snapshot.runCards, eggs: snapshot.runEggs ?? [],
    jewels: snapshot.runJewels, balls: festivalBallsFromSnapshot(snapshot),
    baseExp: snapshot.charExp.base ?? 0, jobExp: snapshot.charExp.job ?? 0,
    killsBy: Object.fromEntries(numericPairs(snapshot.killsBy)),
  };
}
