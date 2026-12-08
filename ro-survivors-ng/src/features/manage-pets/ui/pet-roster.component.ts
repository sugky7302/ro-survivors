import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  petBonuses,
  petIntimacyTier,
  petSpriteId,
  visiblePetDefinitions,
  PET_MAX_INTIMACY,
} from '@entities/pet';
import type { PetCollection } from '@entities/pet';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import { petBonusLabel, petBonusValue, petName } from '../model/pet-labels';
import { PetPreviewComponent } from './pet-preview.component';

@Component({
  selector: 'ro-pet-roster',
  imports: [PetPreviewComponent, TranslatePipe, RoButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pet-layout">
      <div class="pet-list" role="group" [attr.aria-label]="'Pets' | translate">
        <div class="box-title">
          <span>{{ 'Pets' | translate }}</span>
          <small>{{ ownedCount() }}/{{ totalCount() }}</small>
        </div>
        @for (entry of visible(); track entry.id) {
          <button
            roButton
            type="button"
            [active]="selected()?.id === entry.id"
            [attr.aria-pressed]="selected()?.id === entry.id"
            [class.unowned]="!collection().pets[entry.id]"
            (click)="selection.set(entry.id)"
          >
            @if (eggIcon(entry.id); as url) {
              <img [src]="url" alt="" />
            } @else {
              <span>{{ name(entry.id) | translate }}</span>
            }
            @if (carried() === entry.id) {
              <span aria-hidden="true">✓</span>
            }
          </button>
        }
      </div>
      @if (selected(); as pet) {
        <section class="pet-detail">
          <ro-pet-preview [sprite]="sprite(pet.id)" [size]="112" />
          <h3>{{ name(pet.id) | translate }}</h3>
          @if (collection().pets[pet.id]; as state) {
            <label for="ro-pet-intimacy"
              >{{ 'Intimidad' | translate }} ·
              <b class="quality-name" [attr.data-quality]="tier(state.intimacy).quality">{{ tier(state.intimacy).name | translate }}</b></label
            >
            <progress id="ro-pet-intimacy" [attr.data-quality]="tier(state.intimacy).quality" [value]="state.intimacy" [max]="maximum"></progress>
            <span>{{ state.intimacy }}/{{ maximum }}</span>
            <ul>
              @for (bonus of bonuses(); track $index) {
                <li>{{ bonusLabel(bonus.stat) | translate }} {{ formatBonus(bonus) }}</li>
              }
            </ul>
            <button
              roButton
              type="button"
              [variant]="carried() === pet.id ? 'default' : 'primary'"
              (click)="carry.emit(carried() === pet.id ? undefined : pet.id)"
            >
              {{ (carried() === pet.id ? 'Dejar en casa' : 'Llevar') | translate }}
            </button>
          } @else {
            <p>{{ 'Al salir del huevo (Neutral)' | translate }}</p>
            <ul>
              @for (bonus of bonuses(); track $index) {
                <li>{{ bonusLabel(bonus.stat) | translate }} {{ formatBonus(bonus) }}</li>
              }
            </ul>
          }
        </section>
      }
    </div>
  `,
  styles: `
    .pet-layout {
      display: grid;
      grid-template-columns: minmax(150px, 1fr) 1fr;
      gap: 10px;
    }
    .pet-list {
      display: grid;
      align-content: start;
      grid-template-columns: repeat(auto-fill, minmax(46px, 1fr));
      gap: 5px;
      max-height: 350px;
      overflow: auto;
    }
    .pet-list button {
      display: grid;
      justify-items: center;
      gap: 2px;
      padding: 3px;
    }
    .pet-list img {
      width: 30px;
      height: 30px;
      image-rendering: pixelated;
    }
    .box-title {
      grid-column: 1 / -1;
      display: flex;
      justify-content: space-between;
      font-weight: 900;
      color: var(--ro-blue-3);
      font-size: var(--fs-sm);
    }
    .unowned {
      opacity: 0.5;
    }
    .pet-detail {
      padding: 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
      border-radius: var(--radius-window);
    }
    h3,
    ul {
      margin: 4px 0;
    }
    progress {
      width: min(170px, 100%);
      accent-color: var(--quality-accent);
    }
    @media (max-width: 520px) {
      .pet-layout {
        grid-template-columns: 1fr;
      }
      .pet-list {
        max-height: 150px;
      }
    }
  `,
})
export class PetRosterComponent {
  readonly collection = input.required<PetCollection>();
  readonly carried = input<string>();
  readonly carry = output<string | undefined>();
  protected readonly visible = computed(() => visiblePetDefinitions(this.collection()));
  protected readonly selection = signal<string | undefined>(undefined);
  protected readonly selected = computed(
    () =>
      this.visible().find(({ id }) => id === (this.selection() ?? this.carried())) ??
      this.visible()[0],
  );
  protected readonly bonuses = computed(() => {
    const id = this.selected()?.id;
    if (!id) return [];
    const collection = this.collection();
    return petBonuses(collection.pets[id] ? collection : { pets: { [id]: { intimacy: 0 } } }, id);
  });
  protected readonly name = petName;
  protected readonly tier = petIntimacyTier;
  protected readonly bonusLabel = petBonusLabel;
  protected readonly maximum = PET_MAX_INTIMACY;
  private readonly i18n = inject(TranslateService);
  private readonly assets = inject(AssetManifestService);

  protected sprite(id: string): string {
    return petSpriteId(this.collection(), id) ?? `${id}_pet`;
  }
  protected eggIcon(id: string): string | null {
    const manifest = this.assets.manifest();
    const egg = this.visible().find((p) => p.id === id)?.egg;
    return manifest && egg ? resolveManifestItemIconUrl(manifest, egg) : null;
  }
  protected ownedCount(): number {
    return this.visible().filter((p) => Object.hasOwn(this.collection().pets, p.id)).length;
  }
  protected totalCount(): number {
    return this.visible().length;
  }
  protected formatBonus(bonus: Parameters<typeof petBonusValue>[0]): string {
    return petBonusValue(bonus, this.i18n.locale());
  }
}
