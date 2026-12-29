import { RoItemIconDirective } from '@web/ui/controls';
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
import type { CharacterV1 } from '@game/characters';
import {
  type GearInstance, COSMETIC_CATALOG, cosmeticDefinition, COSMETIC_HIDE, COSMETIC_KILL_GOAL,
  COSMETIC_SLOTS, wearCosmetic, wornCosmetics, type CosmeticCollection, type CosmeticDefinition,
  type CosmeticSlot,
} from '@game/inventory';
import { getEquipmentById } from '@game/equipment';
import { getMonster } from '@game/monsters';
import { AssetManifestService, resolveManifestItemIconUrl } from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';
import { CharacterPaperdollComponent } from './character-paperdoll.component';

/** 外觀欄位共用裝備區的翻譯 key。 */
const slotLabels = {
  head_top: 'equipment.slot.headTop',
  head_mid: 'equipment.slot.headMid',
  head_low: 'equipment.slot.headLow',
  weapon: 'equipment.slot.weapon',
  shield: 'equipment.slot.shield',
} as const;

/** 呈現可用外觀與穿戴選項，將選擇交給上層處理。 */
@Component({
  selector: 'ro-cosmetic-wardrobe',
  imports: [RoItemIconDirective, CharacterPaperdollComponent, TranslatePipe, RoButtonDirective],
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

  /** 讀取外觀名稱的文字語境。未登記的素材沿用原有名稱。 */
  protected name(id: number): string {
    const definition = cosmeticDefinition(id);
    return definition
      ? this.translate.transform(definition.nameKey)
      : getEquipmentById(id)?.name ?? this.assets.manifest()?.items[id]?.name ?? String(id);
  }

  /** 讀取外觀掉落來源的怪物名稱。 */
  private monsterName(id: string): string {
    const monster = getMonster(id);
    return monster ? this.translate.transform(monster.name) : id;
  }

  /** 顯示外觀的解鎖條件、擊殺進度或掉落來源。 */
  protected source(entry: CosmeticDefinition): string {
    if (entry.kills) {
      const count = entry.kills.reduce((sum, id) => sum + (this.kills()[id] ?? 0), 0);
      const monster = entry.kills
        .map((id) => this.monsterName(id))
        .join(', ');
      return this.translate.transform('character.cosmetics.killProgress', {
        m: monster,
        n: COSMETIC_KILL_GOAL,
        k: count,
      });
    }
    if (entry.drop)
      return entry.drop
        .map((id) => this.monsterName(id))
        .join(', ');
    if (entry.tower)
      return this.translate.transform('character.cosmetics.towerUnlock', {
        n: entry.tower,
      });
    return this.translate.transform('character.cosmetics.festival');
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
