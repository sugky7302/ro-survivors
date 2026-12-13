import { ChangeDetectionStrategy, Component } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { TranslatePipe, TranslateService } from './index';

const settingsKey = 'ro-survivors:settings';

/** 驗證語系切換後的視圖及無障礙文字。 */
@Component({
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button [attr.aria-label]="'global.options' | translate" [title]="'global.options' | translate">
      {{ 'global.options' | translate }}
    </button>
    <p [attr.aria-label]="'global.greeting' | translate: greeting">{{ 'global.greeting' | translate: greeting }}</p>
  `,
})
class TranslationExample {
  readonly greeting = { 名稱: 'Marina' };
}

describe('語系服務', () => {
  let entries: Map<string, string>;
  let storage: StoragePort;
  let originalLang: string;
  const requests: string[] = [];

  beforeEach(() => {
    entries = new Map();
    requests.length = 0;
    const catalogs = new Map([
      ['locales/zh-tw/global.json', { options: '選項', greeting: '你好，{名稱}', onlyChinese: '繁中後備' }],
      ['locales/es-es/global.json', { options: 'Opciones', greeting: 'Hola, {名稱}' }],
      ['locales/ja-jp/global.json', { options: '設定', greeting: 'こんにちは、{名稱}' }],
      ['locales/zh-tw/pet.json', { training: { title: '寵物技能' } }],
      ['locales/es-es/pet.json', { training: { title: 'Habilidades de mascota' } }],
      ['locales/ja-jp/pet.json', { training: { title: 'ペットスキル' } }],
    ]);
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      requests.push(url);
      return Promise.resolve(Response.json(catalogs.get(url) ?? {}));
    }));
    originalLang = document.documentElement.lang;
    storage = {
      keys: () => [...entries.keys()],
      read: (key) => entries.get(key) ?? null,
      write: (key, value) => void entries.set(key, value),
      remove: (key) => void entries.delete(key),
    };
    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('pt-PT');
  });

  afterEach(() => {
    document.documentElement.lang = originalLang;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('優先套用已儲存的語系，並且事件能讀到更新後的根元素', async () => {
    storage.write(settingsKey, '{"lang":"zh-TW","master":0.4}');
    const listener = vi.fn(() => document.documentElement.lang);
    window.addEventListener('ro-lang', listener, { once: true });
    const service = TestBed.inject(TranslateService);
    await service.initialize();

    expect(service.locale()).toBe('zh-TW');
    expect(document.documentElement.lang).toBe('zh-TW');
    expect(listener.mock.results[0]?.value).toBe('zh-TW');
    expect(service.translate('global.options')).toBe('選項');
  });

  it.each(['{"lang":"fr-FR"}', '{損壞', '{}'])('設定不可用時使用繁中 %s', async (raw) => {
    storage.write(settingsKey, raw);
    const service = TestBed.inject(TranslateService);
    await service.initialize();

    expect(service.locale()).toBe('zh-TW');
    expect(service.translate('global.options')).toBe('選項');
    expect(requests).toEqual(['locales/zh-tw/global.json']);
  });

  it('OnPush 元件能在切換後更新文字與無障礙標籤，並保留音量', async () => {
    storage.write(settingsKey, '{"lang":"es","master":0.4}');
    const service = TestBed.inject(TranslateService);
    await service.initialize();
    const fixture = TestBed.createComponent(TranslationExample);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.textContent?.trim()).toBe('Opciones');
    expect(fixture.nativeElement.querySelector('p')?.textContent).toBe('Hola, Marina');

    await service.setLocale('ja');
    await fixture.whenStable();

    expect(document.documentElement.lang).toBe('ja');
    expect(button.textContent?.trim()).toBe('設定');
    expect(button.getAttribute('aria-label')).toBe('設定');
    expect(button.title).toBe('設定');
    expect(fixture.nativeElement.querySelector('p')?.getAttribute('aria-label')).toBe('こんにちは、Marina');
    expect(JSON.parse(storage.read(settingsKey)!)).toEqual({ lang: 'ja', master: 0.4 });
  });

  it('較早完成或較晚返回的舊請求都不能覆蓋最後的語系選擇', async () => {
    storage.write(settingsKey, '{"lang":"en","master":0.6}');
    const service = TestBed.inject(TranslateService);

    await Promise.all([service.initialize(), service.setLocale('zh-TW'), service.setLocale('es')]);

    expect(service.locale()).toBe('es');
    expect(document.documentElement.lang).toBe('es');
    expect(JSON.parse(storage.read(settingsKey)!)).toEqual({ lang: 'es', master: 0.6 });
  });

  it('瀏覽器阻擋儲存時仍能切換本次工作階段的語系', async () => {
    const fail = () => {
      throw new DOMException('拒絕存取', 'SecurityError');
    };
    TestBed.overrideProvider(LOCAL_STORAGE_PORT, {
      useValue: { ...storage, read: fail, write: fail },
    });
    const service = TestBed.inject(TranslateService);
    await service.initialize();
    expect(service.locale()).toBe('zh-TW');

    await service.setLocale('ja');
    expect(service.locale()).toBe('ja');
  });
  it.each([
    ['es', 'es-es'], ['en', 'en-us'], ['zh-TW', 'zh-tw'], ['pt-BR', 'pt-br'], ['ja', 'ja-jp'],
  ])('舊語系 %s 從 %s 載入，僅啟動全域與繁中資料', async (saved, folder) => {
    storage.write(settingsKey, JSON.stringify({ lang: saved }));
    const service = TestBed.inject(TranslateService);
    await service.initialize();
    expect(service.locale()).toBe(saved);
    const expected = new Set(['locales/zh-tw/global.json', `locales/${folder}/global.json`]);
    expect(new Set(requests)).toEqual(expected);
    expect(requests).toHaveLength(expected.size);
    expect(JSON.parse(storage.read(settingsKey)!).lang).toBe(saved);
  });

  it('路由載入目前與繁中領域，語系切換沿用清單與已完成的目錄', async () => {
    storage.write(settingsKey, '{"lang":"es-es"}');
    const service = TestBed.inject(TranslateService);
    await service.initialize();
    expect(service.t('global.onlyChinese')).toBe('繁中後備');
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(service.t('global.missing')).toBe('global.missing');
    expect(service.t('global.missing')).toBe('global.missing');
    expect(warning).toHaveBeenCalledTimes(1);
    await Promise.all([service.preloadDomains(['pet']), service.preloadDomains(['pet'])]);
    expect(service.t('pet.training.title')).toBe('Habilidades de mascota');
    await service.setLocale('ja-jp');
    expect(service.t('pet.training.title')).toBe('ペットスキル');
    await service.setLocale('zh-tw');
    expect(service.t('pet.training.title')).toBe('寵物技能');
    expect(requests.filter((path) => path.includes('/pet.json'))).toEqual([
      'locales/es-es/pet.json', 'locales/zh-tw/pet.json', 'locales/ja-jp/pet.json',
    ]);
  });

});
