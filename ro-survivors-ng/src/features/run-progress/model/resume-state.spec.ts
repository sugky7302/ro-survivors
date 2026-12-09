import { describe, expect, it } from 'vitest';
import {
  ResumeBlockReason, isExpandedStage, resumeBlock, resumeFailureMessageKey,
} from './resume-state';

describe('續玩可用性', () => {
  it('一般關卡且已讀到快照時可以續玩', () => {
    expect(resumeBlock({ hasSnapshot: true, stage: 'prontera', expandedContent: false })).toBeNull();
    expect(resumeBlock({ hasSnapshot: true, stage: 'mvp_arena', expandedContent: false })).toBeNull();
  });

  it('擴充關卡在關閉擴充內容時說明原因，而不是留下沒有反應的按鈕', () => {
    const blocked = resumeBlock({ hasSnapshot: true, stage: 'orc_village', expandedContent: false });
    expect(blocked).toEqual({
      reason: ResumeBlockReason.ExpandedDisabled,
      messageKey: 'plaza.town.resumeExpandedDisabled',
    });
    expect(resumeBlock({ hasSnapshot: true, stage: 'orc_village', expandedContent: true })).toBeNull();
  });

  it('本機資料無法驗證時回報不可讀取', () => {
    expect(resumeBlock({ hasSnapshot: false, unreadable: true, expandedContent: true }))
      .toEqual({ reason: ResumeBlockReason.Unreadable, messageKey: 'plaza.town.resumeUnreadable' });
  });

  it('沒有快照時回報缺少資料', () => {
    expect(resumeBlock({ hasSnapshot: false, expandedContent: true }))
      .toEqual({ reason: ResumeBlockReason.Missing, messageKey: 'plaza.town.resumeMissing' });
  });

  it('只有擴充關卡需要開啟擴充內容', () => {
    expect(isExpandedStage('orc_village')).toBe(true);
    expect(isExpandedStage('deep_tide_rift')).toBe(true);
    expect(isExpandedStage('prontera')).toBe(false);
    // 夢羅克金字塔是原生關卡；迷宮、獸人村、玩具工廠與深潮裂口屬擴充內容。
    expect(isExpandedStage('pyramid')).toBe(false);
    expect(isExpandedStage('maze')).toBe(true);
    expect(isExpandedStage('unknown_stage')).toBe(false);
    expect(isExpandedStage(undefined)).toBe(false);
  });

  it('續玩失敗回到廣場時有對應的說明，未知原因不顯示訊息', () => {
    expect(resumeFailureMessageKey('unreadable')).toBe('plaza.town.resumeUnreadable');
    expect(resumeFailureMessageKey('missing')).toBe('plaza.town.resumeMissing');
    expect(resumeFailureMessageKey('blocked')).toBe('plaza.town.resumeFailed');
    expect(resumeFailureMessageKey(null)).toBeUndefined();
    expect(resumeFailureMessageKey('')).toBeUndefined();
    expect(resumeFailureMessageKey('other')).toBeUndefined();
  });
});
