import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import {
  HUNT_LEVELS, HUNT_CAPS, TIER3_MODIFIERS, TIER3_MODIFIER_STEP_BONUS, allowsHuntModifier,
  applyHuntLevel, clearTier3Modifiers, fieldTable, huntLevel, huntRewards, normalizeDifficulty,
  DEFAULT_DIFFICULTY, type DifficultyConfig, type Tier3ModifierKey,
} from '@game/stages';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';

/** 可供玩家點選的固定難度，不包含自訂設定。 */
type CardLevel = (typeof HUNT_LEVELS)[number];

/** 只有地獄 6 提供誓約。 */
const OATH_LEVEL: CardLevel = 'hell6';

/** 顯示九級難度與誓約預覽，僅允許在地獄 6 變更相容的誓約。 */
@Component({
  selector: 'ro-difficulty-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  templateUrl: './difficulty-cards.component.html',
  styleUrl: './difficulty-cards.component.css',
})
export class DifficultyCardsComponent {
  /** 預載難度名稱與誓約說明使用的語系。 */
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
  protected readonly selectedLevel = computed(() => huntLevel(this.config()));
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
      return { level, selected: isSelected, ...rewards, capped };
    });
  });

  /** 摘要與卡片共用同一份獎勵結果，避免誓約加成或封頂值不同步。 */
  protected readonly oathSummary = computed(() => this.cards().find(card => card.selected && card.level === OATH_LEVEL));

  /** 選擇難度時保留節奏等設定，換到非地獄 6 就清掉誓約。 */
  protected select(level: CardLevel): void {
    const next = applyHuntLevel(this.config(), level);
    this.config.set(level === OATH_LEVEL ? next : clearTier3Modifiers(next));
  }

  /** 依當前入口與簡單模式決定誓約是否可選。 */
  protected allowed(key: Tier3ModifierKey): boolean {
    return this.selectedLevel() === OATH_LEVEL && allowsHuntModifier(key, this.stageTier(), !!this.config().easy, this.hasBoss());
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
