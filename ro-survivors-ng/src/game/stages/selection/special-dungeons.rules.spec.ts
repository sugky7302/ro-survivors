import { describe, expect, it } from 'vitest';
import {
  SPECIAL_DUNGEONS,
  getSpecialDungeon,
  getSpecialDungeonStage,
  listSpecialDungeonBosses,
  specialDungeonState,
} from './special-dungeons.rules';

describe('特殊副本選單資料', () => {
  it('特殊副本分別列出 Ms008 和無卡片獎品的巢穴練習', () => {
    expect(SPECIAL_DUNGEONS).toHaveLength(2);
    const nest = getSpecialDungeon('ant_nest')!;
    expect(nest.prizeCardId).toBeUndefined();
    expect(listSpecialDungeonBosses(nest)).toEqual([{ id: 'maya', t: 120, mvp: true }]);
    expect(getSpecialDungeon('ms008')).toMatchObject({
      stageId: 'mvp_arena', bannerStageId: 'prontera', previewBossId: 'baphomet', prizeCardId: 94147,
    });
    expect(getSpecialDungeon('unknown')).toBeUndefined();
  });

  it('列出新局的 42 位首領，並依怪物定義顯示階級', () => {
    const entry = getSpecialDungeon('ms008')!;
    const stage = getSpecialDungeonStage(entry);
    expect(stage).toBeDefined();
    const bosses = listSpecialDungeonBosses(entry);
    expect(bosses).toHaveLength(42);
    expect(bosses.slice(-3)).toEqual([
      { id: 'high_orc', t: 60, mvp: false },
      { id: 'orc_hero', t: 60, mvp: true },
      { id: 'baphomet', t: 60, mvp: true },
    ]);
    expect(bosses.find(({ id }) => id === 'mastering')?.mvp).toBe(true);
  });

  it('領取獎品後卡片狀態改為已通關', () => {
    expect(specialDungeonState(false)).toBe('open');
    expect(specialDungeonState(true)).toBe('cleared');
  });
});
