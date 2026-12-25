import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';

export const RoBrandVariant = {
  Splash: 'splash',
  Compact: 'compact',
} as const;

/** 依啟動畫面或窄版區域決定品牌標誌的排版。 */
export type RoBrandVariant = (typeof RoBrandVariant)[keyof typeof RoBrandVariant];

/**
 * RO Survivors 共用標誌元件（標題頁 splash 與角色列表 compact 共用）。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-hOcO6pzu.css（.sp-logo / .brand）。
 */
@Component({
  selector: 'ro-brand',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <div
      class="brand"
      [class.splash]="variant() === 'splash'"
      [class.compact]="variant() === 'compact'"
    >
      <h1 class="brand-name">
        <span class="brand-ro">RO</span><b class="brand-sub">Survivors</b>
      </h1>
      @if (subtitle()) {
        <small class="brand-pill">{{ subtitle() }}</small>
      }
      @if (variant() === 'splash') {
        <!-- 原作 .sp-tags（main-hOcO6pzu.css）：BETA 與站名兩格。 -->
        <div class="brand-tags">
          <span class="brand-tag">BETA</span>
          <span class="brand-tag light">{{ 'global.brand.website' | translate }}</span>
        </div>
      }
      <ng-content />
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    /* 原作 .sp-tags、.sp-tag（main-hOcO6pzu.css）。 */
    .brand-tags {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin-top: 6px;
    }
    .brand-tag {
      text-align: center;
      text-transform: uppercase;
      font-size: var(--fs-sm);
      font-weight: 900;
      letter-spacing: 1px;
      color: #fff;
      background: var(--ro-blue-fill);
      border-radius: 6px;
      padding: 3px 8px;
      line-height: 1.2;
      box-shadow: 0 2px 6px #24418e40;
    }
    .brand-tag.light {
      color: var(--ro-blue-3);
      background: var(--ro-surface);
      text-transform: none;
      letter-spacing: 0;
    }
    .brand {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      line-height: 0.95;
    }
    .brand.splash {
      gap: 10px;
    }
    .brand.compact {
      gap: 8px;
      margin-bottom: var(--ro-brand-compact-margin, 12px);
      line-height: 1;
    }
    .brand-name {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0;
      margin: 0;
      text-transform: uppercase;
    }
    .brand-ro {
      font-family: 'Cinzel Decorative', Georgia, serif;
      font-weight: 900;
      letter-spacing: 0;
      line-height: 0.95;
      background: linear-gradient(#fff6c8, #ffd54a 45%, #c98512);
      -webkit-background-clip: text;
      background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .brand.splash .brand-ro {
      font-size: var(--ro-brand-splash-ro-size, clamp(64px, 10vw, 150px));
      filter: drop-shadow(2px 0 0 #5a3206) drop-shadow(-2px 0 0 #5a3206)
        drop-shadow(0 -2px 0 #5a3206) drop-shadow(0 4px 0 #5a3206)
        drop-shadow(0 10px 14px rgb(40 30 10 / 0.4));
    }
    .brand.compact .brand-ro {
      font-size: var(--ro-brand-compact-ro-size, clamp(44px, 6vw, 72px));
      filter: drop-shadow(1.5px 0 0 #5a3206) drop-shadow(-1.5px 0 0 #5a3206)
        drop-shadow(0 -1.5px 0 #5a3206) drop-shadow(0 3px 0 #5a3206)
        drop-shadow(0 6px 10px rgb(40 30 10 / 0.4));
    }
    .brand-sub {
      margin-top: 0.14em;
      font-family: Cinzel, Georgia, serif;
      font-weight: 900;
      letter-spacing: 0.22em;
      text-indent: 0.22em;
      line-height: 1.1;
      color: #fff;
      background: linear-gradient(#7f9de0, #3a5bb4 60%, #2f4d9e);
      clip-path: polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%);
      text-shadow: 0 2px 0 #1d3577;
    }
    .brand.splash .brand-sub {
      padding: 0.12em 1.1em 0.1em;
      font-size: var(--ro-brand-splash-name-size, clamp(24px, 3.6vw, 54px));
      filter: drop-shadow(0 8px 10px rgb(20 40 110 / 0.35));
    }
    .brand.compact .brand-sub {
      padding: 0.14em 1.1em 0.1em;
      font-size: var(--ro-brand-compact-name-size, clamp(17px, 2.2vw, 26px));
      filter: drop-shadow(0 6px 8px rgb(20 40 110 / 0.35));
    }
    .brand-pill {
      color: var(--ro-blue-3);
      background: light-dark(rgb(255 255 255 / 0.78), color-mix(in srgb, var(--ro-surface) 78%, transparent));
      border-radius: 999px;
      font-weight: 800;
      text-shadow: none;
    }
    .brand.splash .brand-pill {
      font-size: var(--ro-brand-splash-subtitle-size, clamp(13px, 1.3vw, 18px));
      letter-spacing: 0.5px;
      padding: 6px 14px;
      box-shadow: 0 2px 8px rgb(36 65 142 / 0.18);
    }
    .brand.compact .brand-pill {
      font-size: var(--fs-md);
      letter-spacing: 1px;
      padding: 4px 12px;
    }
    @media (max-width: 820px) {
      .brand.splash {
        gap: 6px;
      }
      .brand.compact {
        margin-bottom: var(--ro-brand-compact-margin, 8px);
        gap: 5px;
      }
    }
    @media (max-width: 590px) {
      .brand.compact .brand-ro {
        font-size: var(--ro-brand-compact-ro-size, 38px);
      }
      .brand.compact .brand-sub {
        font-size: var(--ro-brand-compact-name-size, 15px);
      }
      .brand.compact .brand-pill {
        font-size: var(--fs-sm);
        padding: 3px 10px;
      }
    }
  `,
})
export class RoBrandComponent {
  readonly variant = input<RoBrandVariant>('splash');
  readonly subtitle = input<string>('');
}
