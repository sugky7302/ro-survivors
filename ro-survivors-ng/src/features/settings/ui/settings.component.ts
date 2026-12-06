import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  FRAME_RATES,
  PlayerPreferencesRepository,
  QUALITY_OPTIONS,
  UI_SCALES,
} from '@entities/player-settings';
import type { PlayerPreferences, SettingsTab } from '@entities/player-settings';
import { isLocale, localeOptions, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import {
  APP_BUILD_INFO,
  formatOptionsVersion,
  RoButtonDirective,
  RoTabsComponent,
} from '@shared/ui';
import { InstallPrompt } from '../model/install-prompt';

type KeyOfType<T> = {
  [Key in keyof PlayerPreferences]-?: PlayerPreferences[Key] extends T ? Key : never;
}[keyof PlayerPreferences];

const sound = [
  { key: 'master', label: 'Volumen general', hint: 'Todo el sonido del juego' },
  { key: 'music', label: 'Música', hint: 'Temas de Prontera, los campos y los MVP' },
  { key: 'sfx', label: 'Efectos', hint: 'Habilidades, golpes, monstruos y botín' },
  { key: 'ambient', label: 'Ambiente', hint: 'Viento, tormentas y animales' },
  { key: 'ui', label: 'Interfaz', hint: 'Equipar, vender y subir estadísticas' },
] as const;
const tabs = [
  { id: 'sound', label: 'Sonido' },
  { id: 'graphics', label: 'Gráficos' },
  { id: 'game', label: 'Juego' },
  { id: 'lang', label: 'Idioma' },
  { id: 'controls', label: 'Controles' },
] as const;
const game = [
  {
    key: 'damageNumbers',
    label: 'Números de daño',
    hint: 'El daño que haces y recibes sobre los personajes',
  },
  {
    key: 'straightNumbers',
    label: 'Números en línea recta',
    hint: 'Suben derechos y se desvanecen, en vez del arco de RO',
  },
  {
    key: 'screenShake',
    label: 'Temblor de pantalla',
    hint: 'Magnum Break, meteoritos y otros golpes fuertes',
  },
  {
    key: 'autoPause',
    label: 'Pausa automática',
    hint: 'Pausa la partida al cambiar de pestaña o de app',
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
export class SettingsComponent {
  private readonly i18n = inject(TranslateService);
  private readonly translate = inject(TranslatePipe);
  private readonly repository = inject(PlayerPreferencesRepository);
  private readonly buildInfo = inject(APP_BUILD_INFO);
  protected readonly installPrompt = inject(InstallPrompt);
  protected readonly current = this.repository.preferences;
  protected readonly saveFailed = this.repository.saveFailed;
  protected readonly locale = this.i18n.locale;
  protected readonly locales = localeOptions;
  protected readonly sounds = sound;
  protected readonly game = game;
  protected readonly scales = UI_SCALES;
  protected readonly fps = FRAME_RATES;
  protected readonly quality = QUALITY_OPTIONS;
  protected readonly qualityLabels = { high: 'Alta', mid: 'Media', low: 'Baja' };
  protected readonly tab = signal<SettingsTab>('sound');
  protected readonly tabs = computed(() =>
    tabs.map((entry) => ({ ...entry, label: this.translate.transform(entry.label) })),
  );

  /** 供外層 OptionsComponent 頁尾使用（恢復預設值、安裝、版本）。 */
  readonly canReset = computed(() => this.tab() !== 'lang');
  readonly canInstall = this.installPrompt.available;
  readonly versionLabel = computed(() => formatOptionsVersion(this.buildInfo, this.locale()));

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

  protected value(key: 'fxQuality' | 'resolution' | 'uiScale' | 'fpsLimit', value: string): void {
    this.repository.patch({
      [key]: key === 'uiScale' || key === 'fpsLimit' ? Number(value) : value,
    });
  }

  protected async language(locale: string): Promise<void> {
    if (!isLocale(locale)) return;
    await this.i18n.setLocale(locale);
  }
}
