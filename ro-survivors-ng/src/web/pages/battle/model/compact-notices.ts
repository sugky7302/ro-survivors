import type { RunItemSlotHudView } from '@web/ui/battle-hud';

/** 一則待顯示的提示。待選等級變動時，先移除舊的等級提示。 */
export interface CompactNotice {
  readonly text: string;
  readonly levelReminder?: boolean;
}

/** 保留尚未閱讀的取得與完成紀錄，升級次數只保留最新值。 */
export function appendCompactNotices(queue: readonly CompactNotice[], messages: readonly CompactNotice[], levelsChanged: boolean) {
  const retained = levelsChanged ? queue.filter(message => !message.levelReminder) : queue;
  return [...retained, ...messages];
}

/** 保留上次發布的局內道具、待選等級與劇情進度。首次取樣只建立續玩基準。 */
export interface CompactNoticeSnapshot {
  readonly slots: readonly RunItemSlotHudView[];
  readonly levels: number;
  readonly finished: boolean;
}

/** 比對實際入袋及疊加結果。移動既有道具和累積寶箱都不觸發提示。 */
export function compactNoticeChanges(previous: CompactNoticeSnapshot | undefined, current: CompactNoticeSnapshot) {
  const items = previous ? current.slots.filter(slot => {
    if (slot.state !== 'filled' || !slot.itemId) return false;
    const old = previous.slots.find(entry => entry.itemId === slot.itemId);
    return !old || slot.level > old.level || (slot.quality ?? 0) > (old.quality ?? 0);
  }) : [];
  return {
    items,
    quest: !!previous && !previous.finished && current.finished,
    levels: previous && current.levels > previous.levels ? current.levels : 0,
  };
}
