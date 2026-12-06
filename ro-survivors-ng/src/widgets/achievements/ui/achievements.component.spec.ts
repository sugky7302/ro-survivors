import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENT_STORAGE_KEY } from '@entities/achievement';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@entities/character';
import { TranslateService } from '@shared/lib/i18n';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { AchievementsComponent } from './achievements.component';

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
});
