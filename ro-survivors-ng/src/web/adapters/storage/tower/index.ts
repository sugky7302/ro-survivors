import {
  TOWER_REPLAY_MAX_PER_CHARACTER,
  TOWER_REPLAY_STORAGE_KEY,
  TOWER_SPEED_STORAGE_KEY,
  mergeLocalTowerReplay,
  parseLocalTowerReplays,
  pruneTowerReplays,
  type LocalTowerReplay,
  type TowerSpeed,
} from '@game/stages';
import type { StoragePort } from '../storage-port';

/** 讀取塔內倍速偏好（預設 1x）。 */
export function readTowerSpeed(storage: StoragePort): TowerSpeed {
  try {
    const raw = Number(storage.read(TOWER_SPEED_STORAGE_KEY));
    return raw === 2 || raw === 4 ? raw : 1;
  } catch {
    return 1;
  }
}

/** 寫入塔內倍速偏好至 `ro-survivors:tower-speed`。 */
export function writeTowerSpeed(storage: StoragePort, speed: TowerSpeed): void {
  storage.write(TOWER_SPEED_STORAGE_KEY, String(speed));
}

/** 清除早於目前首領規則的重播。若資料已乾淨則不寫入。 */
export function removeOutdatedTowerReplays(storage: StoragePort, currentBossRules: number): void {
  try {
    const original: unknown = JSON.parse(storage.read(TOWER_REPLAY_STORAGE_KEY) ?? 'null');
    const retained = pruneTowerReplays(original, currentBossRules);
    if (!retained) return;
    if (retained.length > 0) storage.write(TOWER_REPLAY_STORAGE_KEY, JSON.stringify(retained));
    else storage.remove(TOWER_REPLAY_STORAGE_KEY);
  } catch {
    // 讀寫失敗時保留原資料。下次開啟廣場或重播時再試。
  }
}

/** 讀取通過驗證的本機重播。無法存取時回傳空清單。 */
export function readLocalTowerReplays(storage: StoragePort): readonly LocalTowerReplay[] {
  try {
    return parseLocalTowerReplays(storage.read(TOWER_REPLAY_STORAGE_KEY));
  } catch {
    return [];
  }
}

/** 依識別碼取得本機重播。紀錄不存在或無法讀取時回傳 undefined。 */
export function findLocalTowerReplay(
  storage: StoragePort,
  replayId: string,
): LocalTowerReplay | undefined {
  return readLocalTowerReplays(storage).find((entry) => entry.id === replayId);
}

/** 儲存一筆本機重播，依樓層／分數／時間排序並對同角色保留前 N 筆。寫入失敗時拋出錯誤。 */
export function saveLocalTowerReplay(
  storage: StoragePort,
  replay: LocalTowerReplay,
  maxPerCharacter = TOWER_REPLAY_MAX_PER_CHARACTER,
): readonly LocalTowerReplay[] {
  const kept = mergeLocalTowerReplay(readLocalTowerReplays(storage), replay, maxPerCharacter);
  storage.write(TOWER_REPLAY_STORAGE_KEY, JSON.stringify(kept));
  return kept;
}
