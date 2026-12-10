import {
  afterNextRender,
  ChangeDetectionStrategy,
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
  ACCOUNT_STASH_STORAGE_KEY,
  INVENTORY_CATEGORIES,
  normalizeAccountStash,
  readAccountStash,
} from '@entities/account-stash';
import { getCardById } from '@entities/card';
import { isJobId, JobId } from '@entities/job';
import { buildGearTooltip } from '@features/inspect-gear';
import { CharacterRepository } from '@entities/character';
import type { CharacterV1 } from '@entities/character';
import {
  computeItemSellPrice,
  getEquipmentById,
  getRefineOrePrice,
  RARITIES,
} from '@entities/item';
import { patchProgressValues, progressRevision } from '@entities/save-game';
import {
  SHOP_ORES,
  buyShopOre,
  isSellableCard,
  isSellableGear,
  quoteSale,
  sellSelection,
  shopCardPrice,
} from '@features/npc-shop';
import type { SaleQuote, ShopOreId } from '@features/npc-shop';
import {
  AssetManifestService,
  resolveManifestIconUrl,
  resolveManifestItemIconUrl,
} from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { RoGearIconComponent, RoQualityTooltipDirective, RoButtonDirective, RoTabsComponent, RoWindowComponent } from '@shared/ui';

/** 販售面板共用背包分類，並加入卡片分類。 */
const categories = [
  ...INVENTORY_CATEGORIES.filter(({ id }) => id !== 'mats'),
  { id: 'cards', slots: [] },
] as const;
/** 讀取販售資料失敗的翻譯 key。 */
const loadError = 'global.saveLoadFailed';
/** 保存交易失敗的翻譯 key。 */
const saveError = 'global.saveChangesFailed';

/** 呈現倉庫販售清單與素材購買。交易以確認當下的庫存重新驗證。 */
@Component({
  selector: 'ro-npc-shop',
  imports: [RoGearIconComponent, RoQualityTooltipDirective, RoWindowComponent, RoButtonDirective, RoTabsComponent, TranslatePipe],
  providers: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './npc-shop.component.html',
  styleUrl: './npc-shop.component.css',
})
export class NpcShopComponent {
  readonly characterId = input<string | null>(null);
  readonly initialTab = input<'sell' | 'buy'>('sell');
  readonly closed = output<void>();
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly characters = inject(CharacterRepository);
  private readonly i18n = inject(TranslateService);
  private readonly translate = inject(TranslatePipe);
  private readonly assets = inject(AssetManifestService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly tab = signal('sell');
  protected readonly selectedCategory = signal('all');
  protected readonly selectedTiers = signal(new Set<number>());
  protected readonly selectedGear = signal(new Set<string>());
  protected readonly selectedCards = signal(new Map<number, number>());
  protected readonly confirmation = signal<SaleQuote | null>(null);
  protected readonly message = signal('');
  protected readonly categories = categories;
  protected readonly ores = SHOP_ORES;
  protected readonly quantities = [1, 10] as const;

  protected readonly hasUnaffordableOre = computed(() =>
    this.ores.some((ore) => this.quantities.some((quantity) =>
      this.current().stash.kafra < this.orePrice(ore.id) * quantity)),
  );
  protected readonly qualities = RARITIES;
  protected readonly tabs = computed(() => [
    { id: 'sell', label: this.translate.transform('npc.shop.sell') },
    { id: 'buy', label: this.translate.transform('npc.trade.buy') },
  ]);

  protected readonly current = computed(() => {
    progressRevision();
    try {
      return { ...this.load(), error: '' };
    } catch {
      return {
        stash: normalizeAccountStash(),
        roster: [],
        job: JobId.Swordsman,
        wearerByUid: new Map<string, string>(),
        id: this.characterId() ?? '',
        error: loadError,
      };
    }
  });
  private readonly ownedGear = computed(() => {
    const { stash, roster, wearerByUid, id, job } = this.current();
    return stash.inventory.flatMap((gear) => {
      const item = getEquipmentById(gear.itemId);
      if (!item || (gear.owner && gear.owner !== id)) return [];
      const wearer = wearerByUid.get(gear.uid);
      return [
        {
          gear,
          item,
          quality: gear.quality ?? 0,
          tier: gear.tier ?? 1,
          wornBy: wearer,
          safe: Boolean(gear.safe),
          blocked: !isSellableGear(gear, id, roster),
          tooltip: buildGearTooltip(gear, job, this.assets.manifest(),
            (key, args) => this.i18n.t(key, args), this.i18n.locale()),
        },
      ];
    });
  });
  private readonly availableCards = computed(() =>
    Object.entries(this.current().stash.cards).flatMap(([key, count]) => {
      const id = Number(key);
      if (count <= 0 || !isSellableCard(id)) return [];
      return [
        { id, count, tier: getCardById(id)?.tier ?? 1, name: getCardById(id)?.name ?? String(id) },
      ];
    }),
  );
  protected readonly categoryChips = computed(() => {
    const gear = this.ownedGear();
    const tierMatchedCards = this.availableCards().filter(({ tier }) => this.tierMatches(tier));
    return categories.map((cat) => {
      const slots: readonly string[] | null = cat.slots;
      const count =
        cat.id === 'cards'
          ? tierMatchedCards.length
          : gear.filter(
              ({ item, tier }) =>
                (!slots || slots.includes(item.slot)) && this.tierMatches(tier),
            ).length + (cat.id === 'all' ? tierMatchedCards.length : 0);
      return { ...cat, key: `npc.shop.category.${cat.id}`, count };
    });
  });
  protected readonly tierChips = computed(() => {
    const cat = categories.find(({ id }) => id === this.selectedCategory());
    const slots: readonly string[] | null = cat?.slots ?? null;
    const counts = new Map<number, number>();
    if (this.selectedCategory() !== 'cards') {
      for (const row of this.ownedGear()) {
        if (!slots || slots.includes(row.item.slot)) {
          counts.set(row.tier, (counts.get(row.tier) ?? 0) + 1);
        }
      }
    }
    if (this.selectedCategory() === 'all' || this.selectedCategory() === 'cards') {
      for (const card of this.availableCards()) {
        counts.set(card.tier, (counts.get(card.tier) ?? 0) + 1);
      }
    }
    for (const selected of this.selectedTiers()) {
      if (!counts.has(selected)) counts.set(selected, 0);
    }
    return [...counts.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([tier, count]) => ({ tier, count }));
  });
  protected readonly visibleGear = computed(() => {
    if (this.selectedCategory() === 'cards') return [];
    const slots: readonly string[] | null =
      categories.find(({ id }) => id === this.selectedCategory())?.slots ?? null;
    return this.ownedGear().filter(
      ({ item, tier }) => (!slots || slots.includes(item.slot)) && this.tierMatches(tier),
    );
  });
  protected readonly visibleCards = computed(() =>
    ['all', 'cards'].includes(this.selectedCategory())
      ? this.availableCards().filter(({ tier }) => this.tierMatches(tier))
      : [],
  );
  protected readonly qualityChips = computed(() => {
    const picked = this.selectedGear();
    const sellable = this.visibleGear().filter((row) => !row.blocked);
    return RARITIES.map(({ index }) => {
      const matching = sellable.filter((row) => row.quality === index);
      const pickedCount = matching.filter((row) => picked.has(row.gear.uid)).length;
      return {
        index,
        key: `npc.inventory.quality.${index}`,
        count: matching.length,
        picked: pickedCount,
        allPicked: matching.length > 0 && pickedCount === matching.length,
      };
    });
  });
  protected readonly sellableVisibleCount = computed(
    () => this.visibleGear().filter((row) => !row.blocked).length,
  );
  protected readonly pickedVisibleCount = computed(() => {
    const picked = this.selectedGear();
    return this.visibleGear().filter((row) => !row.blocked && picked.has(row.gear.uid)).length;
  });
  protected readonly allVisiblePicked = computed(
    () => this.sellableVisibleCount() > 0 && this.pickedVisibleCount() === this.sellableVisibleCount(),
  );
  protected readonly quote = computed(() => {
    const { stash, roster, id } = this.current();
    return quoteSale(stash, id, roster, this.selection());
  });

  constructor() {
    afterNextRender(() => {
      this.tab.set(this.initialTab());
      this.dialog().nativeElement.showModal?.();
    });
    void this.assets.load().catch(() => undefined);
  }

  /** 解析商店販售的精煉素材圖示。 */
  protected oreIcon(id: number): string {
    const manifest = this.assets.manifest();
    return (
      (manifest && resolveManifestItemIconUrl(manifest, id, this.assets.base())) ??
      this.assets.resolveUrl(`items/${id}.png`)
    );
  }
  protected cardIcon(): string {
    const manifest = this.assets.manifest();
    return (
      (manifest && resolveManifestIconUrl(manifest, 'card', this.assets.base())) ??
      this.assets.resolveUrl('icons/card.png')
    );
  }
  protected readonly itemPrice = computeItemSellPrice;
  protected readonly cardPrice = shopCardPrice;
  protected readonly orePrice = getRefineOrePrice;
  protected formatNum(n: number): string {
    return n.toLocaleString(this.i18n.locale());
  }
  protected points(n: number): string {
    return this.translate.transform('npc.currency.kafraAmount', {
      n: this.formatNum(n),
    });
  }

  protected selectCategory(categoryId: string): void {
    this.selectedCategory.set(categoryId);
  }

  protected changeTier(tier: number): void {
    const next = new Set(this.selectedTiers());
    if (next.has(tier)) next.delete(tier);
    else next.add(tier);
    this.selectedTiers.set(next);
  }

  protected toggleGear(uid: string): void {
    const row = this.ownedGear().find((entry) => entry.gear.uid === uid);
    if (!row) return;
    if (row.wornBy) {
      this.message.set(
        `${this.i18n.translate(row.item.name)}: ${this.translate.transform('npc.shop.wornBy', { who: row.wornBy })}`,
      );
      return;
    }
    if (row.safe) {
      this.message.set(
        `${this.i18n.translate(row.item.name)}: ${this.translate.transform('npc.shop.protected')}`,
      );
      return;
    }
    const next = new Set(this.selectedGear());
    if (next.has(uid)) next.delete(uid);
    else next.add(uid);
    this.selectedGear.set(next);
    this.message.set(
      `${this.i18n.translate(row.item.name)} · ${this.i18n.t(RARITIES[row.quality] ? `npc.inventory.quality.${row.quality}` : 'npc.inventory.quality.unknown')} · ${this.points(computeItemSellPrice(row.gear))}`,
    );
  }

  protected toggleQuality(quality: number): void {
    const eligible = this.visibleGear().filter((row) => row.quality === quality && !row.blocked);
    if (eligible.length === 0) return;
    const next = new Set(this.selectedGear());
    const remove = eligible.every(({ gear }) => next.has(gear.uid));
    for (const { gear } of eligible) {
      if (remove) next.delete(gear.uid);
      else next.add(gear.uid);
    }
    this.selectedGear.set(next);
    const n = eligible.length;
    const q = this.i18n.t(RARITIES[quality] ? `npc.inventory.quality.${quality}` : 'npc.inventory.quality.unknown');
    this.message.set(
      this.translate.transform(
        remove
          ? n === 1
            ? 'npc.shop.deselectedQualityOne'
            : 'npc.shop.deselectedQualityMany'
          : n === 1
            ? 'npc.shop.selectedQualityOne'
            : 'npc.shop.selectedQualityMany',
        { n, q },
      ),
    );
  }

  protected toggleAllSellable(): void {
    const eligible = this.visibleGear().filter((row) => !row.blocked);
    if (eligible.length === 0) return;
    const next = new Set(this.selectedGear());
    const remove = eligible.every(({ gear }) => next.has(gear.uid));
    for (const { gear } of eligible) {
      if (remove) next.delete(gear.uid);
      else next.add(gear.uid);
    }
    this.selectedGear.set(next);
    const n = eligible.length;
    this.message.set(
      this.translate.transform(
        remove
          ? n === 1
            ? 'npc.shop.deselectedItemOne'
            : 'npc.shop.deselectedItemMany'
          : n === 1
            ? 'npc.shop.selectedItemOne'
            : 'npc.shop.selectedItemMany',
        { n },
      ),
    );
  }

  protected clearSelection(): void {
    this.selectedGear.set(new Set());
    this.selectedCards.set(new Map());
    this.message.set('');
  }

  protected cycleCard(id: number, owned: number, name: string): void {
    const next = new Map(this.selectedCards());
    const count = ((next.get(id) ?? 0) + 1) % (owned + 1);
    if (count) next.set(id, count);
    else next.delete(id);
    this.selectedCards.set(next);
    this.message.set(
      `${this.i18n.translate(name)} · ${this.translate.transform('npc.shop.unitPrice', { n: this.formatNum(shopCardPrice(id)) })} · ${this.translate.transform('npc.shop.sellCount', { k: count, have: owned })}`,
    );
  }

  protected confirmSale(quote: SaleQuote): void {
    try {
      const { stash, roster, id } = this.load();
      const next = sellSelection(stash, id, roster, this.selection(), quote);
      if (next.status === 'changed') {
        this.confirmation.set(next.quote.count ? next.quote : null);
        this.message.set(this.translate.transform('npc.shop.inventoryChanged'));
        return;
      }
      if (next.status === 'invalid') {
        this.confirmation.set(null);
        this.message.set(this.translate.transform(saveError));
        return;
      }
      patchProgressValues(this.storage, new Map([[ACCOUNT_STASH_STORAGE_KEY, next.stash]]));
      this.confirmation.set(null);
      this.selectedGear.set(new Set());
      this.selectedCards.set(new Map());
      this.message.set(
        this.translate.transform(
          quote.count === 1
            ? 'npc.shop.soldOne'
            : 'npc.shop.soldMany',
          { n: quote.count, gain: this.points(quote.total) },
        ),
      );
    } catch {
      this.message.set(this.translate.transform(saveError));
    }
  }

  protected buy(id: ShopOreId, quantity: 1 | 10): void {
    try {
      const { stash } = this.load();
      const next = buyShopOre(stash, id, quantity);
      if (!next) return;
      patchProgressValues(this.storage, new Map([[ACCOUNT_STASH_STORAGE_KEY, next]]));
      const ore = SHOP_ORES.find((o) => o.id === id);
      const price = this.points(getRefineOrePrice(id) * quantity);
      this.message.set(
        ore
          ? this.translate.transform('npc.shop.purchaseSuccess', {
              n: quantity,
              what: this.i18n.translate(ore.label),
              price,
            })
          : this.translate.transform('npc.trade.bought'),
      );
    } catch {
      this.message.set(this.translate.transform(saveError));
    }
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    if (this.confirmation()) {
      this.confirmation.set(null);
      return;
    }
    this.dialog().nativeElement.close();
    this.closed.emit();
  }

  private selection() {
    return { gear: this.selectedGear(), cards: this.selectedCards() };
  }
  private tierMatches(tier: number): boolean {
    return !this.selectedTiers().size || this.selectedTiers().has(tier);
  }

  /** 讀取交易庫存、穿戴者與計算 GS 所用的職業。 */
  private load() {
    const characters = this.characters.read();
    const roster = characters.map(({ id, equipped }: CharacterV1) => ({
      id,
      equipped: equipped ?? {},
    }));
    const wearerByUid = new Map<string, string>();
    for (const c of characters) {
      for (const uid of Object.values(c.equipped ?? {})) {
        if (uid) wearerByUid.set(uid, c.name);
      }
    }
    const id = this.characterId() ?? this.characters.activeId() ?? '';
    const job = characters.find((character) => character.id === id)?.job;
    return {
      job: job && isJobId(job) ? job : JobId.Swordsman,
      roster,
      wearerByUid,
      id,
      stash: readAccountStash(this.storage, characters),
    };
  }
}
