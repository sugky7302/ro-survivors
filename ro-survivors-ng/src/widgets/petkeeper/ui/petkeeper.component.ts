import { translateItemAssetName } from '@entities/item';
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
  normalizeAccountStash,
  readAccountStash,
} from '@entities/account-stash';
import {
  ACHIEVEMENT_STORAGE_KEY,
  normalizeAchievements,
  type AchievementProgress,
} from '@entities/achievement';
import { CharacterRepository, normalizeCharacter } from '@entities/character';
import {
  buyPetAccessory,
  changePetTraining,
  EMPTY_PET_TRAINING,
  petTrainingRefund,
  type PetCollection,
  type PetTraining,
  type PetTrainingChoice,
  evolvePet,
  parsePetCollection,
  PET_ACCESSORY_MULTIPLIER,
  PET_ACCESSORY_PRICE,
  PET_EVOLUTION_KILLS,
  PET_INTIMACY_TIERS,
  PET_STORAGE_KEY,
  visiblePetDefinitions,
  type PetDefinition,
} from '@entities/pet';
import {
  patchProgressValues,
  progressRevision,
  readProgressValue,
  type ProgressKey,
} from '@entities/save-game';
import { petName, PetPreviewComponent } from '@features/manage-pets';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { RoButtonDirective, RoTabsComponent, RoWindowComponent } from '@shared/ui';
import { petkeeperNameKey } from '../model/petkeeper-name-key';
import { PetTrainingPanelComponent } from './pet-training-panel.component';

@Component({
  selector: 'ro-petkeeper',
  imports: [
    RoWindowComponent,
    RoTabsComponent,
    RoButtonDirective,
    TranslatePipe,
    PetPreviewComponent,
    PetTrainingPanelComponent,
  ],
  providers: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './petkeeper.component.html',
  styleUrl: './petkeeper.component.css',
})
export class PetKeeperComponent {
  readonly initialTab = input<'acc' | 'evo' | 'skills'>('acc');
  readonly closed = output<void>();
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly characters = inject(CharacterRepository);
  private readonly assets = inject(AssetManifestService);
  private readonly translate = inject(TranslatePipe);
  private readonly i18n = inject(TranslateService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly tab = signal<string>('acc');
  protected readonly message = signal('');
  /** 顯示名牌或帶有怪物語境的寵物名稱。 */
  protected name(id: string, context: 'name' | 'monster' = 'name'): string {
    const key = petkeeperNameKey(id, context);
    if (key) return this.i18n.t(key);
    const fallback = petName(id);
    return fallback.startsWith('monster.') ? this.i18n.t(fallback) : fallback;
  }
  protected readonly price = PET_ACCESSORY_PRICE;
  protected readonly tabs = computed(() => [
    { id: 'acc', label: this.translate.transform('pet.keeper.accessories') },
    { id: 'evo', label: this.translate.transform('pet.keeper.evolutions') },
    { id: 'skills', label: this.translate.transform('pet.training.title') },
  ]);
  protected readonly state = computed(() => {
    progressRevision();
    try {
      return this.load();
    } catch {
      return {
        stash: normalizeAccountStash(),
        collection: { pets: {} },
        kills: {},
        error: 'global.saveLoadFailed',
      };
    }
  });
  protected readonly accessories = computed(() => {
    const state = this.state();
    const rank = (entry: PetDefinition) => {
      const pet = state.collection.pets[entry.id];
      return !pet ? 3 : pet.acc ? 2 : pet.intimacy < PET_INTIMACY_TIERS[1].min ? 1 : 0;
    };
    return visiblePetDefinitions(state.collection)
      .filter(({ acc }) => !!acc)
      .sort((left, right) => rank(left) - rank(right));
  });
  protected readonly evolutions = computed(() =>
    visiblePetDefinitions(this.state().collection).filter(({ from }) => from),
  );

  constructor() {
    afterNextRender(() => {
      this.tab.set(this.initialTab());
      this.dialog().nativeElement.showModal?.();
    });
    void this.assets.load().catch(() => undefined);
  }

  protected item(id: number): string {
    const name = this.assets.manifest()?.items[id]?.name;
    return name ? translateItemAssetName(id, name, (key) => this.i18n.translate(key)) : String(id);
  }
  protected icon(id: number): string {
    const manifest = this.assets.manifest();
    return (
      (manifest && resolveManifestItemIconUrl(manifest, id, this.assets.base())) ??
      this.assets.resolveUrl(`items/${id}.png`)
    );
  }
  protected canBuy(id: string): boolean {
    const { collection, stash } = this.state();
    return buyPetAccessory(collection, id, stash.kafra).ok;
  }
  protected owned(id: string): boolean {
    return !!this.state().collection.pets[id];
  }
  protected accessoryLocked(id: string): boolean {
    const pet = this.state().collection.pets[id];
    return !pet || pet.intimacy < PET_INTIMACY_TIERS[1].min;
  }
  protected formatKafra(n: number): string {
    return this.translate.transform('npc.currency.kafraAmount', {
      n: n.toLocaleString(this.i18n.locale()),
    });
  }

  /** 依目前語系顯示帳號共用的 Zeny 餘額。 */
  protected formatZeny(n: number): string {
    return this.translate.transform('pet.training.zeny', { n: n.toLocaleString(this.i18n.locale()) });
  }

  /** 顯示目前寵物的配件購買條件或加成。 */
  protected accessoryHint(id: string): string {
    const pet = this.state().collection.pets[id];
    const name = this.name(id, 'monster');
    if (!pet) return this.translate.transform('pet.keeper.missingPet', { pet: name });
    if (pet.acc)
      return this.translate.transform('pet.keeper.accessoryWorn', { m: PET_ACCESSORY_MULTIPLIER });
    if (pet.intimacy < PET_INTIMACY_TIERS[1].min)
      return this.translate.transform('pet.keeper.needsCordial', {
        pet: name,
        n: pet.intimacy,
        min: PET_INTIMACY_TIERS[1].min,
      });
    return this.translate.transform('pet.keeper.accessoryBonus', { m: PET_ACCESSORY_MULTIPLIER });
  }

  protected canEvolve(id: string): boolean {
    const { collection, kills } = this.state();
    return evolvePet(collection, id, kills, 0).ok;
  }

  /** 將目前寵物的進化檢查結果轉成介面文字。 */
  protected evolutionHint(pet: PetDefinition): string {
    const { collection, kills } = this.state();
    const result = evolvePet(collection, pet.id, kills, 0);
    const parent = this.name(pet.from ?? '', 'monster');
    if (result.ok) return this.translate.transform('pet.keeper.readyToEvolve');
    switch (result.reason) {
      case 'already-owned':
        return this.translate.transform('pet.keeper.alreadyOwned');
      case 'missing-parent':
        return this.translate.transform('pet.keeper.missingPet', { pet: parent });
      case 'not-loyal':
        return this.translate.transform('pet.keeper.needsLoyal', { pet: parent });
      case 'not-enough-kills':
        return this.translate.transform('pet.keeper.killProgress', {
          m: this.name(pet.id, 'monster'),
          n: PET_EVOLUTION_KILLS,
          k: kills[pet.id] ?? 0,
        });
      default:
        return '';
    }
  }

  /** 購買並套用寵物配件，成功後一次保存寵物與帳戶資料。 */
  protected buy(pet: PetDefinition): void {
    try {
      const { collection, stash } = this.load();
      const result = buyPetAccessory(collection, pet.id, stash.kafra);
      if (!result.ok) return;
      patchProgressValues(
        this.storage,
        new Map<ProgressKey, unknown>([
          [PET_STORAGE_KEY, result.collection],
          [ACCOUNT_STASH_STORAGE_KEY, { ...stash, kafra: result.kafra }],
        ]),
      );
      this.message.set(
        this.translate.transform('pet.keeper.accessoryPurchased', {
          pet: this.name(pet.id, 'monster'),
          acc: this.item(pet.acc ?? 0),
        }),
      );
    } catch {
      this.message.set(this.translate.transform('global.saveChangesFailed'));
    }
  }

  /** 依帳戶的寵物與擊殺紀錄進化寵物，並保存結果。 */
  protected evolve(id: string): void {
    try {
      const { collection, kills } = this.load();
      const result = evolvePet(collection, id, kills, Date.now());
      if (!result.ok) return;
      patchProgressValues(this.storage, new Map([[PET_STORAGE_KEY, result.collection]]));
      this.message.set(
        this.translate.transform('pet.keeper.evolutionSuccess', {
          pet: this.name(id, 'monster'),
        }),
      );
    } catch {
      this.message.set(this.translate.transform('global.saveChangesFailed'));
    }
  }

  /** 修改等級前重讀帳號餘額。 */
  protected train(request: { choice: PetTrainingChoice; delta: 1 | -1 }): void {
    try {
      const { collection, stash } = this.load();
      const { choice, delta } = request;
      if ('pet' in choice && !Object.hasOwn(collection.pets, choice.pet)) return;
      const result = changePetTraining(collection.training ?? EMPTY_PET_TRAINING, stash.zeny ?? 0, choice, delta);
      if (result) this.saveTraining(collection, stash, result.training, result.zeny);
    } catch {
      this.message.set(this.i18n.translate('global.saveChangesFailed'));
    }
  }

  /** 重置所有寵物技能並退回本功能花費的 Zeny。 */
  protected resetTraining(): void {
    try {
      const { collection, stash } = this.load();
      const refund = petTrainingRefund(collection.training ?? EMPTY_PET_TRAINING);
      const zeny = (stash.zeny ?? 0) + refund;
      if (refund > 0 && Number.isSafeInteger(zeny)) this.saveTraining(collection, stash, EMPTY_PET_TRAINING, zeny);
    } catch {
      this.message.set(this.i18n.translate('global.saveChangesFailed'));
    }
  }

  /** 同一筆交易保存訓練等級及共用錢包。 */
  private saveTraining(collection: PetCollection, stash: ReturnType<typeof readAccountStash>, training: PetTraining, zeny: number): void {
    patchProgressValues(this.storage, new Map<ProgressKey, unknown>([
      [PET_STORAGE_KEY, { ...collection, training }],
      [ACCOUNT_STASH_STORAGE_KEY, { ...stash, zeny }],
    ]));
    this.message.set(this.i18n.translate('pet.training.saved'));
  }

  /** 關閉寵物管理員對話框。 */
  protected close(event?: Event): void {
    event?.preventDefault();
    this.dialog().nativeElement.close();
    this.closed.emit();
  }

  private load() {
    const characters = this.characters.read();
    const stash = readAccountStash(this.storage, characters);
    const saved = readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as
      Partial<AchievementProgress> | undefined;
    return {
      stash,
      collection: parsePetCollection(readProgressValue(this.storage, PET_STORAGE_KEY)),
      kills: normalizeAchievements(saved, characters.map(normalizeCharacter)).kills,
      error: '',
    };
  }
}
