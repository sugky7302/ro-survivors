import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { resolvePublicationLocale } from './publication-translate.pipe';

const copy = {
  es: [
    'RO Survivors es un juego de fans independiente. Esta edición de código abierto se juega en solitario y funciona con los datos del navegador.',
    'El navegador guarda la partida y las preferencias en este dispositivo. Puedes exportar o importar tu partida desde la selección de personaje.',
    'Ragnarok Online, sus personajes, gráficos y sonidos pertenecen a sus respectivos titulares. Los recursos de terceros conservan sus licencias y avisos originales.',
    'El juego original fue creado y diseñado por Reven4nt. Esta edición independiente reconstruye el cliente para jugar en solitario.',
    'Esta edición no está afiliada ni cuenta con el respaldo de Gravity Co., Ltd. ni de Lee Myoung-Jin (studio DTDS).',
  ],
  en: [
    'RO Survivors is an independent fan game. This open-source edition is single-player and runs with data stored in the browser.',
    'Your browser stores progress and preferences on this device. You can export or import a save from character selection.',
    'Ragnarok Online, its characters, graphics and sounds belong to their respective owners. Third-party assets retain their original licenses and notices.',
    'Reven4nt designed and created the original game. This independent edition rebuilds the client for single-player play.',
    'This edition is neither affiliated with nor endorsed by Gravity Co., Ltd. or Lee Myoung-Jin (studio DTDS).',
  ],
  'zh-TW': [
    'RO Survivors 是獨立同人遊戲。此開源版本提供單機遊玩，並使用瀏覽器中的資料。',
    '瀏覽器會在這台裝置儲存遊戲進度與偏好。你可以在角色選擇頁匯出或匯入存檔。',
    '《仙境傳說》及其角色、圖像與音效均屬各自權利人所有。第三方素材適用各自的原始授權與聲明。',
    '原版遊戲由 Reven4nt 設計與創作。此獨立版本重寫遊戲客戶端，以支援單機遊玩。',
    '此版本與 Gravity Co., Ltd. 或 Lee Myoung-Jin（studio DTDS）沒有隸屬關係，也未獲其背書。',
  ],
} as const;

@Component({
  selector: 'app-legal-notice',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article [attr.lang]="language()">
      @if (!credits()) {
        <p>{{ content()[0] | translate }}</p>
        <p>{{ content()[1] | translate }}</p>
      }
      <p id="ragnarok">{{ content()[2] | translate }}</p>
      <p id="reven4nt">{{ content()[3] | translate }}</p>
      <p><strong>© Gravity Co., Ltd. &amp; Lee Myoung-Jin (studio DTDS)</strong></p>
      <p>{{ content()[4] | translate }}</p>
      @if (credits()) {
        <p>{{ 'Música' | translate }} · SoundTeMP</p>
        <p>Angular · Three.js</p>
      }
    </article>
  `,
  styles: `
    article {
      line-height: 1.6;
      user-select: text;
    }
    article p {
      margin: 0 0 12px;
    }
  `,
})
export class LegalNoticeComponent {
  private readonly i18n = inject(TranslateService);
  readonly credits = input(false);
  readonly requestedLanguage = input<string | null>(null);
  protected readonly language = computed(() =>
    resolvePublicationLocale(this.requestedLanguage(), this.i18n.locale()),
  );
  protected readonly content = computed(() => copy[this.language()]);
}
