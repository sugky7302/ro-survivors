/**
 * 遠征畫面右側的難度卡片：九個難度垂直排列，每張列出角色經驗、裝備掉落率與金幣掉落率。
 * 選到地獄 6 時，卡片最下方展開誓約（追加規則）。獎勵倍率達到上限時顯示「已達上限」。
 */
import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import {
  HUNT_LEVELS, HUNT_CAPS, HuntLevel, TIER3_MODIFIERS, TIER3_MODIFIER_STEP_BONUS, allowsHuntModifier,
  applyHuntLevel, clearTier3Modifiers, fieldTable, huntLevel, huntRewards, normalizeDifficulty,
  DEFAULT_DIFFICULTY, type DifficultyConfig, type Tier3ModifierKey,
} from '@game/stages';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';

type CardLevel = (typeof HUNT_LEVELS)[number];

/** 只有地獄 6 提供誓約。 */
const OATH_LEVEL: CardLevel = 'hell6';

/** 垂直排列的難度卡片，選擇結果直接寫回難度設定。 */
@Component({
  selector: 'ro-difficulty-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <h3 class="dc-title">{{ 'stage.difficulty.choose' | translate }}</h3>
    <div class="dc-list" role="radiogroup" [attr.aria-label]="'stage.difficulty.title' | translate">
      @for (card of cards(); track card.level) {
        <div class="dc-card" [class.on]="card.selected" [attr.data-card]="card.level">
          <button type="button" class="dc-pick" role="radio" [attr.aria-checked]="card.selected"
            [attr.data-level]="card.level" (click)="select(card.level)">
            <span class="dc-name">{{ ('stage.hunt.' + card.level) | translate }}</span>
            @if (card.selected) { <span class="dc-chosen">✔ {{ 'stage.difficulty.chosen' | translate }}</span> }
            @if (card.capped) { <span class="dc-capped" data-capped>{{ 'stage.hunt.capped' | translate }}</span> }
          </button>
          <div class="dc-stats">
            <span>{{ 'stage.hunt.exp' | translate }}<b data-stat="exp">×{{ card.exp.toFixed(2) }}</b></span>
            <span>{{ 'stage.hunt.treasure' | translate }}<b data-stat="gear">×{{ card.gear.toFixed(2) }}</b></span>
            <span>{{ 'stage.hunt.gold' | translate }}<b data-stat="gold">×{{ card.gold.toFixed(2) }}</b></span>
          </div>
          @if (card.selected && card.level === oathLevel) {
            <div class="dc-oath">
              <b>{{ 'stage.hunt.oath' | translate }}</b>
              <small>{{ 'stage.hunt.perRule' | translate: { n: stepText } }}</small>
              @for (mod of modifiers; track mod.key) {
                <label class="dc-oath-item" [class.disabled]="!allowed(mod.key)">
                  <input type="checkbox" [attr.data-rule]="mod.key" [disabled]="!allowed(mod.key)"
                    [checked]="config()[mod.key] === 1" (change)="toggleOath(mod.key, $event)" />
                  <span><b>{{ mod.name | translate }}</b><small>{{ mod.desc | translate }}</small></span>
                </label>
              }
            </div>
          }
        </div>
      }
      @if (entryId() && canSalvage()) {
        <label class="dc-salvage">
          <input data-salvage type="checkbox" [checked]="config().autoSalvage === 1" (change)="toggleSalvage($event)" />
          {{ 'stage.hunt.salvage' | translate }}
        </label>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .dc-title { margin: 0 0 8px; font-size: var(--fs-md); color: var(--ro-blue-2); }
    .dc-list { display: flex; flex-direction: column; gap: 7px; }
    .dc-card {
      width: 100%; box-sizing: border-box; padding: 8px 12px; border-radius: 10px;
      background: var(--ro-surface); border: 1px solid var(--ro-line);
    }
    .dc-card.on { border-color: #24488c; background: light-dark(#eef3ff, var(--ro-panel)); box-shadow: 0 0 0 2px #24488c55; }
    .dc-pick {
      display: flex; align-items: center; gap: 8px; width: 100%; padding: 0 0 4px; border: 0; background: none;
      color: inherit; font: inherit; font-weight: 800; text-align: start; cursor: pointer;
    }
    .dc-name { flex: 1; }
    .dc-chosen { color: #24488c; font-size: var(--fs-xs); }
    .dc-capped {
      padding: 1px 7px; border-radius: 999px; font-size: var(--fs-xs);
      background: light-dark(#fff1dc, var(--ro-warm-panel)); border: 1px solid light-dark(#e7b86a, var(--ro-border));
      color: light-dark(#8f4e00, #f2cb8d);
    }
    .dc-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .dc-stats span { padding: 3px 8px; border-radius: 7px; background: var(--ro-panel); color: var(--ro-muted); font-size: var(--fs-xs); }
    .dc-stats b { display: block; font-size: var(--fs-md); color: var(--ro-blue-3); }
    .dc-oath { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; padding-top: 6px; border-top: 1px dashed var(--ro-line); }
    .dc-oath > small { color: var(--ro-muted); }
    .dc-oath-item { display: flex; align-items: flex-start; gap: 6px; font-size: var(--fs-xs); cursor: pointer; }
    .dc-oath-item.disabled { opacity: 0.5; cursor: not-allowed; }
    .dc-oath-item small { display: block; color: var(--ro-muted); }
    .dc-salvage { display: flex; align-items: center; gap: 6px; padding: 4px 2px; font-weight: 800; font-size: var(--fs-xs); }
  `,
})
export class DifficultyCardsComponent {
  constructor() {
    void inject(TranslateService).preloadDomains(['settings', 'stage']);
  }

  readonly config = model<DifficultyConfig>({ ...DEFAULT_DIFFICULTY, pace: 1, bank: 0, easy: 0 });
  readonly stageTier = input<number>(3);
  readonly entryId = input('');
  readonly hasBoss = input(true);

  protected readonly oathLevel = OATH_LEVEL;
  protected readonly modifiers = TIER3_MODIFIERS;
  protected readonly stepText = `${Math.round(TIER3_MODIFIER_STEP_BONUS * 100)}%`;
  private readonly selectedLevel = computed(() => huntLevel(this.config()));
  protected readonly canSalvage = computed(() => fieldTable(this.selectedLevel()) >= 2);

  /** 每張卡的獎勵。選定的卡含誓約加成，其餘以無誓約的基礎值顯示。 */
  protected readonly cards = computed(() => {
    const selected = this.selectedLevel();
    const config = this.config();
    return HUNT_LEVELS.map((level) => {
      const isSelected = level === selected;
      const source = isSelected ? config : applyHuntLevel(clearTier3Modifiers(config), level);
      const rewards = huntRewards(source, this.stageTier(), this.hasBoss());
      const capped = rewards.raw > HUNT_CAPS.exp || rewards.raw > HUNT_CAPS.gear;
      return { level, selected: isSelected, exp: rewards.exp, gear: rewards.gear, gold: rewards.gold, capped };
    });
  });

  /** 選擇難度時保留節奏等設定，換到非地獄 6 就清掉誓約。 */
  protected select(level: CardLevel): void {
    const next = applyHuntLevel(this.config(), level);
    this.config.set(level === OATH_LEVEL ? next : clearTier3Modifiers(next));
  }

  /** 依當前入口與簡單模式決定誓約是否可選。 */
  protected allowed(key: Tier3ModifierKey): boolean {
    return allowsHuntModifier(key, this.stageTier(), !!this.config().easy, this.hasBoss());
  }

  /** 勾選或取消一項誓約。 */
  protected toggleOath(key: Tier3ModifierKey, event: Event): void {
    if (!this.allowed(key)) return;
    const checked = (event.target as HTMLInputElement | null)?.checked ? 1 : 0;
    this.config.set(normalizeDifficulty({ ...this.config(), [key]: checked } as unknown as Record<string, unknown>, true));
  }

  /** 更新結算時的自動分解偏好。 */
  protected toggleSalvage(event: Event): void {
    const checked = (event.target as HTMLInputElement | null)?.checked ? 1 : 0;
    this.config.set(normalizeDifficulty({ ...this.config(), autoSalvage: checked } as unknown as Record<string, unknown>, true));
  }
}
