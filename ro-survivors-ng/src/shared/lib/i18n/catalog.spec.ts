import { createTranslator, loadTranslator } from './catalog';
import { detectLocale, formatLocale, supportedLocales, type Locale } from './index';

describe('語系與區域格式', () => {
  it.each([
    ['ES-MX', 'es'], ['en-US', 'en'], ['zh-CN', 'zh-TW'],
    ['pt-PT', 'pt-BR'], ['ja-JP', 'ja'], ['fr-FR', 'en'], ['', 'en'],
  ])('辨識瀏覽器語言 %s 為 %s', (language, locale) => {
    expect(detectLocale(language)).toBe(locale);
  });

  it('提供原作五種語系及使用情境對應的格式', () => {
    expect(supportedLocales).toEqual(['es', 'en', 'zh-TW', 'pt-BR', 'ja']);
    expect(formatLocale('es')).toBe('es-ES');
    expect(formatLocale('en')).toBe('en-GB');
    expect(formatLocale('en', 'interface')).toBe('en-US');
    expect(formatLocale('zh-TW')).toBe('zh-TW');
  });
});

describe('翻譯字典', () => {
  it.each<[Locale, string]>([
    ['es', 'Opciones'], ['en', 'Options'], ['zh-TW', '選項'], ['pt-BR', 'Opções'], ['ja', '設定'],
  ])('載入 %s 的原作介面字串', async (locale, expected) => {
    const translate = await loadTranslator(locale);
    expect(translate('Opciones')).toBe(expected);
  });

  it('保留原作西班牙文術語與詞彙邊界', async () => {
    const translate = await loadTranslator('es');
    expect(translate('Bash')).toBe('Golpe fuerte');
    expect(translate('Basher')).toBe('Basher');
  });

  it('優先使用語系字典，再用英文或原文補足，最後套用術語', () => {
    const translate = createTranslator(
      { translations: { known: 'Bash' }, terms: { Bash: '狂擊' } },
      { missing: 'Use Bash!', short: 'Bash' },
    );
    expect(translate('known')).toBe('Bash');
    expect(translate('missing')).toBe('Use 狂擊!');
    expect(translate('short')).toBe('狂擊');
    expect(translate('未知 Bash.')).toBe('未知 狂擊.');
  });

  it('插入自身參數，並保留缺少的參數與重複位置', () => {
    const translate = createTranslator({ translations: {} });
    const args = Object.assign(Object.create({ inherited: '忽略' }), { count: 0, name: '<玩家>' });
    expect(translate('{count} {name} / {count} {missing} {inherited}', args))
      .toBe('0 <玩家> / 0 {missing} {inherited}');
    expect(translate('constructor')).toBe('constructor');
  });
});
