import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  input,
  output,
  signal,
} from '@angular/core';
import {
  petBonuses,
  petIntimacyTier,
  petDefinition,
  petSpriteId,
  visiblePetDefinitions,
  PET_MAX_INTIMACY,
  type PetBonus,
  type PetCollection,
} from '@game/inventory';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';
import { petBonusLabel, petBonusValue } from '../model/pet-labels';
import { PetPreviewComponent } from './pet-preview.component';

/** 呈現寵物名單及選取狀態，供角色面板與寵物管理共用。 */
@Component({
  selector: 'ro-pet-roster',
  imports: [PetPreviewComponent, TranslatePipe, RoButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pet-roster.component.html',
  styleUrl: './pet-roster.component.css',
})
export class PetRosterComponent {
  readonly collection = input.required<PetCollection>();
  readonly carried = input<string>();
  readonly carry = output<string | undefined>();
  protected readonly visible = computed(() => visiblePetDefinitions(this.collection()));
  protected readonly filters = ['all', 'owned', 'missing'] as const;
  protected readonly filter = signal<'all' | 'owned' | 'missing'>('all');
  protected readonly counts = computed(() => {
    const all = this.visible().length;
    const owned = this.visible().filter((pet) => this.collection().pets[pet.id]).length;
    return { all, owned, missing: all - owned };
  });
  protected readonly filtered = computed(() => {
    const filter = this.filter();
    return this.visible().filter(
      (pet) => filter === 'all' || !!this.collection().pets[pet.id] === (filter === 'owned'),
    );
  });
  private readonly pageSize = 18;
  protected readonly pages = computed(() => Math.ceil(this.filtered().length / this.pageSize));
  // 首次開啟或更換篩選時，優先定位到目前隨行寵物所在頁。
  protected readonly page = linkedSignal(() => {
    const index = this.filtered().findIndex((pet) => pet.id === this.carried());
    return Math.max(0, Math.floor(index / this.pageSize));
  });
  protected readonly entries = computed(() => {
    const start = this.page() * this.pageSize;
    return this.filtered().slice(start, start + this.pageSize);
  });
  protected readonly selection = signal<string | undefined>(undefined);
  protected readonly selected = computed(() => {
    const entries = this.entries();
    return (
      entries.find((pet) => pet.id === this.selection()) ??
      entries.find((pet) => pet.id === this.carried()) ??
      entries[0]
    );
  });
  protected readonly bonuses = computed(() => {
    const id = this.selected()?.id;
    if (!id) return [];
    const collection = this.collection();
    return petBonuses(collection.pets[id] ? collection : { pets: { [id]: { intimacy: 0 } } }, id);
  });
  /** 取得寵物列表使用的名稱。 */
  protected name(id: string): string {
    return petDefinition(id) ? this.i18n.t(`pet.${localeKeySegment(id)}.name`) : id;
  }

  /** 依親密度取得顯示用的等級名稱。 */
  protected intimacyName(intimacy: number): string {
    return this.i18n.t(`pet.intimacy.${petIntimacyTier(intimacy).quality}`);
  }
  /** 顯示寵物加成的屬性名稱。 */
  protected bonusLabel(stat: PetBonus['stat']): string {
    return this.i18n.t(petBonusLabel(stat));
  }
  protected readonly maximum = PET_MAX_INTIMACY;
  private readonly i18n = inject(TranslateService);

  /** 取得有配件或一般待機精靈。 */
  protected sprite(id: string): string {
    return petSpriteId(this.collection(), id) ?? `${id}_pet`;
  }
  /** 依目前語系格式化加成數值。 */
  protected formatBonus(bonus: Parameters<typeof petBonusValue>[0]): string {
    return petBonusValue(bonus, this.i18n.locale());
  }
}
