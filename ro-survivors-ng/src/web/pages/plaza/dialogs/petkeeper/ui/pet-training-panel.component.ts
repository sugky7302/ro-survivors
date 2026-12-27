import {
  zenyToKafra, EMPTY_PET_TRAINING, petSignature, petTrainingOffer, petTrainingRefund,
  visiblePetDefinitions, PetSignatureKind, type PetCollection, type PetTrainingChoice,
  type PetTrainingId, type PetTrainingOffer,
} from '@game/inventory';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { AssetManifestService, resolveManifestIconUrl } from '@web/adapters/assets';
import { formatLocale, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { petkeeperNameKey } from '../model/petkeeper-name-key';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';

/** 寵物技能的三個介面分類。 */
const CATEGORIES = ['gather', 'preference', 'signature'] as const;
/** 共用技能使用既有的技能圖示。 */
const COMMON_ICONS: Record<PetTrainingId, string> = {
  gather: 'tf_pickstone', leash: 'ht_anklesnare', paws: 'tk_run',
  crystal: 'mg_sight', gold: 'mc_mammonite', instinct: 'mo_callspirits',
};

/** 保留可靜態檢查的技能名稱與說明 key。 */
const COMMON_KEYS = {
  gather: ['pet.training.gather.name', 'pet.training.gather.desc'],
  leash: ['pet.training.leash.name', 'pet.training.leash.desc'],
  paws: ['pet.training.paws.name', 'pet.training.paws.desc'],
  crystal: ['pet.training.crystal.name', 'pet.training.crystal.desc'],
  gold: ['pet.training.gold.name', 'pet.training.gold.desc'],
  instinct: ['pet.training.instinct.name', 'pet.training.instinct.desc'],
} satisfies Record<PetTrainingId, readonly [string, string]>;

const SECTION_KEYS = {
  gather: 'pet.training.section.gather', preference: 'pet.training.section.preference',
  signature: 'pet.training.section.signature',
} as const;
const EFFECT_KEYS = {
  heal: 'pet.training.effect.heal', damage: 'pet.training.effect.damage', slow: 'pet.training.effect.slow',
  shield: 'pet.training.effect.shield', speed: 'pet.training.effect.speed',
} as const;
const BLOCK_KEYS = {
  prerequisite: 'pet.training.prerequisite', exclusive: 'pet.training.exclusive',
} as const;

/** 依阻擋的動作，將提示關聯到對應按鈕。 */
interface PetTrainingHint {
  readonly action: 'upgrade' | 'refund';
  readonly text: string;
}

@Component({
  selector: 'ro-pet-training-panel',
  imports: [TranslatePipe, RoButtonDirective, RoItemIconDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pet-training-panel.component.html',
  styleUrl: './pet-training-panel.component.css',
})
/** 提供各類寵物技能的等級、成本與可執行動作。 */
export class PetTrainingPanelComponent {
  readonly collection = input.required<PetCollection>();
  readonly kafra = input.required<number>();
  readonly changeRank = output<{ choice: PetTrainingChoice; delta: 1 | -1 }>();
  readonly resetRanks = output<void>();
  private readonly i18n = inject(TranslateService);
  private readonly assets = inject(AssetManifestService);
  protected readonly categories = CATEGORIES;
  protected readonly sectionKeys = SECTION_KEYS;
  protected readonly category = signal<(typeof CATEGORIES)[number]>('gather');
  protected readonly confirmReset = signal(false);
  protected readonly ranks = computed(() => this.collection().training ?? EMPTY_PET_TRAINING);
  protected readonly refund = computed(() => petTrainingRefund(this.ranks(), zenyToKafra));
  protected readonly cards = computed(() => {
    switch (this.category()) {
      case 'gather': return (['gather', 'leash', 'paws'] as const).map((id) => this.sharedCard(id));
      case 'preference': return (['crystal', 'gold'] as const).map((id) => this.sharedCard(id));
      case 'signature': return [
        this.sharedCard('instinct'),
        ...visiblePetDefinitions(this.collection()).map(({ id }) => {
          const choice = { pet: id };
          const offer = petTrainingOffer(this.ranks(), choice, zenyToKafra);
          const skill = petSignature(id, this.ranks());
          const args = {
            value: this.amount(skill.kind === PetSignatureKind.Damage ? skill.value : skill.value * 100),
            duration: skill.duration ?? 0,
            cooldown: skill.cooldown,
          };
          const owned = Object.hasOwn(this.collection().pets, id);
          return {
            choice, offer, title: skill.name, label: petkeeperNameKey(id, 'monster') ?? '', icon: skill.icon,
            description: this.i18n.t(EFFECT_KEYS[skill.kind], args),
            owned, hint: this.cardHint(offer, skill.name, owned),
          };
        }),
      ];
    }
  });

  /** 依目前語系格式化共用卡普拉點數 及技能數字。 */
  protected amount(n: number): string {
    return n.toLocaleString(formatLocale(this.i18n.locale()), { maximumFractionDigits: 2 });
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
    const offer = petTrainingOffer(this.ranks(), choice, zenyToKafra);
    const [title, description] = COMMON_KEYS[id];
    return {
      choice, offer, title, label: '', icon: COMMON_ICONS[id],
      description: this.i18n.t(description), owned: true,
      hint: this.cardHint(offer, title, true),
    };
  }

  /** 說明下一步。退階提示只列出目前仍依賴這項技能的項目。 */
  private cardHint(offer: PetTrainingOffer, title: string, owned: boolean): PetTrainingHint | null {
    const translate = this.i18n.t.bind(this.i18n);
    if (!owned) return { action: 'upgrade', text: translate('pet.training.needPet') };
    if (offer.blockedBy) {
      const name = translate(COMMON_KEYS[offer.blockedBy.id][0]);
      return { action: 'upgrade', text: translate(BLOCK_KEYS[offer.blockedBy.reason], { name }) };
    }
    if (offer.dependent) {
      const names = offer.dependents.map((choice) =>
        translate('shared' in choice ? COMMON_KEYS[choice.shared][0] : petSignature(choice.pet).name));
      const skills = new Intl.ListFormat(formatLocale(this.i18n.locale())).format(names);
      const rank = title === COMMON_KEYS.instinct[0] ? 1 : 0;
      return {
        action: 'refund',
        text: translate('pet.training.dependent', { skills, rank, name: translate(title) }),
      };
    }
    if (offer.price !== undefined && offer.price > this.kafra()) {
      return { action: 'upgrade', text: translate('pet.training.needKafra', { n: this.amount(offer.price - this.kafra()) }) };
    }
    return null;
  }
}
