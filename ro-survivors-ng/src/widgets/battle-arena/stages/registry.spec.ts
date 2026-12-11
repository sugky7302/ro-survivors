import { describe, expect, it } from 'vitest';

import { createStageRegistry, resolveStageStory, stageRegistry, type StageModule } from '../index';

describe('戰場公開入口', () => {
  it('以正式 ID 載入城堡。素材地圖與未遷移關卡交給共用規則', () => {
    expect(stageRegistry.resolve('prt_castle')?.story?.mapId).toBe('prt_throne');
    expect(stageRegistry.resolve('prt_throne')).toBeUndefined();
    expect(stageRegistry.resolve('prontera')).toBeUndefined();
    expect(stageRegistry.resolve('unknown')).toBeUndefined();
  });

  it('沉船共用模組，但只有劇情入口掛上任務和固定首領血量', () => {
    expect(stageRegistry.resolve('sunken_story')).toBe(stageRegistry.resolve('sunken'));
    expect(resolveStageStory('sunken')).toBeUndefined();
    expect(resolveStageStory('sunken_story')).toMatchObject({
      mapId: 'sunken', bossHp: { ghostring: 1700, drake: 8000 },
    });
  });

  it('只以正式 ID 登錄深潮裂口的生成與招式掛鉤', () => {
    expect(stageRegistry.resolve('deep_tide_rift')?.spawning?.connectedToStart).toBe(true);
    expect(stageRegistry.resolve('deep_tide_rift')?.encounter?.startBossAtom).toBeTypeOf('function');
    expect(stageRegistry.resolve('byalan_field')).toBeUndefined();
  });

  it('以玩具工廠 ID 登錄寒冰招式，素材地圖維持獨立', () => {
    expect(stageRegistry.resolve('toy_factory')?.encounter?.startBossAtom).toBeTypeOf('function');
    expect(stageRegistry.resolve('xmas')).toBeUndefined();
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
