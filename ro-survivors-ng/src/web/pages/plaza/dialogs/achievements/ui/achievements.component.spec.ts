import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENT_CATALOG, ACHIEVEMENT_STORAGE_KEY } from '@game/inventory';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@game/characters';
import { TranslateService } from '@web/adapters/locale';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { AchievementsComponent } from './achievements.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

const hero: CharacterV1 = {
  id: 'chr-hero',
  slot: 0,
  name: 'Marina',
  job: 'swordsman',
  look: { gender: 'f', cloth: 0, hair: 1, hairColor: 0 },
  record: {},
};

afterEach(() => sessionStorage.clear());

describe('AchievementsComponent（事蹟記錄者）', () => {
  it('強化列顯示「每局 0/7 次」、升級按鈕「升級 · 3」、底部規則說明與右上膠囊點數框', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACHIEVEMENT_STORAGE_KEY, JSON.stringify({ perks: {}, seen: [] }));

    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['achievement', 'monster', 'equipment']);
    await i18n.setLocale('zh-TW');
    const fixture = TestBed.createComponent(AchievementsComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const pointsBadge = el.querySelector('#chr-points');
    expect(pointsBadge?.classList.contains('kafra')).toBe(true);
    expect(pointsBadge?.textContent).toContain('事蹟點數');

    const firstPerk = el.querySelector('#chr-perks .chr-perk');
    expect(firstPerk?.querySelector('.chr-pips span')?.textContent?.trim()).toBe('每局 0/7 次');
    expect(firstPerk?.querySelector('button')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '升級 · 3',
    );
    expect(el.querySelector('#chr-perks .info-panel')?.textContent).toContain(
      '每一級為每局多一次使用次數',
    );
  });

  it('六類成就可切換並更新總數、點數與新標記；購買強化會扣點並寫入存檔', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    // 預先完成兩個關卡成就（共 4 點，足夠購買 3 點的 reroll 第 1 階）
    storage.write(
      ACHIEVEMENT_STORAGE_KEY,
      JSON.stringify({ stages: ['prontera', 'sewer'], perks: {}, seen: [] }),
    );

    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['achievement', 'monster', 'equipment']);
    await i18n.setLocale('zh-TW');
    const fixture = TestBed.createComponent(AchievementsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    // 有未讀成就時預設切至成就紀錄分頁，顯示已完成數、點數與「新」標記。
    const achievementCount = ACHIEVEMENT_CATALOG.length;
    expect(el.querySelector('#chr-points')?.textContent).toMatch(/4\s*\/\s*4/);
    expect(el.querySelector('.log-summary')?.textContent).toContain(`2/${achievementCount}`);
    expect(el.querySelectorAll('#chr-log .new').length).toBe(2);

    // 篩選列應含「全部」+ 6 大分類（共 7 顆按鈕），且可逐類切換
    const filters = el.querySelectorAll<HTMLButtonElement>('#chr-filters button');
    expect(filters).toHaveLength(7);
    const totalRows = el.querySelectorAll('#chr-log .chr-row').length;
    expect(totalRows).toBe(achievementCount);
    let categorySum = 0;
    for (let i = 1; i < filters.length; i++) {
      filters[i].click();
      fixture.detectChanges();
      const count = el.querySelectorAll('#chr-log .chr-row').length;
      expect(count).toBeGreaterThan(0);
      categorySum += count;
    }
    expect(categorySum).toBe(achievementCount);

    // 切回強化分頁並購買 3 點強化：點數剩餘 1 / 4，剩餘點數不足時按鈕停用
    el.querySelectorAll<HTMLButtonElement>('[role="tab"]')[0].click();
    fixture.detectChanges();
    const firstUpgrade = el.querySelector<HTMLButtonElement>('#chr-perks .chr-perk button')!;
    expect(firstUpgrade.disabled).toBe(false);
    firstUpgrade.click();
    fixture.detectChanges();
    expect(el.querySelector('#chr-points')?.textContent).toMatch(/1\s*\/\s*4/);
    expect(el.querySelector<HTMLButtonElement>('#chr-perks .chr-perk button')?.disabled).toBe(true);
    const saved = JSON.parse(storage.read(ACHIEVEMENT_STORAGE_KEY) ?? '{}');
    expect(saved.perks?.reroll).toBe(1);
    expect(saved.seen).toContain('clear_prontera');
    expect(saved.seen).toContain('clear_sewer');
    fixture.destroy();
  });

  it('放逐首階須確認，取消不扣點，重開沿用帳號資格並保留角色', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACHIEVEMENT_STORAGE_KEY, JSON.stringify({ stages: ['prontera', 'sewer'], perks: {}, seen: [] }));
    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['achievement', 'monster', 'equipment']);
    await i18n.setLocale('zh-TW');
    const open = async () => {
      const fixture = TestBed.createComponent(AchievementsComponent);
      fixture.componentRef.setInput('initialTab', 'perks');
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    };
    const first = await open();
    const root = first.nativeElement as HTMLElement;
    const press = (query: string) => {
      root.querySelector<HTMLButtonElement>(query)!.click();
      first.detectChanges();
    };
    const buy = '[data-perk="banish"] button';
    expect(root.querySelector('[data-banish-status]')?.textContent).toContain('首階需 3 點');
    press(buy);
    press('[data-cancel-banish]');
    expect(root.querySelector('#chr-points')?.textContent).toMatch(/4\s*\/\s*4/);
    press(buy);
    press('[data-confirm-banish]');
    expect(root.querySelector('#chr-points')?.textContent).toMatch(/1\s*\/\s*4/);
    expect(root.querySelector<HTMLButtonElement>(buy)?.disabled).toBe(true);
    first.destroy();
    const second = await open();
    expect(second.nativeElement.querySelector('[data-banish-status]').textContent).toContain('已解鎖局外放逐');
    expect(JSON.parse(storage.read(ACHIEVEMENT_STORAGE_KEY)!).perks).toMatchObject({ banish: 1 });
    expect(JSON.parse(storage.read(CHARACTER_STORAGE_KEY)!)).toEqual([hero]);
    second.destroy();
  });
});
