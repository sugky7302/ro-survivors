import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@shared/lib/storage';
import { TranslatePipe, TranslateService } from './index';

const settingsKey = 'ro-survivors:settings';

@Component({
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button [attr.aria-label]="'Opciones' | translate" [title]="'Opciones' | translate">
      {{ 'Opciones' | translate }}
    </button>
  `,
})
class TranslationExample {}

describe('語系服務', () => {
  let entries: Map<string, string>;
  let storage: StoragePort;
  let originalLang: string;

  beforeEach(() => {
    entries = new Map();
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
    expect(service.translate('Opciones')).toBe('選項');
  });

  it.each(['{"lang":"fr-FR"}', '{損壞', '{}'])('設定不可用時依瀏覽器語言選擇 %s', async (raw) => {
    storage.write(settingsKey, raw);
    const service = TestBed.inject(TranslateService);
    await service.initialize();

    expect(service.locale()).toBe('pt-BR');
    expect(service.translate('Opciones')).toBe('Opções');
  });

  it('OnPush 元件能在切換後更新文字與無障礙標籤，並保留音量', async () => {
    storage.write(settingsKey, '{"lang":"es","master":0.4}');
    const service = TestBed.inject(TranslateService);
    await service.initialize();
    const fixture = TestBed.createComponent(TranslationExample);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.textContent?.trim()).toBe('Opciones');

    await service.setLocale('ja');
    await fixture.whenStable();

    expect(document.documentElement.lang).toBe('ja');
    expect(button.textContent?.trim()).toBe('設定');
    expect(button.getAttribute('aria-label')).toBe('設定');
    expect(button.title).toBe('設定');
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
    expect(service.locale()).toBe('pt-BR');

    await service.setLocale('ja');
    expect(service.locale()).toBe('ja');
  });
});
