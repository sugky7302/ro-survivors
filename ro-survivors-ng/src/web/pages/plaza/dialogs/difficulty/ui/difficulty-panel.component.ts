/**
 * 關卡難度滑桿與詞條設定面板（可內嵌於關卡選擇視窗或置於獨立視窗中）。
 * 包含 5 項敵人強度滑桿（達 soloMax）、倍速 1x/2x/3x、選卡數 1..2、Bank／簡易模式、Tier 3 四項詞條與即時獎勵倍率。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  inject,
  model,
} from '@angular/core';
import {
  HUNT_LEVELS, fieldTable, HuntLevel, applyHuntLevel, huntLevel, huntRewards, allowsHuntModifier, TIER3_MODIFIER_STEP_BONUS,
  DEFAULT_DIFFICULTY, DIFFICULTY_PACE_OPTIONS, DIFFICULTY_PICK_RANGE, DIFFICULTY_SLIDERS, TIER3_MODIFIERS,
  TIER3_MODIFIER_MIN_STAGE_TIER, applyEasyPreset,
  clearTier3Modifiers, getSliderMax, normalizeDifficulty, type DifficultyConfig,
  type DifficultyPace, type DifficultySliderKey, type Tier3ModifierKey,
} from '@game/stages';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { HuntRewardsComponent } from './hunt-rewards.component';
import { RoButtonDirective } from '@web/ui/controls';

/** 顯示可調整的難度選項與對應的獎勵倍率。 */
@Component({
  selector: 'ro-difficulty-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, TranslatePipe, HuntRewardsComponent],
  template: `
    <div class="diff-panel">
      @if (solo()) {
        <div class="levels" role="group" [attr.aria-label]="'stage.difficulty.title' | translate">
          @for (level of levels; track level) {
            <button type="button" [attr.data-level]="level" [attr.aria-pressed]="selectedLevel() === level"
              (click)="selectLevel(level)">{{ ('stage.hunt.' + level) | translate }}</button>
          }
        </div>
      }
      <div class="diff-summary">
        <div class="mult-badge">
          <span>{{ (selectedLevel() === custom ? 'stage.hunt.custom' : 'stage.hunt.base') | translate }}</span>
          <b>×{{ rewards().base.toFixed(2) }}</b>
        </div>
        <div class="mult-sub">

          @if (rewards().bonus > 0) {
            <span class="t3-chip">+{{ formatPct(rewards().bonus) }}</span>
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

      <ro-hunt-rewards [entryId]="entryId()" [rewards]="rewards()" />
      @if (entryId() && canSalvage()) {
        <label>
          <input data-salvage type="checkbox" [checked]="config().autoSalvage === 1" (change)="toggleFlag('autoSalvage', $event)" />
          {{ 'stage.hunt.salvage' | translate }}
        </label>
      }
      <div class="sliders-list">
        @for (slider of sliders; track slider.key) {
          <label class="slider-row" [attr.data-slider]="slider.key">
            <span class="slider-name">{{ slider.name | translate }}</span>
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
          <span class="opt-lbl">{{ 'stage.difficulty.pace' | translate }}</span>
          <div class="seg-pills">
            @for (p of paceOptions; track p) {
              <button
                type="button"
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
          <span class="opt-lbl">{{ 'stage.difficulty.pickerTime' | translate }}</span>
          <div class="seg-pills">
            @for (pk of pickOptions; track pk) {
              <button
                type="button"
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
          <span>{{ 'stage.difficulty.bankedLevels' | translate }}</span>
        </label>

        <label class="check-opt" [title]="'stage.difficulty.easyBalance' | translate">
          <input
            data-flag="easy"
            type="checkbox"
            [attr.aria-description]="'stage.difficulty.easyBalance' | translate"
            [checked]="config().easy === 1"
            (change)="toggleEasy($event)"
          />
          <span>{{ 'stage.difficulty.easy' | translate }}</span>
        </label>
      </div>

      @if (stageTier() >= t3MinTier) {
        <div class="diff-t3">
          <div class="t3-head">
            <b>{{ 'stage.hunt.rules' | translate }}</b>
            <span class="muted">{{ 'stage.hunt.perRule' | translate: { n: formatPct(stepBonus) } }}</span>
          </div>
          @if (config().easy) { <small>{{ 'stage.hunt.incompatible' | translate }}</small> }
          <div class="t3-grid">
            @for (mod of t3Modifiers; track mod.key) {
              <label class="t3-item" [class.disabled]="!allowed(mod.key)">
                <input
                  type="checkbox"
                  [attr.data-rule]="mod.key" [disabled]="!allowed(mod.key)"
                  [checked]="config()[mod.key] === 1"
                  (change)="toggleT3(mod.key, $event)"
                />
                <span class="t3-text">
                  <b>{{ mod.name | translate }}</b>
                  <small>{{ mod.desc | translate }}</small>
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

    .levels { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; }
    .levels button { border: 1px solid var(--ro-line); border-radius: 6px; padding: 6px 2px;
      background: var(--ro-surface); color: inherit; font: inherit; font-size: var(--fs-xs); cursor: pointer; }
    .levels button:nth-child(-n + 3) { grid-column: span 2; }
    .levels button[aria-pressed=true] { background: #284f97; border-color: #183775; color: white; font-weight: 800; }
    @media (max-width: 490px) {
      .levels { grid-template-columns: repeat(3, 1fr); }
      .levels button:nth-child(-n + 3) { grid-column: span 1; }
    }

    .diff-summary {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      padding: 8px 10px;
      border-radius: 10px;
      background: light-dark(#eef3ff, var(--ro-surface));
      border: 1px solid light-dark(#c5d4f5, var(--ro-border));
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
      background: light-dark(#fff1dc, var(--ro-warm-panel));
      border: 1px solid light-dark(#e7b86a, var(--ro-border));
      color: light-dark(#8f4e00, #f2cb8d);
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
      background: light-dark(#fff9ef, var(--ro-warm-panel));
      border: 1px solid light-dark(#ead1a3, var(--ro-border));
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .t3-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: var(--fs-xs);
      color: light-dark(#8a4f00, #f2cb8d);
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
      background: var(--ro-surface);
      border: 1px solid light-dark(#ecd9b5, var(--ro-line));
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
  /** 載入獨立顯示與選關內嵌模式共用的難度語系。 */
  constructor() {
    void inject(TranslateService).preloadDomains(['settings', 'stage']);
  }

  readonly config = model<DifficultyConfig>({ ...DEFAULT_DIFFICULTY, pace: 1, bank: 0, easy: 0 });
  readonly stageTier = input<number>(1);
  readonly solo = input<boolean>(true);

  readonly sliders = DIFFICULTY_SLIDERS;
  readonly t3Modifiers = TIER3_MODIFIERS;
  readonly t3MinTier = TIER3_MODIFIER_MIN_STAGE_TIER;
  readonly paceOptions = DIFFICULTY_PACE_OPTIONS;
  readonly pickOptions = [DIFFICULTY_PICK_RANGE.min, DIFFICULTY_PICK_RANGE.max] as const;

  readonly levels = HUNT_LEVELS;
  readonly entryId = input('');
  readonly hasBoss = input(true);
  readonly custom = HuntLevel.Custom;
  readonly stepBonus = TIER3_MODIFIER_STEP_BONUS;
  readonly selectedLevel = computed(() => huntLevel(this.config()));
  readonly canSalvage = computed(() => fieldTable(this.selectedLevel()) >= 2);
  readonly rewards = computed(() => huntRewards(this.config(), this.stageTier(), this.hasBoss()));

  /** 切換難度時保留節奏與有效的追加規則。 */
  selectLevel(level: (typeof HUNT_LEVELS)[number]): void {
    this.config.set(applyHuntLevel(this.config(), level));
  }

  /** 依當前入口與簡易模式顯示可用選項。 */
  allowed(key: Tier3ModifierKey): boolean {
    return allowsHuntModifier(key, this.stageTier(), !!this.config().easy, this.hasBoss());
  }

  readonly currentPace = computed<DifficultyPace>(() => this.config().pace ?? 1);
  readonly currentPick = computed<number>(() => this.config().pick ?? DIFFICULTY_PICK_RANGE.min);

  /** 依單機模式決定可調的最高倍率。 */
  sliderUpper(slider: (typeof DIFFICULTY_SLIDERS)[number]): number {
    return getSliderMax(slider, this.solo());
  }

  /** 以普通難度為百分比基準。 */
  formatPct(val: number): string {
    return `${Math.round(val * 100)}%`;
  }

  /** 使用滑桿時保留介於預設級別之間的自訂值。 */
  onSliderChange(key: DifficultySliderKey, event: Event): void {
    const num = Number((event.target as HTMLInputElement | null)?.value ?? 1);
    this.config.set(
      normalizeDifficulty({ ...this.config(), [key]: num } as unknown as Record<string, unknown>, this.solo()),
    );
  }

  /** 只調整模擬時間推進速度。 */
  setPace(pace: DifficultyPace): void {
    this.config.set(
      normalizeDifficulty({ ...this.config(), pace } as unknown as Record<string, unknown>, this.solo()),
    );
  }

  /** 調整選卡時間，不變更敵人強度。 */
  setPick(pick: number): void {
    this.config.set(
      normalizeDifficulty({ ...this.config(), pick } as unknown as Record<string, unknown>, this.solo()),
    );
  }

  /** 更新累積升級與結算分解偏好。 */
  toggleFlag(flag: 'bank' | 'autoSalvage', event: Event): void {
    const checked = (event.target as HTMLInputElement | null)?.checked ? 1 : 0;
    this.config.set(
      normalizeDifficulty({ ...this.config(), [flag]: checked } as unknown as Record<string, unknown>, this.solo()),
    );
  }

  /** 切換簡易模式時清除互斥的追加規則。 */
  toggleEasy(event: Event): void {
    const checked = (event.target as HTMLInputElement | null)?.checked ? 1 : 0;
    const base = { ...this.config(), easy: checked as 0 | 1 };
    const next = checked === 1 ? clearTier3Modifiers(applyEasyPreset(base)) : base;
    this.config.set(normalizeDifficulty(next as unknown as Record<string, unknown>, this.solo()));
  }

  /** 僅變更當前入口可選的規則。 */
  toggleT3(key: Tier3ModifierKey, event: Event): void {
    if (!this.allowed(key)) return;
    const checked = (event.target as HTMLInputElement | null)?.checked ? 1 : 0;
    this.config.set(
      normalizeDifficulty({ ...this.config(), [key]: checked } as unknown as Record<string, unknown>, this.solo()),
    );
  }

  /** 恢復普通強度並清除所有偏好。 */
  resetAll(): void {
    this.config.set(
      normalizeDifficulty(
        { ...DEFAULT_DIFFICULTY, pace: 1, pick: 1, bank: 0, easy: 0, bossUp: 0, revenge: 0, totem: 0, caster: 0 },
        this.solo(),
      ),
    );
  }

  /** 套用當前模式上限並關閉簡易模式。 */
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
