import { describe, expect, it } from 'vitest';
import {
  SPECIAL_DUNGEONS,
  getSpecialDungeon,
  getSpecialDungeonStage,
  listSpecialDungeonBosses,
  specialDungeonState,
} from './special-dungeons.rules';

describe('特殊副本選單資料', () => {
  it('目前只有 Ms008 的挑戰，對應單機場次 mvp_arena', () => {
    expect(SPECIAL_DUNGEONS).toHaveLength(1);
    expect(getSpecialDungeon('ms008')).toMatchObject({ stageId: 'mvp_arena', bannerStageId: 'prontera' });
    expect(getSpecialDungeon('unknown')).toBeUndefined();
  });

  it('由場次定義列出 Mini 與 MVP，MVP 排在最後', () => {
    const entry = getSpecialDungeon('ms008')!;
    const stage = getSpecialDungeonStage(entry);
    expect(stage).toBeDefined();
    const bosses = listSpecialDungeonBosses(entry);
    expect(bosses).toHaveLength(stage!.minis.length + 1);
    expect(bosses.filter((boss) => boss.mvp)).toHaveLength(1);
    expect(bosses[bosses.length - 1]).toMatchObject({ id: stage!.mvp!.id, mvp: true });
  });

  it('領取獎品後卡片狀態改為已通關', () => {
    expect(specialDungeonState(false)).toBe('open');
    expect(specialDungeonState(true)).toBe('cleared');
  });
});
