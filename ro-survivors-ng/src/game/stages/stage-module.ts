import type { BossAtom } from '../monsters/boss-trees.schema';
import type { MonsterDef } from '../monsters/monsters.schema';
import type { StageWaveDefinition } from './stages.schema';

import type { BossAtomHost } from '../bosses/boss-atom-queue';
import type { BattleMonsterState } from '../monsters/monster-state';
import type { BattleState } from '../runtime/battle-state';
import type { StoryController, StoryMap } from '../story/story-runtime';
import type {
  StageRules, StageStory, StageEncounterHost as EncounterHost, StageCueHost as CueHost,
  StageEncounterHooks as EncounterHooks, StageSpawningHooks as SpawningHooks, StageSnapshotHooks as SnapshotHooks,
} from './rules';

export type { StageBossSpawnHost, StageHordeSpawnHost, StageMinimapArea, StageExpeditionRules } from './rules';

/** 以目前的怪物實例接合劇情演出。 */
export type StageEncounterHost = EncounterHost<BattleMonsterState>;
/** 將演員建立工作交回模擬器，維持實體編號順序。 */
export type StageCueHost = CueHost<BattleMonsterState>;
/** 將首領排程器連接至關卡能力。 */
export type StageEncounterHooks = EncounterHooks<BattleMonsterState, BossAtom, BossAtomHost>;
/** 使用目前的魔物表與波次資料建立遭遇。 */
export type StageSpawningHooks = SpawningHooks<MonsterDef, StageWaveDefinition>;
/** 續玩時交還當局的控制器與戰鬥狀態。 */
export type StageSnapshotHooks = SnapshotHooks<StoryController, BattleState>;

/** 將單局的怪物、排程器和故事控制器綁定到關卡規則。 */
export type StageModule = StageRules<
  StageSpawningHooks, StageStory<StoryMap, StoryController>, StageEncounterHooks, StageSnapshotHooks
>;
