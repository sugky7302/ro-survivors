import type { RuntimeMonster } from '../../spawning/wave-spawner';
import type { BossAtomTask } from '../boss-atom-queue';
import type { BossAttackHost, TreeBinding, Brain, BossBattleState } from '../boss-state';

/** 同一輪到期工作共用的戰況。處理函式不得把它寫入排程或存檔。 */
export interface ResolutionFrame {
  readonly monster: RuntimeMonster;
  readonly brain: Brain;
  readonly tree: TreeBinding;
  readonly host: BossAttackHost;
  readonly battle: BossBattleState;
}

/** 直接以存檔工作型別建立索引，讓每個處理函式只接收對應的欄位。 */
export type TaskByType = { [Task in BossAtomTask as Task['type']]: Task };

/** 新增工作時必須提供處理函式，否則完整的分派表無法通過型別檢查。 */
export type TaskHandlers = {
  readonly [K in keyof TaskByType]: (task: TaskByType[K], frame: ResolutionFrame) => void;
};
