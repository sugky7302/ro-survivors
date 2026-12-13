import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { formatTranslation, TranslateService, type Translator } from '@web/adapters/locale';
import { bindBattleSceneTranslator } from './battle-arena-session';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

describe('bindBattleSceneTranslator（寵物泡泡語系）', () => {
  it('zh-TW 時寵物泡泡顯示原作正體中文譯文，語系切換時即時更新', async () => {
    TestBed.configureTestingModule({});
    const translate = TestBed.inject(TranslateService);
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle']);
    const sceneLike: { translator: Translator } = { translator: formatTranslation };

    bindBattleSceneTranslator(sceneLike, translate);

    await translate.setLocale('zh-TW');
    expect(sceneLike.translator('battle.petSpeech.hereWeGo')).toBe('出發吧！');
    expect(sceneLike.translator('battle.petSpeech.runRun')).toBe('快跑，快跑！');

    await translate.setLocale('en');
    expect(sceneLike.translator('battle.petSpeech.hereWeGo')).toBe('Here we go!');
  });
});
