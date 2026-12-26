import { RoItemIconDirective } from '@web/ui/controls';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  ACHIEVEMENT_CATALOG, ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_PERKS, ACHIEVEMENT_STORAGE_KEY,
  cosmeticDefinition, achievementPoints, expeditionBanishAccess, buyAchievementPerk, completedAchievements, markAchievementsSeen, measureAchievement,
  normalizeAchievements, petAchievementInputs, unseenAchievements, type AchievementDefinition,
  type AchievementProgress, type PerkId, parsePetCollection, PET_STORAGE_KEY,
} from '@game/inventory';
import { CharacterRepository } from '@web/adapters/character';
import { normalizeCharacter } from '@game/characters';
import { equipmentNameKey } from '@web/ui/item';
import { getEquipmentById } from '@game/equipment';
import { getMonster } from '@game/monsters';
import { patchProgressValues, progressRevision, readProgressValue } from '@web/adapters/save-game';
import { AssetManifestService, resolveManifestItemIconUrl } from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoGearIconComponent, RoButtonDirective, RoTabsComponent, RoWindowComponent } from '@web/ui/controls';

/** 顯示帳號成就、目前進度及獎勵。獎勵圖示依物品種類呈現。 */
@Component({
  selector: 'ro-achievements',
  imports: [RoItemIconDirective, RoGearIconComponent, RoWindowComponent, RoTabsComponent, RoButtonDirective, TranslatePipe],
  providers: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './achievements.component.html',
  styleUrl: './achievements.component.css',
})
export class AchievementsComponent {
  readonly initialTab = input<'perks' | 'log'>();
  readonly closed = output<void>();
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly characters = inject(CharacterRepository);
  private readonly translate = inject(TranslatePipe);
  private readonly assets = inject(AssetManifestService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly tab = signal('perks');
  protected readonly incompleteOnly = signal(false);
  protected readonly newFirst = signal(true);
  protected readonly category = signal('all');
  protected readonly newIds = signal(new Set<string>());
  protected readonly message = signal('');
  protected readonly categories = [{ id: 'all', name: 'achievement.chronicle.all' }, ...ACHIEVEMENT_CATEGORIES];
  protected readonly perks = ACHIEVEMENT_PERKS;
  protected readonly banishAccess = computed(() => expeditionBanishAccess(this.current().progress));
  protected readonly confirmBanish = signal(false);
  protected readonly tabs = computed(() => [
    {
      id: 'log',
      label: this.translate.transform('achievement.chronicle.achievements') +
        (this.newIds().size ? ' · ' + this.translate.transform('achievement.chronicle.new') : ''),
      hasNew: this.newIds().size > 0,
    },
    { id: 'perks', label: this.translate.transform('achievement.chronicle.upgrades') },
  ]);
  protected readonly current = computed(() => {
    progressRevision();
    try {
      return this.load();
    } catch {
      return { progress: normalizeAchievements(), inputs: { pets: [], loyalPets: [] } };
    }
  });
  protected readonly points = computed(() => {
    const { progress, inputs } = this.current();
    return achievementPoints(progress, inputs);
  });
  protected readonly completed = computed(() => {
    const { progress, inputs } = this.current();
    return completedAchievements(progress, inputs).length;
  });
  protected readonly total = ACHIEVEMENT_CATALOG.length;
  protected readonly rows = computed(() => {
    const { progress, inputs } = this.current();
    const category = this.category();
    const rows = ACHIEVEMENT_CATALOG.filter((row) => category === 'all' || row.category === category).map(
      (definition) => ({
        definition,
        value: measureAchievement(definition, progress, inputs),
      }),
    );
    const visible = this.incompleteOnly() ? rows.filter((row) => row.value < row.definition.goal) : rows;
    if (this.newFirst()) {
      const ids = this.newIds();
      // 穩定排序保留同組內的目錄順序，不修改共用目錄。
      visible.sort((a, b) => Number(ids.has(b.definition.id)) - Number(ids.has(a.definition.id)));
    }
    return visible;
  });

  /** 首次繪製後同步存檔並開啟對話框。圖示載入失敗時仍可查閱成就。 */
  constructor() {
    const detector = inject(ChangeDetectorRef);
    afterNextRender(() => {
      this.initialize();
      // 先套用初始化選中的分頁，讓鍵盤焦點與可見內容一致。
      detector.detectChanges();
      const dialog = this.dialog().nativeElement;
      dialog.showModal?.();
      dialog.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    });
    void this.assets.load().catch(() => undefined);
  }

  /** 將存檔中的強化階級限制在可顯示的範圍內。 */
  protected rank(id: PerkId): number {
    const rank = this.current().progress.perks[id] ?? 0;
    const maximum = ACHIEVEMENT_PERKS.find((perk) => perk.id === id)?.cost.length ?? 0;
    return Number.isSafeInteger(rank) ? Math.min(maximum, Math.max(0, rank)) : 0;
  }

  /** 依目前語系展開成就條件中的怪物名稱與數值。 */
  protected localize(key: string, definition: AchievementDefinition): string {
    const args: Record<string, string | number> = {};
    for (const [name, value] of Object.entries(definition.vars)) {
      if (value === undefined) continue;
      if (typeof value === 'string') args[name] = this.translate.transform(value);
      else if (typeof value === 'number') args[name] = value;
      else if ('monsterId' in value) args[name] = this.monsterName(value.monsterId);
      else args[name] = value.monsterIds.map((id) => this.monsterName(id)).join(', ');
    }
    return this.translate.transform(key, args);
  }

  /** 解析非裝備獎勵的圖示。 */
  protected rewardIcon(id: number): string {
    const manifest = this.assets.manifest();
    return (
      (manifest && resolveManifestItemIconUrl(manifest, id, this.assets.base())) ??
      this.assets.resolveUrl(`items/${id}.png`)
    );
  }
  protected readonly equipmentReward = getEquipmentById;

  /** 取得成就獎勵的替代文字。 */
  protected rewardName(id: number): string {
    return cosmeticDefinition(id)?.nameKey ?? (getEquipmentById(id) ? equipmentNameKey(id) : String(id));
  }

  /** 首次解鎖僅在確認後扣點。重新讀取帳號，避免舊確認按鈕重複購買。 */
  protected unlockBanish(): void {
    if (!this.confirmBanish()) return;
    this.confirmBanish.set(false);
    this.buy('banish', 0);
  }

  /** 購買一級強化並儲存成就進度。畫面階級與最新存檔不同時取消交易。 */
  protected buy(id: PerkId, expectedRank: number): void {
    try {
      const { progress, inputs } = this.load();
      if ((progress.perks[id] ?? 0) !== expectedRank) return;
      const updated = buyAchievementPerk(progress, id, inputs);
      if (updated === progress) return;
      patchProgressValues(this.storage, new Map([[ACHIEVEMENT_STORAGE_KEY, updated]]));
      const perk = ACHIEVEMENT_PERKS.find((entry) => entry.id === id);
      if (perk) {
        const nextRank = updated.perks[id] ?? 0;
        this.message.set(
          this.translate.transform('achievement.chronicle.nameUpgradedYouNowHaveRMax', {
            name: this.translate.transform(perk.name),
            r: nextRank,
            max: perk.cost.length,
          }),
        );
      } else {
        this.message.set(this.translate.transform('achievement.chronicle.bought'));
      }
    } catch {
      this.message.set(this.translate.transform('achievement.chronicle.couldnTSaveTheChanges'));
    }
  }

  /** 關閉事蹟記錄者時一併取消尚未確認的解鎖。 */
  protected close(event?: Event): void {
    this.confirmBanish.set(false);
    event?.preventDefault();
    this.dialog().nativeElement.close();
    this.closed.emit();
  }

  /** 保留本次開窗的新標記。明確指定的分頁優先於點數與新成就判斷。 */
  private initialize(): void {
    try {
      const { progress, inputs } = this.load();
      const unseen = unseenAchievements(progress, inputs);
      this.newIds.set(new Set(unseen.map(({ id }) => id)));
      const available = achievementPoints(progress, inputs).available;
      this.tab.set(this.initialTab() ?? (unseen.length || !available ? 'log' : 'perks'));
      const updated = markAchievementsSeen(progress, inputs);
      if (updated !== progress)
        patchProgressValues(this.storage, new Map([[ACHIEVEMENT_STORAGE_KEY, updated]]));
    } catch {
      this.message.set(this.translate.transform('achievement.chronicle.couldnTSaveTheChanges'));
    }
  }

  /** 將成就的怪物 ID 轉成目前語系的名稱。 */
  private monsterName(id: string): string {
    return this.translate.transform(getMonster(id)?.name ?? id);
  }

  /** 讀取同一次面板更新所需的角色、成就與寵物紀錄。儲存錯誤交由呼叫端處理。 */
  private load() {
    const characters = this.characters.read().map(normalizeCharacter);
    const stored = readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as
      Partial<AchievementProgress> | undefined;
    const pets = parsePetCollection(readProgressValue(this.storage, PET_STORAGE_KEY));
    const inputs = petAchievementInputs(pets);
    return { progress: normalizeAchievements(stored, characters), inputs };
  }
}
