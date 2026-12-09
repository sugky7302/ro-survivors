import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { EXPANDED_RUN_ITEM_LIST } from '@entities/run-item';
import { TranslateService, type Translator } from '@shared/lib/i18n';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';
import { chestCardCopy, chestItemEffectRange, chestItemIcon, chestItemsByGroup } from '@entities/run-item';

useLocaleFixtures();

describe('picker-chest-copy E4 擴充料理圖示與五語系文案', () => {
  it('全部 5 種 E4 道具圖示皆保留傳入的 items/<id>.png fallback（不誤指 runitems/）', () => {
    for (const item of EXPANDED_RUN_ITEM_LIST) {
      const fallback = `assets/items/${item.icon}.png`;
      expect(chestItemIcon(item.id, fallback)).toBe(fallback);
    }
    // 對照：原作藥水仍走專用 runitems/ 路徑
    expect(chestItemIcon('p_dmg', 'assets/items/657.png')).toBe('assets/runitems/p_dmg.png');
  });

  it('5 種 E4 道具於五種語系皆輸出完整翻譯與品質數值', async () => {
    TestBed.resetTestingModule();
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['equipment']);
    const locales = ['zh-TW', 'en', 'es', 'ja', 'pt-BR'] as const;
    const translate: Translator = (key, args) => i18n.translate(key, args);

    for (const locale of locales) {
      await i18n.setLocale(locale);
      for (const item of EXPANDED_RUN_ITEM_LIST) {
        const midValue = (item.range[0] + item.range[1]) / 2;
        const localizedName = i18n.translate(item.name);
        if (locale !== 'es') {
          expect(localizedName, `${locale} 應翻譯名稱 ${item.id}`).not.toBe(item.name);
        }
        const copy = chestCardCopy(item.id, midValue, [], translate, locale);
        expect(copy, `${locale} ${item.id} 應產生卡片文案`).toBeDefined();
        expect(copy!.effectRows.length, `${locale} ${item.id} 應有效果行`).toBeGreaterThan(0);
        const allLines = [...copy!.lines, ...copy!.effectRows.map((row) => row.label + ' ' + row.amount)];
        expect(copy!.effectRows.every((row) => row.current === undefined)).toBe(true);
        for (const line of allLines) {
          expect(line).not.toContain('global.runItemEffect');
          expect(line).not.toContain('{value}');
          expect(line).not.toContain('{0}');
          if (locale === 'zh-TW') {
            expect(line).not.toMatch(/de resistencia|velocidad|veneno|Agua, Fuego|limpia estados/);
          }
        }
      }
    }

    // 確認天地樹果釀中位品質（0.35）在繁中正確代入 35% / 20% / 1
    await i18n.setLocale('zh-TW');
    const yggCopy = chestCardCopy('p_yggdrasil_brew', 0.35, [], translate);
    expect(yggCopy).toBeDefined();
    expect(yggCopy!.effectRows[0]).toMatchObject({ amount: '+35%' });
    expect(yggCopy!.effectRows[0].label).toContain('20%');
    expect(yggCopy!.effectRows[0].label).toContain('每局一次');
  });
});


it('五語系的傷害藥水百科依品質顯示與寶箱效果列相同的數字', async () => {
  const i18n = TestBed.inject(TranslateService);
  const translate: Translator = (key, args) => i18n.translate(key, args);
  const potion = chestItemsByGroup('potion').find(({ id }) => id === 'p_dmg')!;
  for (const locale of ['zh-TW', 'en', 'es', 'ja', 'pt-BR'] as const) {
    await i18n.setLocale(locale);
    const amounts = [0.1, 0.15, 0.2, 0.25, 0.3].map((amount) =>
      chestCardCopy('p_dmg', amount, [], translate, locale)!.effectRows[0]!.amount);
    const encyclopedia = chestItemEffectRange(potion.effects, translate, locale);
    expect(encyclopedia).toContain(amounts.join(' / '));
    expect(encyclopedia).not.toContain('global.runItemEffect.');
    const upgraded = chestCardCopy('p_dmg', 0.1, [0.24, 0.4], translate, locale)!.effectRows[0]!;
    expect(upgraded.amount).toBe(amounts[0]);
    expect(upgraded.current).toMatch(/64/);
    expect(upgraded.after).toMatch(/74/);
  }
});

it('乘算生命藥水以實際生命差顯示，固定值生命靈藥以抽選值顯示', () => {
  const projected = () => ({ before: 145, after: 160 });
  const potion = chestCardCopy('p_hp', .1, [], (key) => key, 'zh-TW', projected)!;
  const elixir = chestCardCopy('e_hp', 14, [], (key) => key, 'zh-TW', projected)!;
  expect(potion.effectRows[0]).toMatchObject({ amount: '+15', current: '145', after: '160' });
  expect(elixir.effectRows[0]).toMatchObject({ amount: '+14', current: '145', after: '160' });
});
