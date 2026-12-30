import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { BattleMonsterState } from '@game';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { buildHudBosses, resolveBattleAreaName } from './area-and-bosses';

useLocaleFixtures();

describe('地區與首領血條', () => {
  it('resolveBattleAreaName 將 endless 翻譯為塔的顯示名稱而非原始 stageId', async () => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['stage']);
    await i18n.setLocale('zh-TW');
    const name = resolveBattleAreaName('endless', 'endless', (k) => i18n.translate(k));
    expect(name).toBe('無盡之塔');
    expect(name).not.toBe('endless');
  });

  it('buildHudBosses 依 activeBossIds 與實例 id 對應頭目血條，並忽略普通怪', () => {
    const bosses = buildHudBosses(
      [10, 11, 12],
      [
        { id: 10, name: 'monster.mastering.name', tier: 'mvp', hp: 4000, maxHp: 5000 } as never,
        { id: 11, name: 'monster.bitingTarou.name', tier: 'mini', hp: 1200, maxHp: 5500 } as never,
        { id: 12, name: 'monster.poring.name', tier: 'normal', hp: 20, maxHp: 30 } as never,
      ],
    );
    expect(bosses).toEqual([
      { id: 10, nameKey: 'monster.mastering.name', tier: 'mvp', hp: 4000, maxHp: 5000 },
      { id: 11, nameKey: 'monster.bitingTarou.name', tier: 'mini', hp: 1200, maxHp: 5500 },
    ]);
  });

  it('試玩只為指定的波利大王顯示血條，倒下或離場後移除', () => {
    const poring = { id: 1, name: 'monster.poring.name', tier: 'normal', hp: 16, maxHp: 16 } as BattleMonsterState;
    const chief = { ...poring, id: 2, hp: 375, maxHp: 1000 };
    const monsters = [poring, chief];
    expect(buildHudBosses([], monsters)).toEqual([]);
    expect(buildHudBosses([], monsters, { bossId: 2 })).toEqual([
      { id: 2, nameKey: 'global.trial.chief', tier: 'chief', hp: 375, maxHp: 1000 },
    ]);
    expect(buildHudBosses([], monsters, { bossId: 2, bossDown: true })).toEqual([]);
    expect(buildHudBosses([], [poring, { ...chief, hp: 0 }], { bossId: 2 })).toEqual([]);
    expect(buildHudBosses([], [poring], { bossId: 2 })).toEqual([]);
  });

  it('分段血條扣減：受擊後 buildHudBosses 的 hp 下降，maxHp 不變', () => {
    const before = buildHudBosses([10], [{ id: 10, name: 'Drake', tier: 'mvp', hp: 5000, maxHp: 5000 } as never]);
    const after = buildHudBosses([10], [{ id: 10, name: 'Drake', tier: 'mvp', hp: 3250, maxHp: 5000 } as never]);
    expect(before[0]).toMatchObject({ hp: 5000, maxHp: 5000 });
    expect(after[0]).toMatchObject({ hp: 3250, maxHp: 5000 });
  });
});
