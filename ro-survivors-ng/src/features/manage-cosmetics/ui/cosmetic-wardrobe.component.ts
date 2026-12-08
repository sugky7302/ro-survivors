import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { GearInstance } from '@entities/account-stash';
import type { CharacterV1 } from '@entities/character';
import {
  COSMETIC_CATALOG,
  COSMETIC_HIDE,
  COSMETIC_KILL_GOAL,
  COSMETIC_SLOTS,
  wearCosmetic,
  wornCosmetics,
} from '@entities/cosmetics';
import type { CosmeticCollection, CosmeticDefinition, CosmeticSlot } from '@entities/cosmetics';
import { getEquipmentById } from '@entities/item';
import { getMonster } from '@entities/monster';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { monsterNameKey, TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import { CharacterPaperdollComponent } from './character-paperdoll.component';

const slotLabels = {
  head_top: 'Cabeza (arriba)',
  head_mid: 'Cabeza (medio)',
  head_low: 'Cabeza (abajo)',
  weapon: 'Arma',
  shield: 'Escudo',
} as const;

@Component({
  selector: 'ro-cosmetic-wardrobe',
  imports: [CharacterPaperdollComponent, TranslatePipe, RoButtonDirective],
  providers: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cosmetic-wardrobe.component.html',
  styleUrl: './cosmetic-wardrobe.component.css',
})
export class CosmeticWardrobeComponent {
  readonly character = input.required<CharacterV1>();
  readonly inventory = input<readonly GearInstance[]>([]);
  readonly collection = input.required<CosmeticCollection>();
  readonly kills = input<Readonly<Record<string, number>>>({});
  readonly wear = output<CosmeticCollection>();
  private readonly assets = inject(AssetManifestService);
  private readonly translate = inject(TranslatePipe);

  protected readonly slots = COSMETIC_SLOTS;
  protected readonly slotLabels = slotLabels;
  protected readonly slot = signal<CosmeticSlot>('head_top');
  protected readonly candidate = signal<number | null | undefined>(null);
  protected readonly onlyOwned = signal(false);
  protected readonly direction = signal(0);
  protected readonly current = computed(() =>
    wornCosmetics(this.collection(), this.character().id),
  );

  constructor() {
    effect(() => {
      const slot = this.slot();
      if (this.candidate() === null) {
        this.candidate.set(this.current()[slot] ?? null);
      }
    });
  }
  protected readonly owns = computed(() => new Set(this.collection().owned));
  protected readonly totalCount = COSMETIC_CATALOG.length;
  protected slotCount(slot: CosmeticSlot): number {
    return COSMETIC_CATALOG.filter(({ id, slot: s }) => s === slot && this.owns().has(id)).length;
  }
  protected readonly entries = computed(() =>
    COSMETIC_CATALOG.filter(
      ({ slot, id }) => slot === this.slot() && (!this.onlyOwned() || this.owns().has(id)),
    ),
  );
  protected readonly canHide = computed(() => this.slot().startsWith('head_'));
  protected readonly preview = computed(() => {
    const selected = this.candidate();
    const collection = this.collection();
    if (selected === undefined) return this.current();
    const trial =
      selected !== null && selected > 0 && !this.owns().has(selected)
        ? { ...collection, owned: [...collection.owned, selected] }
        : collection;
    return wornCosmetics(
      wearCosmetic(trial, this.character().id, this.slot(), selected),
      this.character().id,
    );
  });
  protected readonly candidateDefinition = computed(() =>
    this.entries().find(({ id }) => id === this.candidate()),
  );

  protected selectSlot(slot: CosmeticSlot): void {
    this.slot.set(slot);
    this.candidate.set(this.current()[slot] ?? null);
  }
  protected rotate(step: number): void {
    this.direction.update((value) => (value + step + 8) % 8);
  }

  protected icon(id: number): string {
    const manifest = this.assets.manifest();
    return (
      (manifest && resolveManifestItemIconUrl(manifest, id, this.assets.base())) ??
      this.assets.resolveUrl(`items/${id}.png`)
    );
  }

  protected name(id: number): string {
    return getEquipmentById(id)?.name ?? this.assets.manifest()?.items[id]?.name ?? String(id);
  }

  /** 顯示外觀的解鎖條件、擊殺進度或掉落來源。 */
  protected source(entry: CosmeticDefinition): string {
    if (entry.kills) {
      const count = entry.kills.reduce((sum, id) => sum + (this.kills()[id] ?? 0), 0);
      const monster = entry.kills
        .map((id) => this.translate.transform(monsterNameKey(getMonster(id)?.name ?? id)))
        .join(', ');
      return this.translate.transform('Vence a {m} {n} veces ({k}/{n}).', {
        m: monster,
        n: COSMETIC_KILL_GOAL,
        k: count,
      });
    }
    if (entry.drop)
      return entry.drop
        .map((id) => this.translate.transform(monsterNameKey(getMonster(id)?.name ?? id)))
        .join(', ');
    if (entry.tower)
      return this.translate.transform('Se desbloquea al superar el piso {n} de la Endless Tower', {
        n: entry.tower,
      });
    return this.translate.transform('Festival');
  }

  protected canWear(id: number | null): boolean {
    return id === null || (id === COSMETIC_HIDE && this.canHide()) || this.owns().has(id);
  }

  protected apply(id: number | null): void {
    if (!this.canWear(id)) return;
    this.wear.emit(wearCosmetic(this.collection(), this.character().id, this.slot(), id));
    this.candidate.set(undefined);
  }
}
