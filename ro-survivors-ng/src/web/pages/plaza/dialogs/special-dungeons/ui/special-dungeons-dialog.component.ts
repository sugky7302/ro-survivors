import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { getCardArtworkId } from '@game/items';
import { getMonster } from '@game/monsters';
import { DifficultyRepository } from '@web/adapters/difficulty';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@web/adapters/assets';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoSpritePreviewComponent } from '@web/ui/controls';

import {
  SPECIAL_DUNGEON_CHEST_COST, listSpecialDungeonBosses,
  type SpecialDungeonEntry,
} from '@game/stages';

/** 遠征右欄顯示地圖目前選中的副本，升級方式沿用難度設定。 */
@Component({
  selector: 'ro-special-region',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoSpritePreviewComponent, TranslatePipe],
  templateUrl: './special-dungeons-dialog.component.html',
  styleUrl: './special-dungeons-dialog.component.css',
})
export class SpecialRegionComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly diffRepo = inject(DifficultyRepository);

  /** 此存檔是否已領取特殊副本獎品；已領取時清單卡片顯示為已通關。 */
  readonly claimed = input<boolean>(false);

  readonly selected = input.required<SpecialDungeonEntry>();
  /** 規則文字帶入的寶箱價格。 */
  protected readonly chestCost = SPECIAL_DUNGEON_CHEST_COST;
  /** 升級累積選項，取自本機難度設定的 `bank`。 */
  protected readonly bank = signal<0 | 1>(0);

  protected readonly bosses = computed(() => listSpecialDungeonBosses(this.selected()));

  /** 開啟選單時沿用上次選擇的升級方式。 */
  constructor() {
    this.bank.set(this.diffRepo.load(true).bank === 1 ? 1 : 0);
  }

  /** 設定升級累積（0 即時、1 累積），並寫回本機難度設定。 */
  protected setBank(value: 0 | 1): void {
    this.bank.set(value);
    this.diffRepo.save({ ...this.diffRepo.load(true), bank: value }, true);
  }

  /** 橫幅圖依副本設定的關卡圖顯示。 */
  protected bannerUrl(entry: SpecialDungeonEntry): string {
    return resolveStageBannerUrl(entry.bannerStageId, this.assets.base());
  }

  /** 橫幅圖載入失敗時隱藏，避免破圖。 */
  protected onBannerError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img) img.style.display = 'none';
  }

  /** 獎品卡立繪，使用卡片圖集。 */
  protected prizeArt(entry: SpecialDungeonEntry): string {
    if (!entry.prizeCardId) return '';
    return resolveAssetUrl(`cards/${getCardArtworkId(entry.prizeCardId)}.png`, this.assets.base());
  }

  /** 頭目的顯示精靈；缺少定義時沿用怪物 ID。 */
  protected bossSprite(id: string): string {
    return getMonster(id)?.sprite ?? id;
  }

  /** 頭目的顯示譯名。 */
  protected bossName(id: string): string {
    return this.i18n.translate(getMonster(id)?.name ?? id);
  }

  /** 頭目分類文字（MVP／Mini）。 */
  protected bossType(mvp: boolean): string {
    return this.i18n.translate(mvp ? 'stage.selector.mvp' : 'stage.selector.mini');
  }

  /** 副本狀態文字（可挑戰／已通關）。 */
  protected stateKey(entry: SpecialDungeonEntry): string {
    return entry.prizeCardId && this.claimed() ? 'stage.special.cleared' : 'stage.special.available';
  }

  /** 頭目登場時間以 m:ss 顯示。 */
  protected spawnTime(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
}
