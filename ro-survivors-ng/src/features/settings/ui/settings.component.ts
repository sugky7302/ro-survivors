import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  COLOR_THEMES,
  FRAME_RATES,
  PlayerPreferencesRepository,
  QUALITY_OPTIONS,
  UI_SCALES,
} from '@entities/player-settings';
import type { PlayerPreferences, SettingsTab } from '@entities/player-settings';
import { isLocale, localeKeySegment, localeOptions, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import {
  APP_BUILD_INFO,
  formatAppVersion,
  RoButtonDirective,
  RoTabsComponent,
} from '@shared/ui';
import { InstallPrompt } from '../model/install-prompt';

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
] as const;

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

  reset(): void {
    this.repository.reset(this.tab());
  }

  install(): void {
    void this.installPrompt.install();
  }

  protected showTab(id: string): void {
    const tab = tabs.find((entry) => entry.id === id);
    if (tab) this.tab.set(tab.id);
  }

  protected checked(key: KeyOfType<boolean>): boolean {
    return this.current()[key];
  }

  protected toggle(key: KeyOfType<boolean>, value: boolean): void {
    this.repository.patch({ [key]: value });
  }

  protected percent(key: KeyOfType<number>, value: string): void {
    this.repository.patch({ [key]: Number(value) / 100 });
  }

  /** 儲存選單值。數值欄位在存入前轉回數字。 */
  protected value(key: 'colorTheme' | 'fxQuality' | 'resolution' | 'uiScale' | 'fpsLimit' | 'numberDisplay', value: string): void {
    this.repository.patch({
      [key]: key === 'uiScale' || key === 'fpsLimit' ? Number(value) : value,
    });
  }

  protected async language(locale: string): Promise<void> {
    if (!isLocale(locale)) return;
    await this.i18n.setLocale(locale);
  }
}
