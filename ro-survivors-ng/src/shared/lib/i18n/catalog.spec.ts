import { createTranslator, loadTranslator } from './catalog';
import { lookupItemName } from './item-names';
import { restoreCatalogSource } from './catalog-source';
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

describe('靜態目錄來源相容', () => {
  it('只還原指定領域的舊版名稱及巢狀詞條', () => {
    const catalog = { catalogSource: { 1104: { name: 'Falchion', effect: { 1: '+1 ATK' } } } };
    const item = { name: 'equipment.1104.name', effects: ['equipment.1104.effect.1', 'card.1104.name'] };
    expect(restoreCatalogSource(item, 'equipment', catalog))
      .toEqual({ name: 'Falchion', effects: ['+1 ATK', 'card.1104.name'] });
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

describe('名稱字典（原作 JL/YL/XL，由 scripts/extract-name-dictionaries.mjs 產生）', () => {
  const EQUIPMENT = ['Falchion', 'Knife', 'Sword'] as const;
  const CARDS = ['Poring Card', 'Fabre Card'] as const;
  it.each<[Locale, readonly string[]]>([
    ['es', ['Falchion', 'Knife', 'Sword', 'Poring Card', 'Fabre Card']],
    ['en', ['Falchion', 'Knife', 'Sword', 'Poring Card', 'Fabre Card']],
    ['zh-TW', ['圓月刀', '短劍', '長劍', '波利卡片', '綠棉蟲卡片']],
    ['pt-BR', ['Alfanje', 'Faca', 'Espada', 'Carta Poring', 'Carta Fabre']],
    ['ja', ['ファルシオン', 'ナイフ', 'ソード', 'ポリンカード', 'ファブルカード']],
  ] as const)('%s 的 3 件裝備與 2 張卡片名稱與原作一致（itemName 查表）', (locale, expected) => {
    for (const [index, name] of [...EQUIPMENT, ...CARDS].entries()) {
      expect(lookupItemName(name, locale)).toBe(expected[index]);
    }
  });

  it('物品名稱與天賦分支名稱分開查表（Asura / Katar 不互相污染）', async () => {
    const zh = await loadTranslator('zh-TW');
    const ja = await loadTranslator('ja');
    // 天賦分支走 translate（原作分類字典）
    expect(zh('Asura')).toBe('阿修羅');
    expect(ja('Asura')).toBe('阿修羅');
    expect(zh('Katar')).toBe('拳刃');
    expect(ja('Katar')).toBe('カタール');
    // 物品走 itemName（原作 Op / JL）
    expect(lookupItemName('Asura', 'zh-TW')).toBe('匕首');
    expect(lookupItemName('Katar', 'zh-TW')).toBe('卡塔勒拳刃');
    // ja 原作缺值時回傳英文原名（`XL[t]??t`）
    expect(lookupItemName('Asura', 'ja')).toBe('Asura');
    expect(lookupItemName('Katar', 'ja')).toBe('Katar');
  });

  it('名稱字典不影響既有 translate 字典（recovered 與 translations 結果不變）', async () => {
    const zh = await loadTranslator('zh-TW');
    const ja = await loadTranslator('ja');
    // 這些鍵同時出現在名稱字典與一般字典；一般字典應維持原狀。
    expect(zh('Asura')).toBe('阿修羅');
    expect(ja('Katar')).toBe('カタール');
    expect(zh('Katar')).toBe('拳刃');
    expect(ja('Asura')).toBe('阿修羅');
  });
});

describe('原作資料語系鍵', () => {
  it.each([
    ['zh-TW', '普隆德拉原野', '狂擊：+6% 傷害。', '卡塔勒拳刃'],
    ['es', 'Campos de Prontera', '+6% de daño en Golpe fuerte.', 'Katar'],
    ['en', 'Prontera Fields', '+6% damage on Bash.', 'Katar'],
  ] as const)('以 %s 顯示關卡、天賦敘述與同名裝備', async (locale, stage, talent, equipment) => {
    const translate = await loadTranslator(locale);
    expect(translate('Campos de Prontera')).toBe(stage);
    expect(translate('+6% de daño en Bash.')).toBe(talent);
    expect(translate('EQUIPMENT_CATALOG.1252.name\u0004Katar')).toBe(equipment);
  });
});

describe('數字範本查詢（原作 ga 與 fN）', () => {
  const zh = createTranslator({ translations: { '+{0}% de daño': '+{0}% 傷害', '{0} → {1}': '{0} → {1}' } });
  const es = createTranslator({ translations: {} }, undefined, true);

  it('直接查不到時改查數字範本，並代回原字串的數字', () => {
    expect(zh('+15% de daño')).toBe('+15% 傷害');
  });

  it('非西語系把小數逗號改成小數點（原作 jE）', () => {
    expect(zh('+2,5% de daño')).toBe('+2.5% 傷害');
  });

  it('西班牙文保留原字串與小數逗號', () => {
    expect(es('+2,5% de daño')).toBe('+2,5% de daño');
  });

  it('沒有數字或範本不存在時沿用原本的後備規則', () => {
    expect(zh('Sin números')).toBe('Sin números');
    expect(zh('+3 de nada')).toBe('+3 de nada');
  });

  it('實際 zh-TW 字典能翻譯原作的升級說明', async () => {
    const translate = await loadTranslator('zh-TW');
    expect(translate('+15% de daño')).toBe('+15% 傷害');
  });
});
