/**
 * 無盡之塔本機重播紀錄儲存與決定性輸入編解碼（AD-8：只處理本機紀錄，零後端呼叫）。
 * 來源對齊：build/main-B5fPZH1M.js (`s9=[0.5,1,2,4,8,16]`、`ZA(runs)`、`Yp(ticks)`、`#demo-bar`)。
 */
import { isLoadoutRecord } from '@shared/lib/storage';
import type { StoragePort } from '@shared/lib/storage';
import type {
  LocalTowerReplay,
  TowerBestRecord,
  TowerReplayInputRun,
  TowerReplayPick,
} from './types';
import { nonNegativeInteger, plainRecord } from './types';

/** 本機重播儲存鍵（不納入原作 ro-survivors-save v1 匯出白名單）。 */
export const TOWER_REPLAY_STORAGE_KEY = 'ro-survivors.tower-replays.v1';

/** 每個角色最多保留的本機重播數，避免 localStorage 超限。 */
export const TOWER_REPLAY_MAX_PER_CHARACTER = 5;

/** 重播檢視器倍速清單（對應 bundle s9=[0.5, 1, 2, 4, 8, 16]）。 */
export const TOWER_DEMO_SPEEDS = [0.5, 1, 2, 4, 8, 16] as const;
export type TowerDemoSpeed = (typeof TOWER_DEMO_SPEEDS)[number];

/** 將移動輸入量化至 -1 | 0 | 1，供決定性重播壓縮。 */
export function quantizeReplayAxis(value: number): -1 | 0 | 1 {
  if (value > 0.25) return 1;
  if (value < -0.25) return -1;
  return 0;
}

/** 逐 tick 附加移動輸入至 RLE 陣列（就地合併相鄰相同方向）。 */
export function appendReplayInput(
  runs: TowerReplayInputRun[],
  moveX: number,
  moveY: number,
): void {
  const qx = quantizeReplayAxis(moveX);
  const qy = quantizeReplayAxis(moveY);
  const last = runs[runs.length - 1];
  if (last && last.moveX === qx && last.moveY === qy) {
    runs[runs.length - 1] = { moveX: qx, moveY: qy, ticks: last.ticks + 1 };
    return;
  }
  runs.push({ moveX: qx, moveY: qy, ticks: 1 });
}

/** 計算 RLE 序列總 tick 數（對齊 bundle ZA）。 */
export function totalReplayTicks(runs: readonly TowerReplayInputRun[]): number {
  let total = 0;
  for (const run of runs) total += run.ticks;
  return total;
}

/** 依指定 tick 取出當幀重播移動輸入。 */
export function sampleReplayInputAtTick(
  runs: readonly TowerReplayInputRun[],
  tick: number,
): { readonly moveX: number; readonly moveY: number } {
  let cursor = 0;
  for (const run of runs) {
    if (tick < cursor + run.ticks) {
      return { moveX: run.moveX, moveY: run.moveY };
    }
    cursor += run.ticks;
  }
  return { moveX: 0, moveY: 0 };
}

/** 將 tick 數格式化為 `m:ss`（對齊 bundle Yp，預設 30 Hz）。 */
export function formatReplayClock(ticks: number, stepSec = 1 / 30): string {
  const whole = Math.max(0, Math.floor(ticks * stepSec));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function parseRuns(raw: unknown): TowerReplayInputRun[] {
  if (!Array.isArray(raw)) return [];
  const runs: TowerReplayInputRun[] = [];
  for (const entry of raw) {
    if (!plainRecord(entry)) continue;
    const mx = entry['moveX'];
    const my = entry['moveY'];
    const ticks = entry['ticks'];
    if (
      (mx === -1 || mx === 0 || mx === 1) &&
      (my === -1 || my === 0 || my === 1) &&
      nonNegativeInteger(ticks) &&
      ticks > 0
    ) {
      runs.push({ moveX: mx, moveY: my, ticks });
    }
  }
  return runs;
}

function parsePicks(raw: unknown): TowerReplayPick[] {
  if (!Array.isArray(raw)) return [];
  const picks: TowerReplayPick[] = [];
  for (const entry of raw) {
    if (!plainRecord(entry)) continue;
    const tick = entry['tick'];
    const choiceIndex = entry['choiceIndex'];
    if (nonNegativeInteger(tick) && nonNegativeInteger(choiceIndex)) {
      picks.push({ tick, choiceIndex });
    }
  }
  return picks;
}

function parseNumericRecord(raw: unknown): Record<string, number> {
  if (!plainRecord(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

/** 清除早於目前首領規則的重播。若資料已乾淨則不寫入。 */
export function removeOutdatedTowerReplays(storage: StoragePort, currentBossRules: number): void {
  try {
    const original: unknown = JSON.parse(storage.read(TOWER_REPLAY_STORAGE_KEY) ?? 'null');
    if (!Array.isArray(original)) return;
    const retained = original.filter((entry: unknown) => !plainRecord(entry) ||
      (nonNegativeInteger(entry['bossTreeRules']) && entry['bossTreeRules'] >= currentBossRules));
    if (retained.length === original.length) return;
    if (retained.length > 0) storage.write(TOWER_REPLAY_STORAGE_KEY, JSON.stringify(retained));
    else storage.remove(TOWER_REPLAY_STORAGE_KEY);
  } catch {
    // 讀寫失敗時保留原資料。下次開啟廣場或重播時再試。
  }
}

/** 驗證並正規化本機重播清單。 */
export function parseLocalTowerReplays(raw: string | null): readonly LocalTowerReplay[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const list: LocalTowerReplay[] = [];
    for (const item of parsed) {
      if (!plainRecord(item)) continue;
      if (
        typeof item['id'] !== 'string' ||
        typeof item['characterId'] !== 'string' ||
        (item['affixPoolRules'] !== undefined && !nonNegativeInteger(item['affixPoolRules'])) ||
        (item['skillLevelAffixRules'] !== undefined && !nonNegativeInteger(item['skillLevelAffixRules'])) ||
        (item['affixLoadout'] !== undefined && !isLoadoutRecord(item['affixLoadout'])) ||
        typeof item['characterName'] !== 'string' ||
        typeof item['job'] !== 'string' ||
        !nonNegativeInteger(item['startFloor']) ||
        !nonNegativeInteger(item['maxFloor']) ||
        !nonNegativeInteger(item['floorReached']) ||
        !nonNegativeInteger(item['score']) ||
        typeof item['seed'] !== 'number' ||
        !Number.isFinite(item['seed'])
      ) {
        continue;
      }
      const runs = parseRuns(item['runs']);
      const picks = parsePicks(item['picks']);
      const totalTicks = nonNegativeInteger(item['totalTicks']) ? item['totalTicks'] : totalReplayTicks(runs);
      const rawBuild = plainRecord(item['build']) ? item['build'] : {};
      list.push({
        id: item['id'],
        characterId: item['characterId'],
        characterName: item['characterName'],
        job: item['job'],
        ...(typeof item['promotion'] === 'string' ? { promotion: item['promotion'] } : {}),
        startedAt: typeof item['startedAt'] === 'number' && Number.isFinite(item['startedAt']) ? item['startedAt'] : 0,
        startFloor: Math.max(1, item['startFloor']),
        maxFloor: Math.max(1, item['maxFloor']),
        floorReached: item['floorReached'],
        score: item['score'],
        seed: item['seed'] >>> 0,
        ...(nonNegativeInteger(item['bossTreeRules']) ? { bossTreeRules: item['bossTreeRules'] } : {}),
        ...(item['tickRate'] === 30 || item['tickRate'] === 60 ? { tickRate: item['tickRate'] } : {}),
        ...(item['overflowRules'] === 1 ? { overflowRules: 1 } : {}),
        ...(item['skillPoolRules'] === 1 ? { skillPoolRules: 1 } : {}),
        ...(item['earlyExpRules'] === 1 ? { earlyExpRules: 1 } : {}),
        ...(item['stageMixPoolRules'] === 1 ? { stageMixPoolRules: 1 } : {}),
        ...(item['nativeEncounterRules'] === 1 ? { nativeEncounterRules: 1 } : {}),
        ...(item['monsterScalingRules'] === 1 ? { monsterScalingRules: 1 } : {}),
        ...(item['standaloneBalanceRules'] === 1 ? { standaloneBalanceRules: 1 } : {}),
        ...(item['expansionGearRules'] === 1 ? { expansionGearRules: 1 } : {}),
        ...(item['projectileTargetsRules'] === 1 ? { projectileTargetsRules: 1 } : {}),
        ...(item['multiTargetRules'] === 1 ? { multiTargetRules: 1 } : {}),
        ...(item['skillAtomsRules'] === 1 || item['skillAtomsRules'] === 2 ||
            item['skillAtomsRules'] === 3 || item['skillAtomsRules'] === 4
          ? { skillAtomsRules: item['skillAtomsRules'] } : {}),
        ...(item['stageRampRules'] === 1 ? { stageRampRules: 1 } : {}),
        ...(item['damagePotionRules'] === 1 ? { damagePotionRules: 1 } : {}),
        ...(item['deityCombatRules'] === 1 ? { deityCombatRules: 1 } : {}),
        ...(nonNegativeInteger(item['affixPoolRules']) ? { affixPoolRules: item['affixPoolRules'] } : {}),
        ...(item['affixTierRules'] === 1 ? { affixTierRules: 1 } : {}),
        ...(item['gearEffectRules'] === 1 || item['gearEffectRules'] === 2
          ? { gearEffectRules: item['gearEffectRules'] } : {}),
        ...(nonNegativeInteger(item['skillLevelAffixRules']) ? { skillLevelAffixRules: item['skillLevelAffixRules'] } : {}),
        ...(item['chestRerollRules'] === 1 ? { chestRerollRules: 1 } : {}),
        ...(isLoadoutRecord(item['affixLoadout']) ? { affixLoadout: item['affixLoadout'] } : {}),
        ...(item['bossLootRules'] === 1 ? { bossLootRules: 1 } : {}),
        ...(item['zeroDamageSkillRules'] === 1 ? { zeroDamageSkillRules: 1 } : {}),
        ...(item['deadTargetMultiHitRules'] === 1 ? { deadTargetMultiHitRules: 1 } : {}),
        ...(item['meatPickupRules'] === 1 ? { meatPickupRules: 1 } : {}),
        ...(item['relicRuneRules'] === 1 ? { relicRuneRules: 1 } : {}),
        totalTicks,
        runs,
        picks,
        build: {
          level: nonNegativeInteger(rawBuild['level']) ? rawBuild['level'] : 1,
          jobLevel: nonNegativeInteger(rawBuild['jobLevel']) ? rawBuild['jobLevel'] : 1,
          stats: parseNumericRecord(rawBuild['stats']),
          talents: parseNumericRecord(rawBuild['talents']),
          skills: Array.isArray(rawBuild['skills'])
            ? rawBuild['skills'].filter((s): s is string => typeof s === 'string')
            : [],
          towerUps: parseNumericRecord(rawBuild['towerUps']),
          equippedItemIds: Array.isArray(rawBuild['equippedItemIds'])
            ? rawBuild['equippedItemIds'].filter((id): id is number => nonNegativeInteger(id))
            : [],
        },
      });
    }
    return list;
  } catch {
    return [];
  }
}

export function readLocalTowerReplays(storage: StoragePort): readonly LocalTowerReplay[] {
  try {
    return parseLocalTowerReplays(storage.read(TOWER_REPLAY_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function findLocalTowerReplay(
  storage: StoragePort,
  replayId: string,
): LocalTowerReplay | undefined {
  return readLocalTowerReplays(storage).find((entry) => entry.id === replayId);
}

/** 儲存一筆本機重播，依樓層／分數／時間排序並對同角色保留前 N 筆。 */
export function saveLocalTowerReplay(
  storage: StoragePort,
  replay: LocalTowerReplay,
  maxPerCharacter = TOWER_REPLAY_MAX_PER_CHARACTER,
): readonly LocalTowerReplay[] {
  const existing = readLocalTowerReplays(storage).filter((entry) => entry.id !== replay.id);
  const combined = [replay, ...existing];
  const byChar = new Map<string, LocalTowerReplay[]>();
  for (const item of combined) {
    const bucket = byChar.get(item.characterId) ?? [];
    bucket.push(item);
    byChar.set(item.characterId, bucket);
  }
  const kept: LocalTowerReplay[] = [];
  for (const bucket of byChar.values()) {
    bucket.sort((a, b) =>
      b.floorReached - a.floorReached || b.score - a.score || b.startedAt - a.startedAt,
    );
    kept.push(...bucket.slice(0, maxPerCharacter));
  }
  kept.sort((a, b) => b.startedAt - a.startedAt);
  storage.write(TOWER_REPLAY_STORAGE_KEY, JSON.stringify(kept));
  return kept;
}

/** 依本機重播紀錄計算指定角色的最佳紀錄摘要。 */
export function bestTowerRecordForCharacter(
  replays: readonly LocalTowerReplay[],
  characterId: string,
): TowerBestRecord | undefined {
  const mine = replays.filter((r) => r.characterId === characterId);
  if (!mine.length) return undefined;
  const best = [...mine].sort((a, b) => b.floorReached - a.floorReached || b.score - a.score)[0]!;
  return {
    characterId,
    floor: best.floorReached,
    score: best.score,
    clearedAt: best.startedAt,
  };
}
