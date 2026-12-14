import { expectTypeOf, it } from 'vitest';
import type { ArenaEvent, ArenaFrame } from '@game/presentation';
import type { BattleEvent, BattleInitConfig, BattleInput, BattleSimulator, BattleState } from '@game/stages';
import type { BattleSessionHost } from './battle-session-host';
import type { BattleArenaHooks } from './battle-arena-session';

it('正式頁可保留既有開局設定、事件欄位與固定步輸入', () => {
  /** 從正式宿主的掛載參數取得實際開局契約。 */
  type ExpeditionInit = Parameters<BattleSessionHost['createSession']>[1]['config'];
  /** 核對宿主提供的操作，讓頁面選卡、暫停及指令不依賴具體模擬器。 */
  type Operations = Pick<BattleSimulator,
    'setPaused' | 'choosePickerOption' | 'rerollPicker' | 'rerollCard' | 'banishPickerOption' |
    'banishUpgrade' | 'focusPickerOption' | 'setAutoSelectSkills' | 'setAutoSelectChests' |
    'setAutoSelectDeity' | 'openBankedPicker' | 'openSkillDeityPicker' | 'chooseSkillDeity' | 'applyCheat'>;
  expectTypeOf<NonNullable<ReturnType<BattleSessionHost['createSession']>['simulator']>>().toExtend<Operations>();
  expectTypeOf<ExpeditionInit>().toEqualTypeOf<BattleInitConfig>();
  expectTypeOf<Parameters<BattleSimulator['step']>[1]>().toEqualTypeOf<BattleInput>();
  expectTypeOf<Parameters<BattleArenaHooks['onBattleEvents']>[0][number]>().toEqualTypeOf<BattleEvent>();
  expectTypeOf<BattleEvent>().toExtend<ArenaEvent<BattleEvent>>();
  expectTypeOf<BattleState>().toExtend<ArenaFrame<BattleState>>();
  expectTypeOf<ArenaFrame<BattleState>['wave']['stageId']>().toEqualTypeOf<BattleState['wave']['stageId']>();
  expectTypeOf<ReturnType<BattleSimulator['step']>>().toEqualTypeOf<BattleState>();
});
