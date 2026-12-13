/**
 * 續玩提示的可用性規則。
 * 續玩提示曾出現「按繼續沒反應」：按鈕被停用時沒有任何說明，而進入戰鬥失敗時又只會靜靜回到廣場。
 * 這裡把「能不能續玩」與「為什麼不能」集中成純規則，讓畫面一定能說明原因。
 */

import { getStageById } from '../../stages/stage.rules';

/** 續玩受阻的原因。 */
export const ResumeBlockReason = {
  /** 尚未讀到續玩資料（正常情況不應出現）。 */
  Missing: 'missing',
  /** 本機有續玩資料但無法通過驗證。 */
  Unreadable: 'unreadable',
  /** 續玩所在關卡屬於擴充內容，但目前關閉擴充內容。 */
  ExpandedDisabled: 'expanded-disabled',
  /** 舊首領腳本已停止支援。 */
  BossVersionExpired: 'boss-expired',
  /** 快照需要較新的首領腳本。 */
  BossVersionNewer: 'boss-newer',
} as const;
/** 由常數物件取得續玩受阻原因。 */
export type ResumeBlockReason = (typeof ResumeBlockReason)[keyof typeof ResumeBlockReason];

/** 續玩受阻時要給玩家看的說明。`null` 代表可以續玩。 */
export interface ResumeBlock {
  readonly reason: ResumeBlockReason;
  readonly messageKey: string;
}

/** 續玩可用性判斷的輸入。 */
export interface ResumeAvailabilityInput {
  /** 是否已讀到可用的續玩資料。 */
  readonly hasSnapshot: boolean;
  /** 本機續玩資料是否存在但驗證失敗。 */
  readonly unreadable?: boolean;
  /** 續玩所在關卡；缺資料時不判斷擴充內容。 */
  readonly stage?: string;
  readonly bossCompatibility?: 'current' | 'expired' | 'newer';
  /** 玩家目前的擴充內容設定。 */
  readonly expandedContent: boolean;
}

/** 關卡是否屬於擴充內容（只有擴充關卡需要開啟設定才能續玩）。 */
export function isExpandedStage(stage: string | undefined): boolean {
  return stage === undefined ? false : Boolean(getStageById(stage, true)?.expanded);
}

/**
 * 判斷目前能否續玩。
 * 只有「有可用快照」且「擴充內容設定符合」時回傳 null；其餘情況回傳要顯示的原因。
 */
export function resumeBlock(input: ResumeAvailabilityInput): ResumeBlock | null {
  if (input.unreadable) return { reason: ResumeBlockReason.Unreadable, messageKey: 'plaza.town.resumeUnreadable' };
  if (!input.hasSnapshot) return { reason: ResumeBlockReason.Missing, messageKey: 'plaza.town.resumeMissing' };
  if (input.bossCompatibility === 'expired') {
    return { reason: ResumeBlockReason.BossVersionExpired, messageKey: 'plaza.town.resumeBossVersionExpired' };
  }
  if (input.bossCompatibility === 'newer') {
    return { reason: ResumeBlockReason.BossVersionNewer, messageKey: 'plaza.town.resumeBossVersionNewer' };
  }
  if (!input.expandedContent && isExpandedStage(input.stage)) {
    return { reason: ResumeBlockReason.ExpandedDisabled, messageKey: 'plaza.town.resumeExpandedDisabled' };
  }
  return null;
}

/** 續玩失敗後回到廣場時要顯示的訊息 key；沒有失敗時回傳 undefined。 */
export function resumeFailureMessageKey(reason: string | null | undefined): string | undefined {
  switch (reason) {
    case 'unreadable': return 'plaza.town.resumeUnreadable';
    case 'missing': return 'plaza.town.resumeMissing';
    case 'boss-expired': return 'plaza.town.resumeBossVersionExpired';
    case 'boss-newer': return 'plaza.town.resumeBossVersionNewer';
    case 'blocked': return 'plaza.town.resumeFailed';
    default: return undefined;
  }
}
