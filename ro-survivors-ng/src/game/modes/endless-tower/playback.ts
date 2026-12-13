import { createLcg } from '@engine';
import type { BattleInitConfig } from '../../runtime/battle-init';
import { BattlePhase } from '../../runtime/battle-input';
import type { BattleState } from '../../runtime/battle-state';
import type { BattleSimulator } from '../../runtime/simulator';
import { sampleReplayInputAtTick } from './replay.rules';
import type { LocalTowerReplay } from './tower.types';

/** 保存單次播放的輸入位置。播放與跳轉只更新模擬器，不讀取即時操作或發放獎勵。 */
export class TowerPlayback {
  private pickCursor = 0;
  private currentTick = 0;
  private accumulated = 0;
  private state: BattleState;

  /** 使用已依錄製版本初始化的模擬器。向後跳轉時以相同的設定與種子重建。 */
  constructor(
    private readonly recording: LocalTowerReplay,
    private readonly simulator: BattleSimulator,
    private readonly base: BattleInitConfig,
    initial: BattleState,
  ) {
    this.state = initial;
  }

  /** 已播放的錄製步數，供宿主同步進度條。 */
  get tick(): number { return this.currentTick; }

  /** 回報已套用的錄製選卡數。倒轉後只計入目前步數以前的選卡。 */
  get consumedPicks(): number { return this.pickCursor; }

  /** 保留尚未湊足一個錄製步的時間，供宿主做畫面插值。 */
  get remainder(): number { return this.accumulated; }

  /** 將宿主固定步換算為錄製步。早期錄製沒有頻率欄位，每秒播放 30 步。 */
  ticksPerStep(speed: number, simulationHz: number): number {
    return speed * (this.recording.tickRate ?? 30) / simulationHz;
  }

  /** 依播放倍率推進一次固定步，累積量至多保留 48 步。 */
  advance(speed: number, simulationHz: number): BattleState {
    this.accumulated = Math.min(48, this.accumulated + this.ticksPerStep(speed, simulationHz));
    while (this.accumulated >= 1 && this.tick < this.recording.totalTicks && !this.state.summary) {
      this.accumulated -= 1;
      this.state = this.advanceTick(this.state);
    }
    return this.state;
  }

  /** 向前補播或從起點重播，抵達結算或錄製終點時停止。 */
  seek(targetTick: number): BattleState {
    const { totalTicks, seed } = this.recording;
    const target = Math.max(0, Math.min(totalTicks, Math.trunc(targetTick)));
    if (target < this.tick) {
      this.state = this.simulator.init({ ...this.base, seed, rng: createLcg(seed) });
      this.currentTick = 0;
      this.pickCursor = 0;
    }
    while (this.tick < target && !this.state.summary) this.state = this.advanceTick(this.state);
    this.accumulated = 0;
    return this.state;
  }

  /** 先套用本步以前的選卡，再以錄製步長執行方向輸入。舊重播缺少選擇時使用第一項。 */
  private advanceTick(state: BattleState): BattleState {
    const { picks, runs, tickRate } = this.recording;
    while (state.phase === BattlePhase.Picker && this.pickCursor < picks.length) {
      const pick = picks[this.pickCursor]!;
      if (pick.tick > this.tick) break;
      this.pickCursor++;
      state = this.simulator.choosePickerOption(pick.choiceIndex);
    }
    if (state.phase === BattlePhase.Picker) this.simulator.choosePickerOption(0);
    const { moveX, moveY } = sampleReplayInputAtTick(runs, this.tick);
    const next = this.simulator.step(1000 / (tickRate ?? 30), { moveX, moveY });
    this.currentTick++;
    return next;
  }
}
