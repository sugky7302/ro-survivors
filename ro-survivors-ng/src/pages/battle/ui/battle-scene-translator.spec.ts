import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { spanishTranslator, TranslateService, type Translator } from '@shared/lib/i18n';
import { bindBattleSceneTranslator } from './battle.page';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';

useLocaleFixtures();

describe('bindBattleSceneTranslator（寵物泡泡語系）', () => {
  it('zh-TW 時寵物泡泡顯示原作正體中文譯文，語系切換時即時更新', async () => {
    TestBed.configureTestingModule({});
    const translate = TestBed.inject(TranslateService);
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle']);
    const sceneLike: { translator: Translator } = { translator: spanishTranslator };

    bindBattleSceneTranslator(sceneLike, translate);

    await translate.setLocale('zh-TW');
    expect(sceneLike.translator('¡Vamos allá!')).toBe('出發吧！');
    expect(sceneLike.translator('¡Corre, corre!')).toBe('快跑，快跑！');

    await translate.setLocale('en');
    expect(sceneLike.translator('¡Vamos allá!')).toBe('Here we go!');
  });
});
