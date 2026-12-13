import type { CombatEvent } from './combat';
import type { SkillEvent } from './skills';
import type { LootEvent } from './loot';
import type { StoryEvent } from './story';

/** 單局依產生順序交付的事件。顯示端只讀取事件，不以訂閱次序推進模擬。 */
export type BattleEvent = CombatEvent | SkillEvent | LootEvent | StoryEvent;
