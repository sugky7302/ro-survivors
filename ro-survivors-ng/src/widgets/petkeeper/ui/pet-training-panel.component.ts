import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import {
  EMPTY_PET_TRAINING, petSignature, petTrainingOffer, petTrainingRefund, visiblePetDefinitions,
  type PetCollection, type PetTrainingChoice, type PetTrainingId,
} from '@entities/pet';
import { petName } from '@features/manage-pets';
import { AssetManifestService, resolveManifestIconUrl } from '@shared/lib/assets';
import { monsterNameKey, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';

const CATEGORIES = ['gather', 'preference', 'signature'] as const;
const COMMON_ICONS: Record<PetTrainingId, string> = {
  gather: 'tf_pickstone', leash: 'ht_anklesnare', paws: 'tk_run',
  crystal: 'mg_sight', gold: 'mc_mammonite', instinct: 'mo_callspirits',
};

@Component({
  selector: 'ro-pet-training-panel',
  imports: [TranslatePipe, RoButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pet-training-panel.component.html',
  styleUrl: './pet-training-panel.component.css',
})
/** 提供各類寵物技能的等級、成本與可執行動作。 */
export class PetTrainingPanelComponent {
  readonly collection = input.required<PetCollection>();
  readonly zeny = input.required<number>();
  readonly changeRank = output<{ choice: PetTrainingChoice; delta: 1 | -1 }>();
  readonly resetRanks = output<void>();
  private readonly i18n = inject(TranslateService);
  private readonly assets = inject(AssetManifestService);
  protected readonly categories = CATEGORIES;
  protected readonly category = signal<(typeof CATEGORIES)[number]>('gather');
  protected readonly ranks = computed(() => this.collection().training ?? EMPTY_PET_TRAINING);
  protected readonly refund = computed(() => petTrainingRefund(this.ranks()));
  protected readonly cards = computed(() => {
    switch (this.category()) {
      case 'gather': return (['gather', 'leash', 'paws'] as const).map((id) => this.sharedCard(id));
      case 'preference': return (['crystal', 'gold'] as const).map((id) => this.sharedCard(id));
      case 'signature': return [
        this.sharedCard('instinct'),
        ...visiblePetDefinitions(this.collection()).map(({ id }) => {
          const choice = { pet: id };
          const offer = petTrainingOffer(this.ranks(), choice);
          const skill = petSignature(id, this.ranks());
          const args = {
            value: this.amount(skill.kind === 'damage' ? skill.value : skill.value * 100),
            duration: skill.duration ?? 0,
            cooldown: skill.cooldown,
          };
          return {
            choice, offer, title: skill.name, label: monsterNameKey(petName(id)), icon: skill.icon,
            description: this.i18n.translate(`pet.training.effect.${skill.kind}`, args),
            owned: Object.hasOwn(this.collection().pets, id),
          };
        }),
      ];
    }
  });

  /** 依目前語系格式化共用 Zeny 及技能數字。 */
  protected amount(n: number): string {
    return n.toLocaleString(this.i18n.locale(), { maximumFractionDigits: 2 });
  }

  /** 產生卡片的等級圓點。 */
  protected dots(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i + 1);
  }

  /** 使用專案的技能圖示或現有的備用技能圖示。 */
  protected iconUrl(icon: string): string {
    const manifest = this.assets.manifest();
    return (manifest && resolveManifestIconUrl(manifest, icon, this.assets.base()))
      || this.assets.resolveUrl('icons/mg_sight.png');
  }

  /** 回傳共用訓練卡片，不附著於個別寵物。 */
  private sharedCard(id: PetTrainingId) {
    const choice = { shared: id };
    return {
      choice, offer: petTrainingOffer(this.ranks(), choice), title: `pet.training.${id}`,
      label: '', icon: COMMON_ICONS[id], description: this.i18n.translate(`pet.training.${id}.desc`), owned: true,
    };
  }
}
