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
import { CharacterRepository } from '@entities/character';
import type { CharacterV1 } from '@entities/character';
import {
  computeItemSellPrice,
  getEquipmentById,
  getRarityHexColor,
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
  resolveManifestCardImageUrl,
  resolveManifestItemIconUrl,
} from '@shared/lib/assets';
import { ItemNamePipe, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { RoButtonDirective, RoTabsComponent, RoWindowComponent } from '@shared/ui';

const categories = [
  ...INVENTORY_CATEGORIES.filter(({ id }) => id !== 'mats'),
  { id: 'cards', name: 'Cartas', slots: [] },
] as const;
const loadError = 'No se pudo cargar la partida.';
const saveError = 'No se pudieron guardar los cambios.';

@Component({
  selector: 'ro-npc-shop',
  imports: [RoWindowComponent, RoButtonDirective, RoTabsComponent, ItemNamePipe, TranslatePipe],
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
  protected readonly qualities = RARITIES;
  protected readonly tabs = computed(() => [
    { id: 'sell', label: this.translate.transform('Vender') },
    { id: 'buy', label: this.translate.transform('Comprar') },
  ]);

  protected readonly current = computed(() => {
    progressRevision();
    try {
      return { ...this.load(), error: '' };
    } catch {
      return {
        stash: normalizeAccountStash(),
        roster: [],
        id: this.characterId() ?? '',
        error: loadError,
      };
    }
  });
  private readonly ownedGear = computed(() => {
    const { stash, roster, id } = this.current();
    return stash.inventory.flatMap((gear) => {
      const item = getEquipmentById(gear.itemId);
      if (!item || (gear.owner && gear.owner !== id)) return [];
      return [
        {
          gear,
          item,
          quality: gear.quality ?? 0,
          tier: gear.tier ?? 1,
          blocked: !isSellableGear(gear, id, roster),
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
  protected readonly tiers = computed(() =>
    [
      ...new Set([
        ...this.ownedGear().map(({ tier }) => tier),
        ...this.availableCards().map(({ tier }) => tier),
      ]),
    ].sort((left, right) => left - right),
  );
  protected readonly visibleGear = computed(() => {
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
  protected readonly quote = computed(() => {
    const { stash, roster, id } = this.current();
    return quoteSale(stash, id, roster, this.selection());
  });

  constructor() {
    afterNextRender(() => {
      this.tab.set(this.initialTab());
      this.dialog().nativeElement.showModal();
    });
    void this.assets.load().catch(() => undefined);
  }

  protected gearIcon(id: number): string {
    const manifest = this.assets.manifest();
    return (
      (manifest && resolveManifestItemIconUrl(manifest, id, this.assets.base())) ??
      this.assets.resolveUrl(`items/${id}.png`)
    );
  }
  protected cardIcon(id: number): string {
    const manifest = this.assets.manifest();
    return (
      (manifest && resolveManifestCardImageUrl(manifest, id, this.assets.base())) ??
      this.assets.resolveUrl(`cards/${id}.png`)
    );
  }
  protected rarity(quality: number): string {
    return getRarityHexColor(quality);
  }
  protected readonly itemPrice = computeItemSellPrice;
  protected readonly cardPrice = shopCardPrice;
  protected readonly orePrice = getRefineOrePrice;
  protected points(n: number): string {
    return this.translate.transform('{n} Puntos Kafra', {
      n: n.toLocaleString(this.i18n.locale()),
    });
  }

  protected changeTier(tier: number): void {
    const next = new Set(this.selectedTiers());
    if (next.has(tier)) next.delete(tier);
    else next.add(tier);
    this.selectedTiers.set(next);
  }

  protected toggleGear(uid: string): void {
    const next = new Set(this.selectedGear());
    if (next.has(uid)) next.delete(uid);
    else next.add(uid);
    this.selectedGear.set(next);
  }

  protected toggleQuality(quality: number): void {
    const eligible = this.visibleGear().filter((row) => row.quality === quality && !row.blocked);
    const next = new Set(this.selectedGear());
    const remove = eligible.every(({ gear }) => next.has(gear.uid));
    for (const { gear } of eligible) {
      if (remove) next.delete(gear.uid);
      else next.add(gear.uid);
    }
    this.selectedGear.set(next);
  }

  protected cycleCard(id: number, owned: number): void {
    const next = new Map(this.selectedCards());
    const count = ((next.get(id) ?? 0) + 1) % (owned + 1);
    if (count) next.set(id, count);
    else next.delete(id);
    this.selectedCards.set(next);
  }

  protected confirmSale(quote: SaleQuote): void {
    try {
      const { stash, roster, id } = this.load();
      const next = sellSelection(stash, id, roster, this.selection(), quote);
      if (next.status === 'changed') {
        this.confirmation.set(next.quote.count ? next.quote : null);
        this.message.set('El inventario ha cambiado.');
        return;
      }
      if (next.status === 'invalid') {
        this.confirmation.set(null);
        this.message.set(saveError);
        return;
      }
      patchProgressValues(this.storage, new Map([[ACCOUNT_STASH_STORAGE_KEY, next.stash]]));
      this.confirmation.set(null);
      this.selectedGear.set(new Set());
      this.selectedCards.set(new Map());
      this.message.set(
        this.translate.transform(
          quote.count === 1
            ? 'Has vendido {n} objeto: {gain}.'
            : 'Has vendido {n} objetos: {gain}.',
          { n: quote.count, gain: this.points(quote.total) },
        ),
      );
    } catch {
      this.message.set(saveError);
    }
  }

  protected buy(id: ShopOreId, quantity: 1 | 10): void {
    try {
      const { stash } = this.load();
      const next = buyShopOre(stash, id, quantity);
      if (!next) return;
      patchProgressValues(this.storage, new Map([[ACCOUNT_STASH_STORAGE_KEY, next]]));
      this.message.set('Comprado');
    } catch {
      this.message.set(saveError);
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

  private load() {
    const characters = this.characters.read();
    const roster = characters.map(({ id, equipped }: CharacterV1) => ({
      id,
      equipped: equipped ?? {},
    }));
    return {
      roster,
      id: this.characterId() ?? this.characters.activeId() ?? '',
      stash: readAccountStash(this.storage, characters),
    };
  }
}
