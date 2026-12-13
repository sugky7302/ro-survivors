import { describe, expect, it } from 'vitest';
import { createStageRegistry, resolveStageStory, storyStageRegistry } from './registry';

const map = { width: 510, height: 210, start: [69, 173] as const };

describe('純關卡註冊', () => {
  it('正式入口與別名共用規則，只有劇情入口會啟動對話', () => {
    const sunken = storyStageRegistry.resolve('sunken');
    expect(sunken?.id).toBe('sunken');
    expect(storyStageRegistry.resolve('sunken_story')).toBe(sunken);
    expect(resolveStageStory('sunken')).toBeUndefined();
    expect(resolveStageStory('sunken_story')).toMatchObject({
      mapId: 'sunken', bossHp: { ghostring: 1700, drake: 8000 },
    });
    expect(resolveStageStory('prt_castle')).toMatchObject({ mapId: 'prt_throne', completionBossId: 'high_orc' });
    expect(storyStageRegistry.resolve('prt_throne')).toBeUndefined();
    expect(resolveStageStory('unknown')).toBeUndefined();
    expect(() => createStageRegistry([{ id: 'a', aliases: ['b'] }, { id: 'b' }])).toThrow('b');
  });

  it.each(['prt_castle', 'sunken_story'])('%s 兩個單局不共用對話或過場事件', id => {
    const entry = resolveStageStory(id)!;
    const first = entry.create(map, () => true);
    const other = entry.create(map, () => true);
    const initial = other.dialogue;
    expect(initial).toBeDefined();
    first.advance(first.spawn);
    expect(first.dialogue).not.toEqual(initial);
    expect(other.dialogue).toEqual(initial);
    expect(other.drainCinematicEvents()).toEqual([]);
    expect(storyStageRegistry.resolve(id)).not.toHaveProperty('view');
  });
});
