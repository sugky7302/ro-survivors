/**
 * 關卡難度滑桿與詞條設定面板（可內嵌於關卡選擇視窗或置於獨立視窗中）。
 * 包含 5 項敵人強度滑桿（達 soloMax）、倍速 1x/2x/3x、選卡數 1..2、Bank／簡易模式、Tier 3 四項詞條與即時獎勵倍率。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_PACE_OPTIONS,
  DIFFICULTY_PICK_RANGE,
  DIFFICULTY_SLIDERS,
  TIER3_MODIFIERS,
  TIER3_MODIFIER_MIN_STAGE_TIER,
  applyEasyPreset,
  calculateBaseRewardMult,
  calculateFinalDropMult,
  clearTier3Modifiers,
  countTier3Modifiers,
  getSliderMax,
  normalizeDifficulty,
  type DifficultyConfig,
  type DifficultyPace,
  type DifficultySliderKey,
  type Tier3ModifierKey,
} from '@entities/difficulty';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';

const SLIDER_LABELS_ES: Readonly<Record<DifficultySliderKey, string>> = {
  count: 'Número de enemigos',
  damage: 'Daño de los enemigos',
  hp: 'Vida de los enemigos',
  speed: 'Velocidad de los enemigos',
  events: 'Número de eventos',
};

const T3_NAME_ES: Readonly<Record<Tier3ModifierKey, string>> = {
  bossUp: 'Jefes más fuertes',
  revenge: 'Venganza',
  totem: 'Shamanistic Totem',
  caster: 'Shamanistic Caster',
};

const T3_DESC_ES: Readonly<Record<Tier3ModifierKey, string>> = {
  bossUp: 'Los jefes tienen más vida y daño, lanzan sus skills más seguido y tienen un ataque nuevo.',
  revenge: 'Al morir, un monstruo puede curar y dar fuerza a los de su alrededor.',
  totem: 'Un tótem en algún punto del mapa da fuerza a todos los monstruos cada 10 s.',
  caster: 'Un chamán en algún punto del mapa te lanza skills sin parar.',
};

@Component({
  selector: 'ro-difficulty-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, TranslatePipe],
  template: `
    <div class="diff-panel">
      <div class="diff-summary">
        <div class="mult-badge">
          <span>{{ 'Botín' | translate }}</span>
          <b>×{{ finalDropMult().toFixed(2) }}</b>
        </div>
        <div class="mult-sub">
          <span>Base ×{{ baseRewardMult().toFixed(2) }}</span>
          @if (activeT3Count() > 0) {
            <span class="t3-chip">T3 +{{ activeT3Count() * 20 }}%</span>
          }
        </div>
        <div class="quick-btns">
          <button type="button" roButton size="small" (click)="resetAll()">
            100%
          </button>
          <button type="button" roButton size="small" variant="primary" (click)="setMaxSolo()">
            MAX
          </button>
        </div>
      </div>

      <div class="sliders-list">
        @for (slider of sliders; track slider.key) {
          <label class="slider-row" [attr.data-slider]="slider.key">
            <span class="slider-name">{{ sliderLabelKey(slider.key) | translate }}</span>
            <input
              type="range"
              [min]="slider.min"
              [max]="sliderUpper(slider)"
              step="0.05"
              [value]="config()[slider.key]"
              (input)="onSliderChange(slider.key, $event)"
            />
            <b class="slider-val">{{ formatPct(config()[slider.key]) }}</b>
          </label>
        }
      </div>

      <div class="opts-row">
        <div class="opt-group">
          <span class="opt-lbl">{{ 'Ritmo' | translate }}</span>
          <div class="pill-group">
            @for (p of paceOptions; track p) {
              <button
                type="button"
                class="pill"
                [class.active]="currentPace() === p"
                [attr.aria-pressed]="currentPace() === p"
                [attr.data-pace]="p"
                (click)="setPace(p)"
              >
                ×{{ p }}
              </button>
            }
          </div>
        </div>

        <div class="opt-group">
          <span class="opt-lbl">{{ 'Tiempo para elegir carta' | translate }}</span>
          <div class="pill-group">
            @for (pk of pickOptions; track pk) {
              <button
                type="button"
                class="pill"
                [class.active]="currentPick() === pk"
                [attr.aria-pressed]="currentPick() === pk"
                [attr.data-pick]="pk"
                (click)="setPick(pk)"
              >
                {{ pk }}
              </button>
            }
          </div>
        </div>

        <label class="check-opt">
          <input
            data-flag="bank"
            type="checkbox"
            [checked]="config().bank === 1"
            (change)="toggleFlag('bank', $event)"
          />
          <span>{{ 'Subidas acumuladas' | translate }}</span>
        </label>

        <label class="check-opt">
          <input
            data-flag="easy"
            type="checkbox"
            [checked]="config().easy === 1"
            (change)="toggleEasy($event)"
          />
          <span>{{ 'Modo fácil' | translate }}</span>
        </label>
      </div>

      @if (stageTier() >= t3MinTier) {
        <div class="diff-t3">
          <div class="t3-head">
            <b>Tier 3</b>
            <span class="muted">+20% / mod</span>
          </div>
          <div class="t3-grid">
            @for (mod of t3Modifiers; track mod.key) {
              <label class="t3-item" [class.disabled]="config().easy === 1">
                <input
                  type="checkbox"
                  [disabled]="config().easy === 1"
                  [checked]="config()[mod.key] === 1"
                  (change)="toggleT3(mod.key, $event)"
                />
                <span class="t3-text">
                  <b>{{ t3NameKey(mod.key) | translate }}</b>
                  <small>{{ t3DescKey(mod.key) | translate }}</small>
                </span>
              </label>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .diff-panel {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .diff-summary {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      padding: 8px 10px;
      border-radius: 10px;
      background: #eef3ff;
      border: 1px solid #c5d4f5;
    }

    .mult-badge {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .mult-badge b {
      font-size: var(--fs-lg);
      font-weight: 900;
      color: var(--ro-blue-3);
    }

    .mult-sub {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: var(--fs-xs);
      color: var(--ro-muted);
      font-weight: 800;
    }

    .t3-chip {
      padding: 1px 7px;
      border-radius: 999px;
      background: #fff1dc;
      border: 1px solid #e7b86a;
      color: #8f4e00;
    }

    .quick-btns {
      margin-left: auto;
      display: flex;
      gap: 6px;
    }

    .sliders-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .slider-row {
      display: grid;
      grid-template-columns: 140px 1fr 56px;
      align-items: center;
      gap: 8px;
      font-size: var(--fs-xs);
    }

    .slider-name {
      font-weight: 800;
      color: var(--ro-text);
    }

    .slider-row input[type='range'] {
      width: 100%;
      accent-color: var(--ro-blue-2);
    }

    .slider-val {
      text-align: right;
      color: var(--ro-blue-3);
      font-weight: 900;
    }

    .opts-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      padding: 6px 8px;
      border-radius: 10px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
      font-size: var(--fs-xs);
    }

    .opt-group {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .opt-lbl {
      font-weight: 800;
      color: var(--ro-muted);
    }

    .pill-group {
      display: inline-flex;
      gap: 2px;
      padding: 2px;
      border-radius: 999px;
      background: var(--ro-panel-2);
    }

    .pill {
      border: 0;
      background: none;
      font: inherit;
      font-weight: 900;
      font-size: var(--fs-xs);
      color: var(--ro-muted);
      padding: 2px 8px;
      border-radius: 999px;
      cursor: pointer;
    }

    .pill.active {
      background: var(--ro-blue-2);
      color: #fff;
    }

    .check-opt {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-weight: 800;
      cursor: pointer;
    }

    .diff-t3 {
      padding: 8px 10px;
      border-radius: 10px;
      background: #fff9ef;
      border: 1px solid #ead1a3;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .t3-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: var(--fs-xs);
      color: #8a4f00;
    }

    .t3-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }

    .t3-item {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      padding: 5px 7px;
      border-radius: 8px;
      background: #fff;
      border: 1px solid #ecd9b5;
      cursor: pointer;
      font-size: var(--fs-xs);
    }

    .t3-item.disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .t3-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .t3-text small {
      color: var(--ro-muted);
      font-size: 11px;
      line-height: 1.3;
    }

    @media (max-width: 600px) {
      .slider-row {
        grid-template-columns: 110px 1fr 48px;
      }

      .t3-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class DifficultyPanelComponent {
  readonly config = model<DifficultyConfig>({ ...DEFAULT_DIFFICULTY, pace: 1, bank: 0, easy: 0 });
  readonly stageTier = input<number>(1);
  readonly solo = input<boolean>(true);

  readonly sliders = DIFFICULTY_SLIDERS;
  readonly t3Modifiers = TIER3_MODIFIERS;
  readonly t3MinTier = TIER3_MODIFIER_MIN_STAGE_TIER;
  readonly paceOptions = DIFFICULTY_PACE_OPTIONS;
  readonly pickOptions = [DIFFICULTY_PICK_RANGE.min, DIFFICULTY_PICK_RANGE.max] as const;

  readonly baseRewardMult = computed(() => calculateBaseRewardMult(this.config()));
  readonly finalDropMult = computed(() => calculateFinalDropMult(this.config()));
  readonly activeT3Count = computed(() =>
    this.stageTier() >= this.t3MinTier ? countTier3Modifiers(this.config()) : 0,
  );
  readonly currentPace = computed<DifficultyPace>(() => this.config().pace ?? 1);
  readonly currentPick = computed<number>(() => this.config().pick ?? DIFFICULTY_PICK_RANGE.min);

  sliderLabelKey(key: DifficultySliderKey): string {
    return SLIDER_LABELS_ES[key];
  }

  t3NameKey(key: Tier3ModifierKey): string {
    return T3_NAME_ES[key];
  }

  t3DescKey(key: Tier3ModifierKey): string {
    return T3_DESC_ES[key];
  }

  sliderUpper(slider: (typeof DIFFICULTY_SLIDERS)[number]): number {
    return getSliderMax(slider, this.solo());
  }

  formatPct(val: number): string {
    return `${Math.round(val * 100)}%`;
  }

  onSliderChange(key: DifficultySliderKey, event: Event): void {
    const num = Number((event.target as HTMLInputElement | null)?.value ?? 1);
    this.config.set(
      normalizeDifficulty({ ...this.config(), [key]: num } as unknown as Record<string, unknown>, this.solo()),
    );
  }

  setPace(pace: DifficultyPace): void {
    this.config.set(
      normalizeDifficulty({ ...this.config(), pace } as unknown as Record<string, unknown>, this.solo()),
    );
  }

  setPick(pick: number): void {
    this.config.set(
      normalizeDifficulty({ ...this.config(), pick } as unknown as Record<string, unknown>, this.solo()),
    );
  }

  toggleFlag(flag: 'bank', event: Event): void {
    const checked = (event.target as HTMLInputElement | null)?.checked ? 1 : 0;
    this.config.set(
      normalizeDifficulty({ ...this.config(), [flag]: checked } as unknown as Record<string, unknown>, this.solo()),
    );
  }

  toggleEasy(event: Event): void {
    const checked = (event.target as HTMLInputElement | null)?.checked ? 1 : 0;
    const base = { ...this.config(), easy: checked as 0 | 1 };
    const next = checked === 1 ? clearTier3Modifiers(applyEasyPreset(base)) : base;
    this.config.set(normalizeDifficulty(next as unknown as Record<string, unknown>, this.solo()));
  }

  toggleT3(key: Tier3ModifierKey, event: Event): void {
    const checked = (event.target as HTMLInputElement | null)?.checked ? 1 : 0;
    this.config.set(
      normalizeDifficulty({ ...this.config(), [key]: checked } as unknown as Record<string, unknown>, this.solo()),
    );
  }

  resetAll(): void {
    this.config.set(
      normalizeDifficulty(
        { ...DEFAULT_DIFFICULTY, pace: 1, pick: 1, bank: 0, easy: 0, bossUp: 0, revenge: 0, totem: 0, caster: 0 },
        this.solo(),
      ),
    );
  }

  setMaxSolo(): void {
    const solo = this.solo();
    const maxFields: Record<string, number> = {};
    for (const s of DIFFICULTY_SLIDERS) {
      maxFields[s.key] = getSliderMax(s, solo);
    }
    this.config.set(
      normalizeDifficulty({ ...this.config(), ...maxFields, easy: 0 } as unknown as Record<string, unknown>, solo),
    );
  }
}
