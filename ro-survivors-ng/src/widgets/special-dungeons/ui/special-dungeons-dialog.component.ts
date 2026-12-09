import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { getCardArtworkId } from '@entities/card';
import { getMonster } from '@entities/monster';
import { DifficultyRepository } from '@features/difficulty';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective, RoExpeditionWindowComponent, RoSpritePreviewComponent } from '@shared/ui';

import {
  SPECIAL_DUNGEON_CHEST_COST,
  SPECIAL_DUNGEONS,
  listSpecialDungeonBosses,
  specialDungeonState,
  type SpecialDungeonEntry,
} from '../model/special-dungeons.rules';

/** 進入特殊副本時帶出的升級累積選擇。 */
export interface SpecialDungeonLaunch {
  readonly stageId: string;
  readonly bank: 0 | 1;
}

/**
 * 特殊副本（原 Ms008 NPC）選單。
 * 沿用遠征隊長的雙欄版面：左側副本清單、右側橫幅與規則／獎品／頭目／升級累積。
 * 只在單機廣場使用；組隊版本不移植。
 */
@Component({
  selector: 'ro-special-dungeons-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoExpeditionWindowComponent, RoSpritePreviewComponent, RoButtonDirective, TranslatePipe],
  templateUrl: './special-dungeons-dialog.component.html',
  styleUrl: './special-dungeons-dialog.component.css',
})
export class SpecialDungeonsDialogComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly diffRepo = inject(DifficultyRepository);

  /** 此存檔是否已領取特殊副本獎品；已領取時清單卡片顯示為已通關。 */
  readonly claimed = input<boolean>(false);

  readonly entered = output<SpecialDungeonLaunch>();
  readonly closed = output<void>();

  protected readonly dungeons = SPECIAL_DUNGEONS;
  /** 規則文字帶入的寶箱價格。 */
  protected readonly chestCost = SPECIAL_DUNGEON_CHEST_COST;
  protected readonly selectedId = signal(SPECIAL_DUNGEONS[0]?.id ?? 'ms008');
  /** 升級累積選項，取自本機難度設定的 `bank`。 */
  protected readonly bank = signal<0 | 1>(0);

  protected readonly selected = computed<SpecialDungeonEntry>(
    () => this.dungeons.find((entry) => entry.id === this.selectedId()) ?? this.dungeons[0]!,
  );

  protected readonly bosses = computed(() => listSpecialDungeonBosses(this.selected()));
  protected readonly state = computed(() => specialDungeonState(this.claimed()));

  /** 清單與橫幅顯示的頭目圖：優先用 MVP，其次最後一位頭目（對齊原作 `face`）。 */
  protected readonly topBossId = computed(() => {
    const list = this.bosses();
    return list.find((boss) => boss.mvp)?.id ?? list[list.length - 1]?.id ?? 'baphomet';
  });

  constructor() {
    this.bank.set(this.diffRepo.load(true).bank === 1 ? 1 : 0);
  }

  /** 切換清單選取的副本。 */
  protected select(id: string): void {
    this.selectedId.set(id);
  }

  /** 設定升級累積（0 即時、1 累積），並寫回本機難度設定。 */
  protected setBank(value: 0 | 1): void {
    this.bank.set(value);
    this.diffRepo.save({ ...this.diffRepo.load(true), bank: value }, true);
  }

  /** 進入選取的副本；升級累積已寫入難度設定。 */
  protected enter(): void {
    const entry = this.selected();
    this.diffRepo.save({ ...this.diffRepo.load(true), bank: this.bank() }, true);
    this.entered.emit({ stageId: entry.stageId, bank: this.bank() });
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
  protected stateKey(): string {
    return this.claimed() ? 'stage.special.cleared' : 'stage.special.available';
  }

  /** 頭目登場時間以 m:ss 顯示。 */
  protected spawnTime(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
}
