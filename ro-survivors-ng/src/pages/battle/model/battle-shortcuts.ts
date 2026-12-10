import { DIFFICULTY_PACE_OPTIONS, type DifficultyPace } from '@entities/difficulty';
import type { StoragePort } from '@shared/lib/storage';

const COMPACT_DROPS_KEY = 'ro-survivors:battle-compact-drops';

/** 由快捷面板切換的三種開關。 */
export type BattleShortcutToggle = 'compact' | 'autoPick' | 'autoChest' | 'autoDeity';

/** 依原作順序循環單機戰鬥的三種倍速。 */
export function nextBattleSpeed(speed: DifficultyPace): DifficultyPace {
  const index = (DIFFICULTY_PACE_OPTIONS.indexOf(speed) + 1) % DIFFICULTY_PACE_OPTIONS.length;
  return DIFFICULTY_PACE_OPTIONS[index] ?? 1;
}

/** 倍速只增加固定步的次數。步進回傳 false 時立即等待下一輪。 */
export function runBattleSteps(steps: number, step: () => boolean): void {
  for (let i = 0; i < steps; i++) {
    if (!step()) return;
  }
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
