import { expectTypeOf, it } from 'vitest';

import {
  type ArenaConfig,
  type ArenaEvent,
  type ArenaFrame,
  type ArenaInput,
  type ArenaOperations,
  type BattleEvent,
  type BattleInitConfig,
  type BattleInput,
  type BattleSimulator,
  type BattleState,
} from '@widgets/battle-arena';


it('正式頁可保留既有開局設定、事件欄位與固定步輸入', () => {
  /** 在正式頁綁定目前的完整開局設定。 */
  type ExpeditionInit = Extract<ArenaConfig<BattleInitConfig>, { mode: 'expedition' }>['init'];
  expectTypeOf<ExpeditionInit>().toEqualTypeOf<BattleInitConfig>();
  expectTypeOf<ArenaInput>().toEqualTypeOf<BattleInput>();
  expectTypeOf<BattleEvent>().toExtend<ArenaEvent<BattleEvent>>();
  expectTypeOf<BattleState>().toExtend<ArenaFrame<BattleState>>();
  expectTypeOf<ArenaFrame<BattleState>['wave']['stageId']>().toEqualTypeOf<BattleState['wave']['stageId']>();
  expectTypeOf<BattleSimulator>().toExtend<Omit<ArenaOperations<BattleState, BattleEvent>,
    'step' | 'dispose'>>();
});
