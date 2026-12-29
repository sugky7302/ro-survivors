import type { BattleEvent } from './battle-event';
import type { BattlePickupState } from '../loot/pickup-state';

/** 以死亡事件標記當步新增的地上物。只供當局畫面使用。 */
export const deathPickups = new WeakMap<BattleEvent, readonly BattlePickupState[]>();

/** 連結拾取或開箱衍生的事件，用於對齊該件地上物的吸取畫面。 */
export const pickupEventSource = new WeakMap<BattleEvent, BattlePickupState['id']>();

/** 單體技能已致死，但傷害浮字另有接觸時間。近戰時間軸已接管的事件不使用此資料。 */
export const fatalFeedback = new WeakMap<BattleEvent, {
  readonly event: Extract<BattleEvent, { type: 'damage' }>;
  readonly delayMs: number;
}>();
