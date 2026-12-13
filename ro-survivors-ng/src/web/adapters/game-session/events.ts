import type { BattleEvent } from '@game';

/** 場次提供的事件讀取介面。取出後由轉接器保管，遊戲不再持有該批事件。 */
interface SessionSource {
  readonly simulator: { drainEvents(): readonly BattleEvent[] };
  readonly story?: { drainCinematicEvents(): readonly BattleEvent[] } | null;
}

/** 宿主依目前模式選擇通知對象。重播仍提供音效與畫面資料。 */
interface SessionDelivery extends SessionSource {
  readonly replay: boolean;
  readonly debug?: (events: readonly BattleEvent[]) => void;
  readonly onBattle: (events: readonly BattleEvent[]) => void;
  readonly onEffects: (events: readonly BattleEvent[], battle: readonly BattleEvent[]) => void;
  readonly onPresentation: (events: readonly BattleEvent[]) => void;
}

/**
 * 保存同一局兩次呈現之間的事件。只有劇情有兩個來源，必須在下一步前合併。
 * 其他模式沿用模擬器的有序佇列，讓掉落展示仍能在下一次倍速步進前暫停。
 */
export class SessionEvents {
  private battle: BattleEvent[] = [];
  private combined?: BattleEvent[];

  /** 在劇情步結束後取出兩個來源。先交付同一步的戰鬥事件，再接過場事件。 */
  captureStoryStep(simulator: SessionSource['simulator'], story: NonNullable<SessionSource['story']>): void {
    const battle = simulator.drainEvents();
    const cinematic = story.drainCinematicEvents();
    for (const event of battle) {
      this.battle.push(event);
      this.combined?.push(event);
    }
    if (!cinematic.length) return;
    // 第一個過場事件出現前，戰鬥紀錄與呈現共用相同的順序。
    this.combined ??= this.battle.slice();
    for (const event of cinematic) this.combined.push(event);
  }

  /** 換局時捨棄未呈現的內容。已交給畫面的陣列仍可供該幀讀取。 */
  clear(): void {
    this.battle = [];
    this.combined = undefined;
  }

  /** 跳轉只還原目標狀態。略過重建途中產生的通知，避免同幀補播歷史音效和特效。 */
  discardReplay(simulator: SessionSource['simulator']): void {
    this.clear();
    simulator.drainEvents();
  }

  /** 取出開局或手動操作留下的事件。先移交佇列，再通知各使用端，避免重入時重播。 */
  deliver(frame: SessionDelivery): readonly BattleEvent[] {
    let battle: readonly BattleEvent[];
    let events: readonly BattleEvent[];
    if (frame.story) {
      this.captureStoryStep(frame.simulator, frame.story);
      battle = this.battle;
      events = this.combined ?? battle;
      this.clear();
    } else {
      battle = frame.simulator.drainEvents();
      events = battle;
    }
    frame.debug?.(battle);
    if (!frame.replay) frame.onBattle(battle);
    // 聊天仍可在無事件影格清空緩衝，音效及通知則只在有內容時處理。
    if (events.length) {
      frame.onEffects(events, battle);
      frame.onPresentation(events);
    }
    return events;
  }
}
