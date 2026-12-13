import type { DifficultyPace } from '../difficulty/difficulty.constants';
import { BattlePhase } from './battle-input';
import type { BattleState } from './battle-state';
import type { BattleSummary } from './battle-summary';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleRunControls = Pick<BattleSimulationContext,
  | 'autoSelectChests' | 'autoSelectDeity' | 'autoSelectSkills' | 'difficulty' | 'events' | 'finishBattle' | 'getState'
  | 'phase' | 'resolveAutomaticPicker' | 'summary'
>;

/** 排入呈現層的鏡頭震動事件。 */
export function emitShake(this: BattleRunControls, durationMs: number, magnitude: number): void {
  this.events.push({ type: 'shake', durationMs, magnitude });
}

/** 設定單機關卡倍速，並讓快照記錄目前的 difficulty.pace。 */
export function setBattleSpeed(this: BattleRunControls, pace: DifficultyPace): BattleState {
  this.difficulty = { ...this.difficulty, pace };
  return this.getState();
}

/** 啟用後，使用已產生的選項處理目前及之後的一般升級選單。 */
export function setAutoSelectSkills(this: BattleRunControls, value: boolean): BattleState {
  this.autoSelectSkills = value;
  if (value) this.resolveAutomaticPicker();
  return this.getState();
}

/** 啟用後，自動選取相容的寶箱獎勵，保留需要替換的寶箱選單。 */
export function setAutoSelectChests(this: BattleRunControls, value: boolean): BattleState {
  this.autoSelectChests = value;
  if (value) this.resolveAutomaticPicker();
  return this.getState();
}

/** 依原作使用獨立開關，自動選擇已出現或待選的神祇。 */
export function setAutoSelectDeity(this: BattleRunControls, value: boolean): BattleState {
  this.autoSelectDeity = value;
  if (value) this.resolveAutomaticPicker();
  return this.getState();
}

/** 在進行中與暫停狀態之間切換。 */
export function setPaused(this: BattleRunControls, paused: boolean): BattleState {
  if (paused && this.phase === BattlePhase.Running) {
    this.phase = 'paused';
  } else if (!paused && this.phase === BattlePhase.Paused) {
    this.phase = 'running';
  }
  return this.getState();
}

/** 放棄本局並回傳結算摘要。 */
export function abort(this: BattleRunControls): BattleSummary {
  if (this.summary) return this.summary;
  this.finishBattle(false, true);
  return this.summary!;
}
