import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  ACCOUNT_STASH_STORAGE_KEY, INVENTORY_CATEGORIES, normalizeAccountStash, SHOP_ORES, buyShopOre,
  isSellableCard, isSellableGear, quoteSale, sellSelection, shopCardPrice, type SaleQuote,
  type ShopOreId,
} from '@game/inventory';
import { readAccountStash } from '@web/adapters/account-stash';
import { getCardById } from '@game/items';
import { isJobId, JobId } from '@game/jobs';
import { buildGearTooltip } from '@web/ui/inspect-gear';
import { CharacterRepository } from '@web/adapters/character';
import type { CharacterV1 } from '@game/characters';
import { computeItemSellPrice, formatItemDisplayName, getEquipmentById, getRefineOrePrice, type GearAffix } from '@game/equipment';
import { RARITIES } from '@web/shared/rarity';
import { patchProgressValues, progressRevision } from '@web/adapters/save-game';
import { AssetManifestService, resolveManifestCardImageUrl, resolveManifestIconUrl, resolveManifestItemIconUrl } from '@web/adapters/assets';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import {
  RoGearIconComponent, RoQualityTooltipDirective, RoButtonDirective, RoTabsComponent, RoWindowComponent,
} from '@web/ui/controls';

/** 販售面板共用背包分類，並加入卡片分類。 */
const categories = [
  ...INVENTORY_CATEGORIES.filter(({ id }) => id !== 'mats'),
  { id: 'cards', slots: [] },
] as const;
/** 讀取販售資料失敗的翻譯 key。 */
const loadError = 'global.saveLoadFailed';
const ALL_CATEGORIES = 'all';
/** 保存交易失敗的翻譯 key。 */
const saveError = 'global.saveChangesFailed';

/** 工坊傳入本次精煉的單步需求，商店使用即時庫存計算差額。 */
export interface WorkshopOreRequest {
  readonly id: ShopOreId;
  readonly count: number;
  readonly operationCost: number;
  readonly reroll?: boolean;
}

/** 記錄按鈕可見的報價，提交時用餘額與持有量拒絕重送。 */
interface OreOffer {
  readonly id: ShopOreId;
  readonly quantity: 1 | 10;
  readonly price: number;
  readonly balance: number;
  readonly owned: number;
  readonly shortfall: number;
}

/** 呈現倉庫販售清單與素材購買。交易以確認當下的庫存重新驗證。 */
@Component({
  selector: 'ro-npc-shop',
  imports: [NgTemplateOutlet, RoGearIconComponent, RoQualityTooltipDirective, RoWindowComponent, RoButtonDirective, RoTabsComponent, TranslatePipe],
  providers: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './npc-shop.component.html',
  styleUrl: './npc-shop.component.css',
})
export class NpcShopComponent {
  readonly characterId = input<string | null>(null);
  readonly initialTab = input<'sell' | 'buy'>('sell');
  readonly closed = output<void>();
  readonly workshop = input<{ readonly uid: string; readonly name: string; readonly ore?: WorkshopOreRequest }>();
  private readonly injector = inject(Injector);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly characters = inject(CharacterRepository);
  private readonly i18n = inject(TranslateService);
  private readonly translate = inject(TranslatePipe);
  private readonly assets = inject(AssetManifestService);
  private readonly refresh = signal(0);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly tab = linkedSignal((): string => this.initialTab());
  protected readonly filtersOpen = signal(false);
  protected readonly detailsOpen = signal(globalThis.matchMedia?.('(min-width: 851px)').matches ?? true);
  protected readonly selectedCategory = signal<string>(ALL_CATEGORIES);
  protected readonly selectedTiers = signal(new Set<number>());
  protected readonly selectedGear = signal(new Set<string>());
  protected readonly selectedCards = signal(new Map<number, number>());
  protected readonly confirmation = signal<SaleQuote | null>(null);
  protected readonly message = signal('');
  protected readonly ores = computed(() => {
    const { kafra: balance, materials } = this.current().stash;
    const target = this.workshop()?.ore?.id;
    const rows = SHOP_ORES.map((ore) => ({
      ...ore,
      owned: materials[ore.id] ?? 0,
      offers: ([1, 10] as const).map((quantity): OreOffer => {
        const price = getRefineOrePrice(ore.id) * quantity;
        return { id: ore.id, quantity, price, balance, owned: materials[ore.id] ?? 0,
          shortfall: Math.max(0, price - balance) };
      }),
    }));
    return target ? [...rows.filter(({ id }) => id === target), ...rows.filter(({ id }) => id !== target)] : rows;
  });
  protected readonly restock = computed(() => {
    const request = this.workshop()?.ore;
    if (!request) return null;
    const { kafra, materials } = this.current().stash;
    const owned = materials[request.id] ?? 0;
    const oreCost = Math.max(0, request.count - owned) * getRefineOrePrice(request.id);
    return {
      ...request, owned,
      label: SHOP_ORES.find(({ id }) => id === request.id)!.label,
      oreShortfall: Math.max(0, oreCost - kafra),
      operationShortfall: Math.max(0, oreCost + request.operationCost - kafra),
    };
  });
  protected readonly tabs = computed(() => [
    { id: 'sell', label: this.translate.transform('npc.shop.sell') },
    { id: 'buy', label: this.translate.transform('npc.trade.buy') },
  ]);

  protected readonly current = computed(() => {
    this.refresh();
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
          name: formatItemDisplayName({ itemId: gear.itemId, refine: gear.refine,
            affixes: gear.affixes as readonly GearAffix[] | undefined }, (key) => this.i18n.translate(key), this.i18n.locale(),
            this.i18n.translate(item.name)),
          reserved: gear.uid === this.workshop()?.uid,
          blocked: gear.uid === this.workshop()?.uid || !isSellableGear(gear, id, roster),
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
  protected readonly inventoryEmpty = computed(() => {
    const { inventory, cards } = this.current().stash;
    return !inventory.length && !Object.values(cards).some((count) => count > 0);
  });
  protected readonly saleGear = computed(() => {
    const uids = new Set((this.confirmation() ?? this.quote()).gear);
    return this.ownedGear().filter(({ gear }) => uids.has(gear.uid));
  });
  protected readonly saleCards = computed(() => {
    const counts = new Map((this.confirmation() ?? this.quote()).cards);
    return this.availableCards().flatMap((card) => {
      const count = counts.get(card.id);
      return count ? [{ ...card, selected: count }] : [];
    });
  });
  protected readonly quote = computed(() => {
    const { stash, roster, id } = this.current();
    return quoteSale(stash, id, roster, this.selection());
  });

  /** 開啟單一作用中的原生對話框，關閉後由瀏覽器復原焦點。 */
  constructor() {
    afterNextRender(() => {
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
  /** 使用卡冊立繪，舊存檔未收錄的卡片沿用通用圖示。 */
  protected cardIcon(id: number): string {
    const manifest = this.assets.manifest();
    return (
      (manifest && (resolveManifestCardImageUrl(manifest, id, this.assets.base()) ??
        resolveManifestIconUrl(manifest, 'card', this.assets.base()))) ??
      this.assets.resolveUrl('icons/card.png')
    );
  }
  protected readonly itemPrice = computeItemSellPrice;
  protected readonly cardPrice = shopCardPrice;
  /** 依目前語系格式化庫存、件數與售價。 */
  protected formatNum(n: number): string {
    return n.toLocaleString(this.i18n.locale());
  }
  /** 產生含貨幣名稱的完整價格。 */
  protected points(n: number): string {
    return this.translate.transform('npc.currency.kafraAmount', {
      n: this.formatNum(n),
    });
  }

  /** 篩選只改變可見項目，保留跨分類的已選明細。 */
  protected selectCategory(categoryId: string): void {
    this.selectedCategory.set(categoryId);
  }

  /** 階級可同時選取，未選取任何階級時顯示全部。 */
  protected changeTier(tier: number): void {
    const next = new Set(this.selectedTiers());
    if (next.has(tier)) next.delete(tier);
    else next.add(tier);
    this.selectedTiers.set(next);
  }

  /** 切換可成交的裝備，受限制時說明原因。 */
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
    if (row.blocked) {
      this.message.set(this.i18n.t(row.reserved ? 'npc.shop.workshopReserved' : 'npc.shop.unavailable'));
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

  /** 批次切換目前篩選中同品質且可販賣的裝備。 */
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

  /** 批次切換目前篩選中可販賣的裝備。 */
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

  /** 清除包含篩選外項目在內的整筆選取。 */
  protected clearSelection(): void {
    this.selectedGear.set(new Set());
    this.selectedCards.set(new Map());
    this.message.set('');
  }

  /** 將卡片數量循環到下一張，從持有上限回到零。 */
  protected cycleCard(id: number, owned: number, name: string): void {
    const count = ((this.selectedCards().get(id) ?? 0) + 1) % (owned + 1);
    this.setCardQuantity(id, owned, name, count);
  }

  /** 設定卡片張數，輸入落在零到目前持有量之間。 */
  protected setCardQuantity(id: number, owned: number, name: string, quantity: number): void {
    const count = Math.max(0, Math.min(owned, Math.trunc(quantity) || 0));
    const next = new Map(this.selectedCards());
    if (count) next.set(id, count);
    else next.delete(id);
    this.selectedCards.set(next);
    this.message.set(
      `${this.i18n.translate(name)} · ${this.translate.transform('npc.shop.unitPrice', { n: this.formatNum(shopCardPrice(id)) })} · ${this.translate.transform('npc.shop.sellCount', { k: count, have: owned })}`,
    );
  }

  /** 切換交易分頁時清除上一頁的提示，保留待售項目。 */
  protected switchTab(id: string): void {
    if (this.tab() === id) return;
    this.message.set('');
    this.tab.set(id);
  }

  /** 清除選取提示，再將焦點移至確認頁的販賣摘要。 */
  protected startSale(quote: SaleQuote): void {
    if (!quote.count) return;
    this.message.set('');
    this.confirmation.set(quote);
    this.focus('#shop-confirm-title');
  }

  /** 只提交目前的確認報價，庫存已變動時要求玩家重新確認。 */
  protected confirmSale(quote: SaleQuote, event: MouseEvent): void {
    if (event.detail > 1 || this.confirmation() !== quote) return;
    try {
      const { stash, roster, id } = this.load();
      const next = sellSelection(stash, id, roster, this.selection(), quote);
      if (next.status === 'changed') {
        this.refresh.update((revision) => revision + 1);
        this.confirmation.set(next.quote.count ? next.quote : null);
        this.message.set(this.translate.transform('npc.shop.inventoryChanged'));
        this.focus(next.quote.count ? '#shop-confirm-title' : '#shop-tabs button');
        return;
      }
      if (next.status === 'invalid') {
        this.confirmation.set(null);
        this.message.set(this.translate.transform(saveError));
        this.focus('#shop-tabs [aria-selected="true"]');
        return;
      }
      patchProgressValues(this.storage, new Map([[ACCOUNT_STASH_STORAGE_KEY, next.stash]]));
      this.confirmation.set(null);
      this.focus('#shop-tabs [aria-selected="true"]');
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

  /** 購買畫面顯示的批量。同一報價與雙擊的第二個事件不重複扣款。 */
  protected buy(offer: OreOffer, event: MouseEvent): void {
    if (event.detail > 1) return;
    try {
      const { stash } = this.load();
      if (stash.kafra !== offer.balance || (stash.materials[offer.id] ?? 0) !== offer.owned) {
        this.refresh.update((revision) => revision + 1);
        this.message.set(this.i18n.t('npc.shop.inventoryChanged'));
        return;
      }
      const next = buyShopOre(stash, offer.id, offer.quantity);
      if (!next) return;
      patchProgressValues(this.storage, new Map([[ACCOUNT_STASH_STORAGE_KEY, next]]));
      this.message.set(this.i18n.t('npc.shop.purchaseSuccess', {
        n: offer.quantity,
        what: this.i18n.translate(SHOP_ORES.find(({ id }) => id === offer.id)!.label),
        price: this.points(offer.price),
      }));
    } catch {
      this.message.set(this.i18n.t(saveError));
    }
  }

  /** 清除分類和階級條件，保留已選明細。 */
  protected resetFilters(): void {
    this.selectedCategory.set(ALL_CATEGORIES);
    this.selectedTiers.set(new Set());
  }

  /** 取消確認或關閉商店。阻止 Escape 傳給下方工坊。 */
  protected close(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.confirmation()) {
      this.confirmation.set(null);
      this.focus('#shop-sell-btn');
      return;
    }
    this.dialog().nativeElement.close?.();
    this.closed.emit();
  }

  /** 等待版面切換完成，再將焦點交給新畫面的對應控制項。 */
  private focus(selector: string): void {
    afterNextRender(() => this.dialog().nativeElement.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.injector });
  }

  /** 交易期間暫時扣除工坊所保留的裝備，即使報價後才出現保留也適用。 */
  private selection() {
    const reserved = this.workshop()?.uid;
    const gear = new Set(this.selectedGear());
    if (reserved) gear.delete(reserved);
    return { gear, cards: this.selectedCards() };
  }

  /** 未指定任何階級時，各階級都符合篩選。 */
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
