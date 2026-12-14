import type { BattleState } from './battle-state';
import type { BattleSimulator } from './simulator';

/** 舊版命令只讀目前畫面，不能寫入戰鬥狀態或消耗亂數。 */
type LegacyView = Pick<BattleSimulator, 'getState'>;

/**
 * 舊技能程式仍會查詢階級。所有場次都使用沒有進化的基礎技能。
 * TODO: TASK.md T23 - 移除舊局技能解碼後一併刪除階級回呼。
 */
export function deityRankFor(_skillId: string): number {
  return 0;
}

// 舊版命令與重播保留相同介面，不能改變目前手牌或消耗亂數。
/** 忽略舊版開啟神祇視窗的命令。 */
export function openSkillDeityPicker(this: LegacyView): BattleState {
  return this.getState();
}

/** 忽略舊版技能進化命令，不影響已學技能。 */
export function chooseSkillDeity(this: LegacyView, _skillId: string): BattleState {
  return this.getState();
}

/** 接受舊介面的神祇開關，保持現有手牌與自動選卡設定。 */
export function setAutoSelectDeity(this: LegacyView, _value: boolean): BattleState {
  return this.getState();
}
