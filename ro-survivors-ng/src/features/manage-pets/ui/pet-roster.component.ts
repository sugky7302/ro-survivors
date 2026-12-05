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
        @for (entry of visible(); track entry.id) {
          <button
            roButton
            type="button"
            [active]="selected()?.id === entry.id"
            [attr.aria-pressed]="selected()?.id === entry.id"
            [class.unowned]="!collection().pets[entry.id]"
            (click)="selection.set(entry.id)"
          >
            <ro-pet-preview [sprite]="sprite(entry.id)" [size]="38" />
            <span>{{ name(entry.id) | translate }}</span>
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
              >{{ 'Intimidad' | translate }} · {{ tier(state.intimacy).name | translate }}</label
            >
            <progress id="ro-pet-intimacy" [value]="state.intimacy" [max]="maximum"></progress>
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
      grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));
      gap: 5px;
      max-height: 350px;
      overflow: auto;
    }
    .pet-list button {
      display: grid;
      justify-items: center;
      gap: 4px;
    }
    .unowned {
      opacity: 0.65;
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
      accent-color: var(--exp);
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
  protected sprite(id: string): string {
    return petSpriteId(this.collection(), id) ?? `${id}_pet`;
  }
  protected formatBonus(bonus: Parameters<typeof petBonusValue>[0]): string {
    return petBonusValue(bonus, this.i18n.locale());
  }
}
