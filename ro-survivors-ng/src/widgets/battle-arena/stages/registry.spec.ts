import { describe, expect, it } from 'vitest';

import { createStageRegistry, stageRegistry, type StageModule } from '../index';

describe('戰場公開入口', () => {
  it('空註冊表可直接載入。現有關卡與未知關卡都交給共用規則', () => {
    expect(stageRegistry.resolve('prt_castle')).toBeUndefined();
    expect(stageRegistry.resolve('unknown')).toBeUndefined();
  });

  it('從正式 ID 或別名找到同一模組。地圖 ID 不會自動成為別名', () => {
    const sunken: StageModule = { id: 'sunken', aliases: ['sunken_story'] };
    const registry = createStageRegistry([sunken]);
    expect(registry.resolve('sunken')).toBe(sunken);
    expect(registry.resolve('sunken_story')).toBe(sunken);
    expect(registry.resolve('alb2trea')).toBeUndefined();
    expect(sunken.id).toBe('sunken');
  });

  it('拒絕主 ID、別名彼此重複', () => {
    expect(() => createStageRegistry([{ id: 'sunken' }, { id: 'sunken' }])).toThrow('sunken');
    expect(() => createStageRegistry([{ id: 'sunken', aliases: ['sunken_story'] }, { id: 'sunken_story' }]))
      .toThrow('sunken_story');
    expect(() => createStageRegistry([{ id: 'sunken', aliases: ['sunken', 'another'] }])).toThrow('sunken');
  });
});
