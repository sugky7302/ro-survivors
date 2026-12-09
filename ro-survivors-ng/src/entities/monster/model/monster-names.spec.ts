import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TranslateService } from '@shared/lib/i18n';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';
import expanded from '../data/expanded-monsters.data.json';
import original from '../data/monsters.data.json';
import pyramid from '../data/pyramid-monsters.data.json';

useLocaleFixtures();

const allNames = [...original.monsters, ...pyramid.monsters, ...expanded.monsters].map(({ name }) => name);
const languages = ['es', 'en', 'zh-TW', 'pt-BR', 'ja'] as const;

describe('怪物名稱翻譯（五個語系）', () => {
  it.each(languages)('%s 藉正式語系載入器解析每個怪物的語言 key', async (locale) => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['monster']);
    await i18n.setLocale(locale);
    expect(allNames.length).toBeGreaterThan(100);
    expect(new Set(allNames).size).toBe(allNames.length);
    for (const name of allNames) {
      expect(i18n.t(name), name).not.toBe(name);
    }
  });

  it('怪物和技能使用各自的名稱 key', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['monster']);
    await i18n.setLocale('zh-TW');
    expect(i18n.t('monster.eclipse.name')).toBe('藍瘋兔');
    await i18n.preloadDomains(['skill']);
    expect(i18n.t('skill.bash.name')).toBe('狂擊');
  });
});
