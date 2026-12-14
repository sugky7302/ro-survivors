import { TestBed } from '@angular/core/testing';
import { PlayerPreferencesRepository, SETTINGS_KEY } from '@web/adapters/player-settings';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { ExpandedContentSetting, readExpandedContentSetting } from '@web/adapters/settings';
import { SettingsComponent } from './settings.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

import { describe, expect, it, vi } from 'vitest';

useLocaleFixtures();

/** 隔離設定測試的儲存內容。 */
function memoryStorage(initial: Record<string, string> = {}): StoragePort {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    keys: () => [...map.keys()],
    read: (key) => map.get(key) ?? null,
    write: (key, value) => { map.set(key, value); },
    remove: (key) => { map.delete(key); },
  };
}

describe('SettingsComponent 與 ExpandedContentSetting（擴充內容設定）', () => {
  it('音效與遊戲分頁顯示三個打擊回饋開關並保存關閉狀態', async () => {
    const storage = memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ lang: 'zh-TW' }) });
    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
    });
    await TestBed.inject(TranslateService).preloadDomains(['settings']);
    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const pitch = root.querySelector<HTMLInputElement>('[aria-label="累計命中音調上揚"]')!;
    expect(pitch.checked).toBe(true);
    pitch.click();
    Array.from(root.querySelectorAll<HTMLButtonElement>('#opt-tabs button'))
      .find((button) => button.textContent?.includes('遊戲'))!.click();
    fixture.detectChanges();
    for (const label of ['暴擊畫面震動', '手機暴擊震動']) {
      const toggle = root.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)!;
      expect(toggle.checked).toBe(true);
      toggle.click();
    }
    expect(JSON.parse(storage.read(SETTINGS_KEY)!)).toMatchObject({
      cumulativeHitPitch: false, criticalScreenShake: false, criticalVibration: false,
    });
  });

  it('外觀由舊偏好跟隨系統，手動指定後保留，畫面分頁重設後再追蹤系統', async () => {
    const storage = memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ lang: 'zh-TW' }) });
    const system = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', vi.fn(() => system));
    try {
      TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
      await TestBed.inject(TranslateService).preloadDomains(['settings']);
      const fixture = TestBed.createComponent(SettingsComponent);
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      Array.from(root.querySelectorAll<HTMLButtonElement>('#opt-tabs button'))
        .find((button) => button.textContent?.includes('畫面'))!.click();
      fixture.detectChanges();
      const select = root.querySelector<HTMLSelectElement>('#color-theme')!;
      expect(select.labels?.[0]?.textContent).toContain('外觀');
      expect(select.value).toBe('system');
      expect(document.documentElement.dataset['theme']).toBe('dark');

      select.value = 'light';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(JSON.parse(storage.read(SETTINGS_KEY)!)).toMatchObject({ colorTheme: 'light' });
      expect(document.documentElement.dataset['theme']).toBe('light');
      system.dispatchEvent(new Event('change'));
      expect(document.documentElement.dataset['theme']).toBe('light');

      fixture.componentInstance.reset();
      fixture.detectChanges();
      expect(TestBed.inject(PlayerPreferencesRepository).preferences().colorTheme).toBe('system');
      expect(document.documentElement.dataset['theme']).toBe('dark');
      system.matches = false;
      system.dispatchEvent(new Event('change'));
      expect(document.documentElement.dataset['theme']).toBe('light');
    } finally {
      delete document.documentElement.dataset['theme'];
      vi.unstubAllGlobals();
    }
  });

  it('舊存檔預設縮寫，切換後儲存原始數字，並可由遊戲分頁重設', async () => {
    const storage = memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ lang: 'zh-TW' }) });
    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
    });
    await TestBed.inject(TranslateService).preloadDomains(['settings']);
    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    Array.from(root.querySelectorAll<HTMLButtonElement>('#opt-tabs button'))
      .find((button) => button.textContent?.includes('遊戲'))!.click();
    fixture.detectChanges();

    const size = root.querySelector<HTMLSelectElement>('#damage-number-scale')!;
    expect(size.value).toBe('1.2');
    expect(Array.from(size.options, option => option.value)).toEqual(['0.8', '1.2', '1.5', '1.8']);
    size.value = '1.8';
    size.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(JSON.parse(storage.read(SETTINGS_KEY)!)).toMatchObject({ damageNumberScale: 1.8 });
    const select = root.querySelector<HTMLSelectElement>('#number-display')!;
    expect(select.labels?.[0]?.textContent).toContain('數字顯示');
    expect(select.value).toBe('compact');
    select.value = 'raw';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(JSON.parse(storage.read(SETTINGS_KEY)!)).toMatchObject({ numberDisplay: 'raw' });
    expect(select.value).toBe('raw');
    fixture.componentInstance.reset();
    fixture.detectChanges();
    expect(JSON.parse(storage.read(SETTINGS_KEY)!)).toMatchObject({ numberDisplay: 'compact' });
    expect(select.value).toBe('compact');
    expect(size.value).toBe('1.2');
  });

  it('舊存檔缺少 expandedContent 欄位時預設視為開啟，並將開關放在遊戲分頁原作設定之後', async () => {
    const storage = memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ lang: 'zh-TW', damageNumbers: false }) });
    expect(readExpandedContentSetting(storage)).toBe(true);

    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['settings', 'card', 'battle', 'equipment']);
    const expanded = TestBed.inject(ExpandedContentSetting);
    expect(expanded.isEnabled()).toBe(true);

    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    // 切換至「遊戲」分頁
    const gameTab = Array.from(root.querySelectorAll<HTMLButtonElement>('#opt-tabs button')).find((btn) =>
      btn.textContent?.includes('遊戲'),
    )!;
    gameTab.click();
    fixture.detectChanges();

    const rows = Array.from(root.querySelectorAll<HTMLElement>('#opt-body .opt-row'));
    const lastRow = rows[rows.length - 1]!;
    expect(lastRow.textContent).toContain('擴充內容');
    expect(lastRow.textContent).toContain('加入原作沒有的 RO 內容（屬性、卡片等）');
    // 原作「介面大小」仍在「擴充內容」之前
    expect(rows[rows.length - 2]?.textContent).toContain('介面大小');

    const toggle = lastRow.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(toggle.checked).toBe(true);

    // 關閉開關後即時更新公開服務與 ro-survivors:settings 儲存值
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(expanded.enabled()).toBe(false);
    expect(expanded.isEnabled()).toBe(false);
    expect(readExpandedContentSetting(storage)).toBe(false);
    expect(JSON.parse(storage.read(SETTINGS_KEY)!)).toMatchObject({
      lang: 'zh-TW',
      damageNumbers: false,
      expandedContent: false,
    });
  });

  it('擴充語系與 6 張擴充卡片名稱於四種語言與西文皆正確翻譯', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() }],
    });
    const i18n = TestBed.inject(TranslateService);

    await i18n.preloadDomains(['settings', 'card', 'battle', 'equipment']);
    expect(i18n.translate('settings.game.expandedContent')).toBe('擴充內容');
    expect(i18n.translate('battle.dataLabel.label15DamageToLargeTargetsXcb1bea6f')).toBe('對大型目標傷害 +15%');
    expect(i18n.translate('battle.dataLabel.label30DamageFromUndeadElementX5d416d03')).toBe('受到不死屬性傷害 -30%');
    expect(i18n.translate('card.4071.name')).toBe('獸人腐屍卡片');
    expect(i18n.translate('card.4126.name')).toBe('米洛斯卡片');
    expect(i18n.translate('card.4340.name')).toBe('玩偶熊卡片');

    await i18n.setLocale('en');
    expect(i18n.translate('settings.game.expandedContent')).toBe('Expanded content');
    expect(i18n.translate('battle.dataLabel.label15DamageToLargeTargetsXcb1bea6f')).toBe('+15% damage to Large targets');
    expect(i18n.translate('card.4126.name')).toBe('Minorous Card');

    await i18n.setLocale('pt-BR');
    expect(i18n.translate('settings.game.expandedContent')).toBe('Conteúdo ampliado');
    expect(i18n.translate('battle.dataLabel.label5AtkX57611c5f')).toBe('+5 ATQ');
    expect(i18n.translate('card.4071.name')).toBe('Carta Orc Zumbi');

    await i18n.setLocale('ja');
    expect(i18n.translate('settings.game.expandedContent')).toBe('拡張コンテンツ');
    expect(i18n.translate('battle.dataLabel.label30DamageFromUndeadRaceX1ca6ff39')).toBe('不死形モンスターからのダメージ -30%');
    expect(i18n.translate('card.4340.name')).toBe('ベアドールカード');
  });
});
