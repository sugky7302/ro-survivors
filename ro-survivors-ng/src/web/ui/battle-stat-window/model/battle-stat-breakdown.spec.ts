import { describe, expect, it } from 'vitest';
import { formatCriticalYield, formatDoubleCastYield } from './battle-stat-breakdown';

describe('角色資訊分項的語系格式', () => {
  it('暴擊效益只列機率大於 0 的階，以「倍率x．機率%」由低階到高階，倍率最多三位小數', () => {
    expect(formatCriticalYield(0.036, 1.5, 'zh-TW')).toBe('1.5x．3.6%');
    expect(formatCriticalYield(1.5, 1.5, 'zh-TW')).toBe('1.5x．50% | 2.5x．50%');
    // 暴擊傷害 +15%：沿用戰鬥公式 1.5×1.1=1.65、2.5×1.1=2.75。
    expect(formatCriticalYield(1.5, 1.65, 'zh-TW')).toBe('1.65x．50% | 2.75x．50%');
    // 暴擊傷害 +25%：1.75x 與 2.917x（2.5×1.1666…），尾端多餘的 0 會去除。
    expect(formatCriticalYield(1.5, 1.75, 'zh-TW')).toBe('1.75x．50% | 2.917x．50%');
  });

  it('雙重詠唱效益只列機率大於 0 的 2x／3x／4x，全部為 0 顯示「—」', () => {
    expect(formatDoubleCastYield(0.35, 'zh-TW')).toBe('2x．35%');
    expect(formatDoubleCastYield(2.5, 'zh-TW')).toBe('3x．50% | 4x．50%');
    expect(formatDoubleCastYield(0, 'zh-TW')).toBe('—');
    // 機率最多一位小數。
    expect(formatDoubleCastYield(0.333, 'zh-TW')).toBe('2x．33.3%');
  });
});
