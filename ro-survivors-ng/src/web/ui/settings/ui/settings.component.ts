import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  COLOR_THEMES, DAMAGE_NUMBER_SCALES, FRAME_RATES, PlayerPreferencesRepository, QUALITY_OPTIONS, UI_SCALES,
} from '@web/adapters/player-settings';
import type { PlayerPreferences, SettingsTab } from '@web/adapters/player-settings';
import { isLocale, localeKeySegment, localeOptions, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { APP_BUILD_INFO, formatAppVersion, RoButtonDirective, RoTabsComponent } from '@web/ui/controls';
import { InstallPrompt } from '@web/adapters/settings';

/** 依偏好值型別限制可編輯的設定鍵。 */
type KeyOfType<T> = {
  [Key in keyof PlayerPreferences]-?: PlayerPreferences[Key] extends T ? Key : never;
}[keyof PlayerPreferences];

const sound = [
  { key: 'master', label: 'settings.sound.master', hint: 'settings.sound.masterHint' },
  { key: 'music', label: 'settings.sound.music', hint: 'settings.sound.musicHint' },
  { key: 'sfx', label: 'settings.sound.effects', hint: 'settings.sound.effectsHint' },
  { key: 'ambient', label: 'settings.sound.ambient', hint: 'settings.sound.ambientHint' },
  { key: 'ui', label: 'settings.sound.interface', hint: 'settings.sound.interfaceHint' },
] as const;
const tabs = [
  { id: 'sound', label: 'settings.tab.sound' },
  { id: 'graphics', label: 'settings.tab.graphics' },
  { id: 'game', label: 'settings.tab.game' },
  { id: 'lang', label: 'global.language' },
  { id: 'controls', label: 'settings.tab.controls' },
] as const;
const game = [
  {
    key: 'damageNumbers',
    label: 'settings.game.damageNumbers',
    hint: 'settings.game.damageNumbersHint',
  },
  {
    key: 'straightNumbers',
    label: 'settings.game.straightNumbers',
    hint: 'settings.game.straightNumbersHint',
  },
  {
    key: 'comboSummaryOnly',
    label: 'settings.game.comboSummaryOnly',
    hint: 'settings.game.comboSummaryOnlyHint',
  },
  {
    key: 'screenShake',
    label: 'settings.game.screenShake',
    hint: 'settings.game.screenShakeHint',
  },
  {
    key: 'criticalScreenShake',
    label: 'settings.game.criticalScreenShake',
    hint: 'settings.game.criticalScreenShakeHint',
  },
  {
    key: 'criticalVibration',
    label: 'settings.game.criticalVibration',
    hint: 'settings.game.criticalVibrationHint',
  },
  { key: 'cheatsEnabled', label: 'settings.game.cheatsEnabled', hint: 'settings.game.cheatsEnabledHint' },
  {
    key: 'autoPause',
    label: 'settings.game.autoPause',
    hint: 'settings.game.autoPauseHint',
  },
  { key: 'autoPickCards', label: 'settings.game.autoPickCards', hint: 'settings.game.autoPickCardsHint' },
  { key: 'autoOpenChests', label: 'settings.game.autoOpenChests', hint: 'settings.game.autoOpenChestsHint' },
  { key: 'compactDrops', label: 'settings.game.compactDrops', hint: 'settings.game.compactDropsHint' },
] as const;

/** 顯示各分頁設定並透過偏好服務保存變更。 */
@Component({
  selector: 'app-settings',
  imports: [DecimalPipe, NgTemplateOutlet, TranslatePipe, RoButtonDirective, RoTabsComponent],
  providers: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.css',
})
/** 顯示並保存遊戲偏好。 */
export class SettingsComponent {
  private readonly i18n = inject(TranslateService);
  private readonly translate = inject(TranslatePipe);
  private readonly repository = inject(PlayerPreferencesRepository);
  private readonly buildInfo = inject(APP_BUILD_INFO);
  protected readonly installPrompt = inject(InstallPrompt);
  protected readonly current = this.repository.preferences;
  protected readonly saveFailed = this.repository.saveFailed;
  protected readonly locale = this.i18n.locale;
  protected readonly locales = localeOptions.map(({ id }) => ({
    id, label: `settings.languageNames.${localeKeySegment(id)}`,
  }));
  protected readonly sounds = sound;
  protected readonly game = game;
  protected readonly damageScales = DAMAGE_NUMBER_SCALES;
  protected readonly damageScaleLabels = {
    0.8: 'settings.game.damageSmall',
    1.2: 'settings.game.damageStandard',
    1.5: 'settings.game.damageLarge',
    1.8: 'settings.game.damageExtraLarge',
  } as const;
  protected readonly scales = UI_SCALES;
  protected readonly fps = FRAME_RATES;
  protected readonly colorThemes = COLOR_THEMES;
  protected readonly colorThemeLabels = {
    system: 'settings.graphics.themeSystem',
    light: 'settings.graphics.themeLight',
    dark: 'settings.graphics.themeDark',
  } as const;
  protected readonly quality = QUALITY_OPTIONS;
  protected readonly qualityLabels = { high: 'settings.quality.high', mid: 'settings.quality.medium', low: 'settings.quality.low' };
  protected readonly tab = signal<SettingsTab>('sound');
  protected readonly tabs = computed(() =>
    tabs.map((entry) => ({ ...entry, label: this.translate.transform(entry.label) })),
  );

  /** 供外層 OptionsComponent 頁尾使用（恢復預設值、安裝、版本）。 */
  readonly canReset = computed(() => this.tab() !== 'lang');
  readonly canInstall = this.installPrompt.available;
  readonly versionLabel = formatAppVersion(this.buildInfo);

  /** 僅重設目前設定分頁。 */
  reset(): void {
    this.repository.reset(this.tab());
  }

  /** 由使用者操作觸發瀏覽器的安裝提示。 */
  install(): void {
    void this.installPrompt.install();
  }

  /** 頁籤列需要橫向捲動時，將取得焦點的頁籤帶入可視範圍。 */
  protected revealFocusedTab(event: FocusEvent): void {
    const tab = event.target;
    const scroller = event.currentTarget;
    if (tab instanceof HTMLElement && scroller instanceof HTMLElement
      && scroller.scrollWidth > scroller.clientWidth) {
      tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  /** 依目前設定決定可見分頁。 */
  protected showTab(id: string): void {
    const tab = tabs.find((entry) => entry.id === id);
    if (tab) this.tab.set(tab.id);
  }

  /** 讀取布林偏好的勾選狀態。 */
  protected checked(key: KeyOfType<boolean>): boolean {
    return this.current()[key];
  }

  /** 切換指定布林偏好並提交變更。 */
  protected toggle(key: KeyOfType<boolean>, value: boolean): void {
    this.repository.patch({ [key]: value });
  }

  /** 將設定值轉為百分比顯示。 */
  protected percent(key: KeyOfType<number>, value: string): void {
    this.repository.patch({ [key]: Number(value) / 100 });
  }

  /** 儲存選單值。數值欄位在存入前轉回數字。 */
  protected value(key: 'colorTheme' | 'fxQuality' | 'resolution' | 'uiScale' | 'fpsLimit' | 'numberDisplay' | 'damageNumberScale', value: string): void {
    this.repository.patch({
      [key]: key === 'damageNumberScale' || key === 'uiScale' || key === 'fpsLimit' ? Number(value) : value,
    });
  }

  /** 處理使用者選取的介面語系。 */
  protected async language(locale: string): Promise<void> {
    if (!isLocale(locale)) return;
    await this.i18n.setLocale(locale);
  }
}
