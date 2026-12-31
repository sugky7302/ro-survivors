import type { PracticeTargets } from '../modes/training/practice-targets';
import type { BattleStatBreakdownRow } from '../characters/stats/stats.types';
import type { AttackSpeedRow } from '../combat/attack-speed';
import type { DifficultyPace } from '../difficulty/difficulty.constants';
import type { BattleEvent } from '../events/battle-event';
import type { PickerEffectPreview, BattlePickerChoice } from '../progression/picker-state';
import type { BattleTestMonsterSpec, BattleInitConfig } from './battle-init';
import type { BattleInput } from './battle-input';
import type { BattleState } from './battle-state';
import type { BattleSummary } from './battle-summary';
import type { BattleDebugCommand } from './debug-command';
import type { RoomTrackSkill } from './room-tracks';
import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import type { BattleSkillTooltipStats, BattleSkillUpgradeEntry } from '../skills/skill-state';

/** 戰鬥模擬器公開介面（純 TypeScript 類別實作）。 */
export interface BattleSimulator {
  /** 只有訓練局接受靶位操作。 */
  readonly training?: Pick<PracticeTargets, 'replace' | 'requestedCount'>;
  /** 執行驗證過的局內指令。失敗時回傳系統訊息 key。 */
  applyCheat(command: BattleDebugCommand): string | null;
  /** 初始化新的一場戰鬥。 */
  init(config: BattleInitConfig): BattleState;
  /** 清房後進入所選房間。只有一般房可指定商店，商店進場即開放北門。 */
  enterRoom?(kind: 'fight' | 'pursuit' | 'boss', index: number, threat: number, doorCount?: number,
    options?: { readonly shop?: boolean }): BattleState;
  /** 清除當次練習與未到期的測試命中。離開商店後呼叫不影響戰鬥。 */
  resetRoomDummy?(): BattleState;
  /** 確認王房獎勵後結算本關，重複呼叫不重複發獎。 */
  finishRooms?(): BattleState;
  /** 試玩戰鬥中使用消耗品。只有生效時才回傳 true 供介面扣除數量。 */
  useRoomItem?(id: 'heal' | 'speed' | 'freeze'): boolean;
  /** 以試玩軌道的順序與強化更新本局技能。 */
  setRoomTracks?(skills: readonly RoomTrackSkill[]): void;
  /** 推進固定步長模擬（dtMs 單位為毫秒，內部會夾限單步上限避免數值爆走）。 */
  step(dtMs: number, input: BattleInput): BattleState;
  /** 倍速中間步不生成畫面。宿主中斷時須以 getState 取得完整結果。 */
  stepIntermediate?(dtMs: number, input: BattleInput): { x: number; y: number; phase: BattleState['phase'] };
  /** 取得目前唯讀戰鬥狀態。 */
  getState(): BattleState;
  /** 角色資訊視窗的四欄分項（角色自帶／裝備／局內／總計），總計等於戰鬥實際值。 */
  statBreakdown(): readonly BattleStatBreakdownRow[];
  /** 使用同一份基準值建立面板與普攻分項。 */
  statWindowBreakdown(): {
    rows: readonly BattleStatBreakdownRow[];
    damage: import('../characters/stats/compute-battle-stats').BattleLoadoutSummary['damageSources'] & {
      readonly total: number;
    };
    timings: readonly ({ readonly id: string } & import('../combat/cast-time').CastPhases)[];
    speed: ReturnType<BattleSimulator['attackSpeedBreakdown']>;
  };
  /** 角色資訊視窗的攻擊速度（ASPD）分項；沒有普攻槽或未啟用溢出規則時回傳 null。 */
  attackSpeedBreakdown(): {
    readonly row: AttackSpeedRow;
    /** 角色自帶階段的每秒普攻次數。 */
    readonly baseAttacksPerSecond: number;
    /** 戰鬥實際使用的每秒普攻次數。 */
    readonly attacksPerSecond: number;
    /** 逾時普攻換來的傷害倍率；未溢出時省略。 */
    readonly overflowDamageMultiplier?: number;
  } | null;
  /** 預覽目前選項的數值差異，無可比較資料時回傳 undefined。 */
  previewPickerChoice(choice: BattlePickerChoice): PickerEffectPreview | undefined;
  /** 已習得的主動技能可查詢目前戰鬥數值。 */
  getSkillTooltipStats(skillId: string): BattleSkillTooltipStats | undefined;
  /** 本局已選、作用在該技能上的天賦（技能強化卡）。 */
  getSharedSkillUpgrades(skillId: string): {
    readonly history: readonly BattleSkillUpgradeEntry[]; readonly damage: number;
    readonly groups: readonly { readonly skillId: string; readonly talentNameKey?: string; readonly history: readonly BattleSkillUpgradeEntry[]; readonly damage: number }[];
  };
  getSkillTalents(skillId: string): readonly { readonly id: string; readonly nameKey: string; readonly descriptionKey: string; readonly count?: number }[];
  /** 取出並清空自上次呼叫以來累積的所有渲染／音效／HUD 事件。 */
  drainEvents(): readonly BattleEvent[];
  /** 在 picker 階段選擇指定索引的選項。 */
  choosePickerOption(index: number): BattleState;
  /** 重骰目前升級選項（消耗 1 次 reroll）。 */
  rerollPicker(): BattleState;
  /** 原作 rerollCard：單卡重抽（消耗 1 次 reroll）。 */
  rerollCard(index: number): BattleState;
  /** 禁用指定索引的選項（消耗 1 次 banish）。 */
  banishPickerOption(index: number): BattleState;
  /** 原作 banishUpgrade：單項強化放逐（消耗 1 次 banish）。 */
  banishUpgrade(index: number): BattleState;
  /** 鎖定關注指定索引的選項（消耗 1 次 focus，提升後續權重）。 */
  focusPickerOption(index: number): BattleState;
  /** 設定單機關卡倍速，供頁面調度固定步進。 */
  setBattleSpeed(pace: DifficultyPace): BattleState;
  /** 回報交給畫面之前需要暫停模擬的掉落展示。 */
  hasPendingDropReveal(): boolean;
  /** 原作 autoPick：自動選取目前與之後的一般升級卡。 */
  setAutoSelectSkills(value: boolean): BattleState;
  /** 原作 autoChest：自動寶箱。 */
  setAutoSelectChests(value: boolean): BattleState;
  /** 手動開啟累積升級（Bank）選單。 */
  openBankedPicker(): BattleState;
  /** 切換暫停／繼續（僅在 running 與 paused 間切換）。 */
  setPaused(paused: boolean): BattleState;
  /** 主動放棄本場戰鬥並產出失敗結算摘要。 */
  abort(): BattleSummary;
  /** 城堡授予覺醒時立即更新本局體質。永久紀錄由通關結算寫入。 */
  awakenStoryPlayer(): BattleState;
  /** 劇情移動玩家後回傳更新的戰況。 */
  moveStoryPlayer(x: number, y: number): BattleState;
  /** 依劇情指定的位置生成首領，沿用本局的實體編號。 */
  spawnStoryBoss(id: string, x: number, y: number): BattleState;
  /** 依序播放城堡首領的預備或命中演出。 */
  playStoryHighOrcCue(phase: 'windup' | 'impact', x: number, y: number): BattleState;
  /** 結束劇情並套用本局的完成規則。 */
  completeStory(): BattleState;
  /** 僅供整合測試於指定位置建立指定怪物與狀態（不影響正式遊戲）。 */
  spawnTestMonster(spec: BattleTestMonsterSpec): number | null;
  /** 匯出與單局存檔相容的 v1 暫存快照。 */
  toSnapshot(savedAt?: number): RunSnapshotV1;
  /** 從 RunSnapshotV1 恢復既有戰鬥狀態。 */
  fromSnapshot(snapshot: RunSnapshotV1, config: BattleInitConfig): BattleState;
}
