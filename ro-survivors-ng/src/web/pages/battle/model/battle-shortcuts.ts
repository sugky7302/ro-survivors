import { DIFFICULTY_PACE_OPTIONS, type DifficultyPace } from '@game/stages';
import type { StoragePort } from '@web/adapters/storage';

const COMPACT_DROPS_KEY = 'ro-survivors:battle-compact-drops';

export const BattleShortcutToggle = {
  Compact: 'compact',
  AutoPick: 'autoPick',
  AutoChest: 'autoChest',
  AutoDeity: 'autoDeity',
} as const;

/** 由戰鬥快捷面板切換的四種偏好設定。 */
export type BattleShortcutToggle = (typeof BattleShortcutToggle)[keyof typeof BattleShortcutToggle];

/** 依原作順序循環單機戰鬥的三種倍速。 */
export function nextBattleSpeed(speed: DifficultyPace): DifficultyPace {
  const index = (DIFFICULTY_PACE_OPTIONS.indexOf(speed) + 1) % DIFFICULTY_PACE_OPTIONS.length;
  return DIFFICULTY_PACE_OPTIONS[index] ?? 1;
}

/** 讀取原作的跨局掉落展示設定。儲存空間不可用時預設關閉。 */
export function readCompactDrops(storage: StoragePort): boolean {
  try {
    return storage.read(COMPACT_DROPS_KEY) === '1';
  } catch {
    return false;
  }
}

/** 保存跨局設定。若瀏覽器拒絕寫入，頁面仍可保留當前設定。 */
export function writeCompactDrops(storage: StoragePort, value: boolean): void {
  try {
    storage.write(COMPACT_DROPS_KEY, value ? '1' : '0');
  } catch {
    // 儲存空間不可用時，畫面上的開關仍可操作。
  }
}
