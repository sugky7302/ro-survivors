import { rescueBoss, rescueRouteSchema } from '../../stages/glast_heim/rescue-route';
import { MAX_BOSS_PHASE_GUARD_MS } from '../../monsters/monster.constants';
import { restoreHunt } from '../../modes/expedition/hunt';
import { cloneRunData } from '../clone-run-data';
import { resolveRunReturnHub } from './run-return-hub';
import type { RunSnapshotV1, RunItemSnapshot } from './run-snapshot';
import { isLoadoutRecord } from '../loadout-record';
import { FESTIVAL_BOSS_BALLS, RUN_SNAPSHOT_STAGES } from './run-snapshot.catalog';
import type { RunStageId } from './snapshot-stages.schema';

export const RUN_SNAPSHOT_PREFIX = 'ro-survivors.run.v1.';
const stageIds: ReadonlySet<string> = new Set(RUN_SNAPSHOT_STAGES.map(({ id }) => id));
const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
const characterIdPattern = /^[\w-]{1,40}$/;

/** 核對 v1 關卡清單，包含僅供匯入的劇情關卡。 */
export function isRunStage(id: string): id is RunStageId {
  return stageIds.has(id);
}

/** 建立角色專屬的 v1 儲存鍵。識別碼不符合格式時拋出錯誤。 */
export function runSnapshotKey(characterId: string): `ro-survivors.run.v1.${string}` {
  if (!characterIdPattern.test(characterId)) throw new Error('快照角色識別碼無效。');
  return `${RUN_SNAPSHOT_PREFIX}${characterId}`;
}

/** 判斷舊版快照中的 JSON 物件，保留未識別欄位。 */
type JsonRecord = Readonly<Record<string, unknown>>;

/** 最新首領規則版本，只用於辨認保存資料的相容性。 */
export const BOSS_TREE_RULES = 16;

/** 判斷已通過結構驗證的快照是否可續玩。 */
export function bossSnapshotCompatibility(snapshot: Pick<RunSnapshotV1, 'bossTreeRules'>): 'current' | 'expired' | 'newer' {
  const version = snapshot.bossTreeRules ?? 0;
  return version === BOSS_TREE_RULES ? 'current' : version < BOSS_TREE_RULES ? 'expired' : 'newer';
}

/** 排除陣列與空值，供逐欄檢查舊快照。 */
function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 驗證可匯入的續玩版本與必要欄位，保留舊版可選設定。 */
export function isRunSnapshotV1(value: unknown, isStage: (id: string) => boolean = isRunStage): value is RunSnapshotV1 {
  if (!isRecord(value) || value['v'] !== 1 || typeof value['stage'] !== 'string' ||
    (!isStage(value['stage']) && !(value['stage'] === 'endless' && isRecord(value['cheat']))) || typeof value['time'] !== 'number' ||
    !Number.isFinite(value['time']) || value['time'] < 0) return false;
  if (value['stage'] === 'glast_rescue') {
    const route = rescueRouteSchema.safeParse(value['glastRoute']);
    const bosses = value['bosses'];
    const kills = value['mvpsKilled'];
    if (!route.success || value['hunt'] !== undefined || !Array.isArray(bosses) || !Array.isArray(kills)) return false;
    if ('deadlineMs' in route.data) {
      const remaining = route.data.deadlineMs - value['time'] * 1000;
      if (remaining < 0 || remaining > 180001) return false;
    }
    const duel = route.data.phase === 'duel';
    const lord = bosses.filter((boss): boss is JsonRecord => isRecord(boss) && boss['id'] === 'dark_lord');
    if (lord.length !== (duel ? 1 : 0) || kills.includes('dark_lord') !== (route.data.phase === 'throne')) return false;
    if (duel) {
      const hp = lord[0]['hp'];
      if (lord[0]['maxHp'] !== rescueBoss.hp || typeof hp !== 'number' || !Number.isFinite(hp) || hp <= 0 || hp > rescueBoss.hp) return false;
    }
  } else if (value['glastRoute'] !== undefined) return false;
  const nest = value['stage'] === 'ant_nest';
  if (nest && (value['hunt'] !== undefined || value['bossPhaseRules'] !== 1)) return false;
  if (value['bossPhaseRules'] !== undefined && (value['bossPhaseRules'] !== 1 || (!nest && !value['hunt']))) return false;
  if (value['hunt'] !== undefined &&
    !restoreHunt(value['hunt'], value['stage'], value['expandedContent'] === true, value['difficulty'])) return false;
  if (value['fieldDiscoveryRules'] !== undefined && (value['fieldDiscoveryRules'] !== 1 ||
      (!value['hunt'] && !(value['stage'] === 'prontera' && isRecord(value['fieldRoute']))))) return false;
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
  const bossVersion = value['bossTreeRules'];
  if (bossVersion !== undefined && (typeof bossVersion !== 'number' || !Number.isSafeInteger(bossVersion) || bossVersion < 1)) return false;
  const affixPoolRules = value['affixPoolRules'];
  if (affixPoolRules !== undefined && affixPoolRules !== 1 && affixPoolRules !== 2) return false;
  if (value['skillLevelAffixRules'] !== undefined &&
      (value['skillLevelAffixRules'] !== 1 || affixPoolRules === undefined)) return false;
  if (value['chestRerollRules'] !== undefined && value['chestRerollRules'] !== 1) return false;
  if (value['affixLoadout'] !== undefined && !isLoadoutRecord(value['affixLoadout'])) return false;
  if (value['bossLootRules'] !== undefined && value['bossLootRules'] !== 1) return false;
  if (value['arenaChallengeRules'] !== undefined && value['arenaChallengeRules'] !== 1) return false;
  if (value['standaloneBalanceRules'] !== undefined && value['standaloneBalanceRules'] !== 1) return false;
  if (value['combatBalanceRules'] !== undefined && value['combatBalanceRules'] !== 1) return false;
  if (value['dynamicLevelRules'] !== undefined && value['dynamicLevelRules'] !== 1) return false;
  if (value['monsterLevelRules'] !== undefined && value['monsterLevelRules'] !== 1) return false;
  if (value['expansionGearRules'] !== undefined && value['expansionGearRules'] !== 1) return false;
  if (value['affixTierRules'] !== undefined && value['affixTierRules'] !== 1) return false;
  if (value['gearEffectRules'] !== undefined && value['gearEffectRules'] !== 1 && value['gearEffectRules'] !== 2) return false;
  if (value['zeroDamageSkillRules'] !== undefined && value['zeroDamageSkillRules'] !== 1) return false;
  if (value['kaahiPostHitHealRules'] !== undefined && value['kaahiPostHitHealRules'] !== 1) return false;
  if (value['deadTargetMultiHitRules'] !== undefined && value['deadTargetMultiHitRules'] !== 1) return false;
  if (value['meatPickupRules'] !== undefined && value['meatPickupRules'] !== 1) return false;
  const loadout = value['forgeLoadout'];
  if (loadout !== undefined && (!isRecord(loadout) || !isRecord(loadout['equipped']) ||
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
    if (key === 'bosses' && value['bossPhaseRules'] === 1) {
      for (const boss of list) {
        for (const key of ['meleeCooldownMs', 'frenzyLeftMs', 'frenzyCooldownMs']) {
          const duration = boss[key];
          if (duration !== undefined && (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 0)) return false;
        }
        const remaining = boss['guardLeftMs'];
        if (remaining !== undefined && (typeof remaining !== 'number' || !Number.isFinite(remaining) ||
          remaining < 0 || remaining > MAX_BOSS_PHASE_GUARD_MS)) return false;
        if (boss['tierFury'] !== undefined && boss['tierFury'] !== true) return false;
      }
    }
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

/** 解析可帶 BOM 的快照。格式錯誤或含有危險鍵時回傳 null。 */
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

export const RunSnapshotReadState = {
  Ok: 'ok',
  Empty: 'empty',
  Invalid: 'invalid',
} as const;

/** 讀取續玩資料的結果：區分「沒有資料」與「有資料但驗證失敗」，讓呼叫端能提示玩家。 */
export type RunSnapshotReadState = (typeof RunSnapshotReadState)[keyof typeof RunSnapshotReadState];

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

/** 將快照編成 JSON。若編碼結果無法通過 v1 驗證則拋出錯誤。 */
export function encodeRunSnapshot(snapshot: RunSnapshotV1): string {
  const json = JSON.stringify(snapshot);
  if (json === undefined || !decodeRunSnapshot(json)) throw new Error('無法序列化無效的 v1 快照。');
  return json;
}

/** 描述角色、遊戲模式及單局是否已結束，供判斷能否續玩。 */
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

/** 判斷是否允許保存單局。作弊局另依關卡與角色存活狀態判斷。 */
export function canCaptureRun(conditions: RunCaptureConditions): boolean {
  const stage = RUN_SNAPSHOT_STAGES.find(({ id }) => id === conditions.stage);
  if (conditions.cheated && (stage || conditions.stage === 'endless')) {
    return characterIdPattern.test(conditions.characterId) && !conditions.dead && !conditions.settled;
  }
  const enabled = conditions.stage === 'glast_rescue' ? conditions.story : !!stage && !('story' in stage) && !conditions.story;
  return !!enabled && characterIdPattern.test(conditions.characterId) &&
    conditions.characterId !== 'dev' && conditions.state !== 'over' &&
    !conditions.dead && !conditions.settled && !conditions.coop && !conditions.endless;
}

/** 保存戰鬥中的擊殺數與各技能的傷害統計。 */
interface RunDamageMaps {
  readonly killsBy: ReadonlyMap<string, number>;
  readonly dmgLog: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly dmgSince: ReadonlyMap<string, number>;
  readonly dmgMax: ReadonlyMap<string, number>;
}

/** 列出快照中須轉換為鍵值序列的戰鬥統計欄位。 */
type MapKeys = keyof RunDamageMaps;
/** 提供擷取快照前的單局狀態。物品與戰鬥統計仍使用 Map。 */
export interface RunSnapshotCapture extends Omit<RunSnapshotV1, MapKeys | 'v' | 'runItems' | 'savedAt' | 'hand'>,
  Partial<RunDamageMaps> {
  readonly runItems: ReadonlyMap<string, RunItemSnapshot>;
}

/** 記錄未完成的選牌與已扣除的開箱費用，供續玩恢復或退款。 */
export interface RunCaptureHand {
  readonly hand?: JsonRecord;
  readonly levelUp: boolean;
  readonly openingChest: boolean;
  readonly bankOpen: boolean;
  readonly openingCost: number;
}

/** 複製單局資料並保存有效手牌。若開箱尚未產生手牌，快照會退回費用。 */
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
  return cloneRunData(snapshot);
}

/** 還原有限數值的鍵值序列，忽略格式錯誤的項目及危險鍵。 */
function numericPairs(entries: readonly unknown[] = []): Map<string, number> {
  const result = new Map<string, number>();
  for (const entry of entries) {
    if (Array.isArray(entry) && typeof entry[0] === 'string' && !unsafeKeys.has(entry[0]) &&
      typeof entry[1] === 'number' && Number.isFinite(entry[1])) result.set(entry[0], entry[1]);
  }
  return result;
}

/** 提供獨立的快照副本及可供戰鬥使用的物品與統計索引。 */
export interface RestoredRunSnapshot extends RunDamageMaps {
  readonly snapshot: RunSnapshotV1;
  readonly runItems: ReadonlyMap<string, RunItemSnapshot>;
}

/** 複製快照並還原物品與傷害統計，避免續玩改寫原始資料。 */
export function restoreRunSnapshot(saved: RunSnapshotV1): RestoredRunSnapshot {
  const snapshot = cloneRunData(saved);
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

/** 將捨棄的單局結算為未通關，並保留已取得的獎勵。 */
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
