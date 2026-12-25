import { translateItemAssetName } from '@web/ui/item';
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
  ACCOUNT_STASH_STORAGE_KEY, normalizeAccountStash, zenyToKafra, ACHIEVEMENT_STORAGE_KEY,
  normalizeAchievements, type AchievementProgress, buyPetAccessory, changePetTraining,
  EMPTY_PET_TRAINING, petTrainingRefund, type PetCollection, type PetTraining, type PetTrainingChoice,
  evolvePet, parsePetCollection, PET_ACCESSORY_MULTIPLIER, PET_ACCESSORY_PRICE, PET_EVOLUTION_KILLS,
  PET_EVOLUTION_KILL_EXEMPT_ID, PET_INITIAL_INTIMACY, PET_INTIMACY_TIERS, PET_MAX_INTIMACY, PET_STORAGE_KEY,
  petIntimacyTier, petSpriteId, visiblePetDefinitions, type PetDefinition,
} from '@game/inventory';
import { readAccountStash } from '@web/adapters/account-stash';
import { CharacterRepository } from '@web/adapters/character';
import { normalizeCharacter } from '@game/characters';
import type { ProgressKey } from '@game';
import { patchProgressValues, progressRevision, readProgressValue } from '@web/adapters/save-game';
import { petName, PetPreviewComponent } from '@web/ui/manage-pets';
import { AssetManifestService, resolveManifestItemIconUrl } from '@web/adapters/assets';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoButtonDirective, RoTabsComponent, RoWindowComponent } from '@web/ui/controls';
import { petkeeperNameKey } from '../model/petkeeper-name-key';
import { PetTrainingPanelComponent } from './pet-training-panel.component';

const skillsTab = 'skills';
const allPetsFilter = 'all';

/** 在廣場查閱寵物培育條件並交易。攜帶選擇由角色視窗管理。 */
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

  protected readonly tab = signal('care');
  protected readonly filter = signal('all');
  protected readonly actionableFirst = signal(false);
  private readonly selectedId = signal('');
  protected readonly accessoryMin = PET_INTIMACY_TIERS[1].min;
  protected readonly evolutionMin = PET_INTIMACY_TIERS[2].min;
  protected readonly evolutionKills = PET_EVOLUTION_KILLS;
  protected readonly killExemptId = PET_EVOLUTION_KILL_EXEMPT_ID;
  protected readonly maxIntimacy = PET_MAX_INTIMACY;
  protected readonly initialIntimacy = PET_INITIAL_INTIMACY;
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
    { id: 'care', label: this.i18n.t('pet.keeper.care') },
    { id: 'skills', label: this.i18n.t('pet.keeper.skills') },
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
  protected readonly pets = computed(() => visiblePetDefinitions(this.state().collection));
  protected readonly hasPets = computed(() => Object.keys(this.state().collection.pets).length > 0);
  protected readonly roster = computed(() => {
    const filter = this.filter();
    const list = this.pets().filter(({ id }) => filter === 'all' || this.owned(id) === (filter === 'owned'));
    if (this.actionableFirst()) {
      const actionable = new Set(list.filter((pet) => this.canBuy(pet.id) || this.readyEvolution(pet)).map(({ id }) => id));
      list.sort((a, b) => Number(actionable.has(b.id)) - Number(actionable.has(a.id)));
    }
    return list;
  });
  protected readonly selected = computed(() => {
    const list = this.roster();
    return list.find(({ id }) => id === this.selectedId()) ?? list.find(({ id }) => this.owned(id)) ?? list[0];
  });
  protected readonly evolutions = computed(() => {
    const id = this.selected()?.id;
    return this.pets().filter((pet) => pet.from && (pet.from === id || pet.id === id));
  });

  /** 開啟原生模態視窗，並沿用技能及進化入口的選取意圖。 */
  constructor() {
    afterNextRender(() => {
      if (this.initialTab() === 'skills') this.tab.set(skillsTab);
      if (this.initialTab() === 'evo') {
        const target = this.pets().find((pet) => pet.from && this.canEvolve(pet.id))
          ?? this.pets().find((pet) => pet.from);
        if (target?.from) this.selectedId.set(target.from);
      }
      this.dialog().nativeElement.showModal?.();
    });
    void this.assets.load().catch(() => undefined);
  }

  /** 讓桌面與手機共用目前的選取，切到篩選之外的寵物時回到全部。 */
  protected selectPet(id: string): void {
    if (!this.roster().some((pet) => pet.id === id)) this.filter.set(allPetsFilter);
    this.selectedId.set(id);
  }

  /** 保留目前寵物。條件排除該寵物時，改用篩選結果中的預設項目。 */
  protected changeFilter(filter: string): void {
    this.selectedId.set(this.selected()?.id ?? '');
    this.filter.set(filter);
  }

  /** 使用目前已穿戴的造型，並顯示尚未取得的可見寵物。 */
  protected sprite(id: string): string {
    return petSpriteId(this.state().collection, id) ?? id + '_pet';
  }

  /** 回傳目前收藏的親密度。未取得時呈現門檻起點。 */
  protected intimacy(id: string): number {
    return this.state().collection.pets[id]?.intimacy ?? 0;
  }

  /** 依實際親密度取用共用的階段名稱。 */
  protected tier(id: string): string {
    return this.i18n.t('pet.intimacy.' + petIntimacyTier(this.intimacy(id)).quality);
  }

  /** 以目前語系格式化門檻、進度或餘額。 */
  protected amount(n: number): string {
    return n.toLocaleString(this.i18n.locale());
  }

  /** 同一列可從進化來源或尚未取得的目標辨識可執行的進化。 */
  protected readyEvolution(pet: PetDefinition): boolean {
    return this.pets().some((target) => (target.id === pet.id || target.from === pet.id) && this.canEvolve(target.id));
  }

  /** 顯示完成所有必要條件的比例，採用尚未達標的最低進度。 */
  protected evolutionProgress(pet: PetDefinition): number {
    if (this.owned(pet.id) || this.canEvolve(pet.id)) return 100;
    if (!pet.from || !this.owned(pet.from)) return 0;
    const intimacy = this.intimacy(pet.from) / this.evolutionMin;
    const kills = pet.id === this.killExemptId ? 1 : this.killCount(pet.id) / this.evolutionKills;
    return Math.floor(Math.min(intimacy, kills, 1) * 100);
  }

  /** 回傳帳號累計擊殺數，供進化需求與進度共用。 */
  protected killCount(id: string): number {
    return this.state().kills[id] ?? 0;
  }

  /** 以資產清單的翻譯名稱呈現寵物配件。 */
  protected item(id: number): string {
    const name = this.assets.manifest()?.items[id]?.name;
    return name ? translateItemAssetName(id, name, (key) => this.i18n.translate(key)) : String(id);
  }
  /** 解析配件圖示，允許使用舊版的數字檔名。 */
  protected icon(id: number): string {
    const manifest = this.assets.manifest();
    return (
      (manifest && resolveManifestItemIconUrl(manifest, id, this.assets.base())) ??
      this.assets.resolveUrl(`items/${id}.png`)
    );
  }
  /** 依即時收藏與點數檢查購買資格。 */
  protected canBuy(id: string): boolean {
    const { collection, stash } = this.state();
    return buyPetAccessory(collection, id, stash.kafra).ok;
  }
  /** 判斷該寵物是否已加入帳號收藏。 */
  protected owned(id: string): boolean {
    return !!this.state().collection.pets[id];
  }
  /** 尚未持有或親密度不足時，配件交易尚未開放。 */
  protected accessoryLocked(id: string): boolean {
    const pet = this.state().collection.pets[id];
    return !pet || pet.intimacy < PET_INTIMACY_TIERS[1].min;
  }
  /** 依目前語系顯示帳號共用的卡普拉點數。 */
  protected formatKafra(n: number): string {
    return this.translate.transform('npc.currency.kafraAmount', {
      n: this.amount(n),
    });
  }

  /** 顯示目前寵物的配件購買條件或加成。 */
  protected accessoryHint(id: string): string {
    const pet = this.state().collection.pets[id];
    const name = this.name(id, 'monster');
    if (!pet) return this.translate.transform('pet.keeper.missingPet', { pet: name });
    if (pet.acc)
      return this.translate.transform('pet.keeper.accessoryWorn', { m: PET_ACCESSORY_MULTIPLIER });
    if (pet.intimacy < this.accessoryMin)
      return this.translate.transform('pet.keeper.needsCordial', {
        pet: name,
        n: pet.intimacy,
        min: this.accessoryMin,
      });
    return this.translate.transform('pet.keeper.accessoryBonus', { m: PET_ACCESSORY_MULTIPLIER });
  }

  /** 依收藏與共用擊殺記錄檢查進化資格。 */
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
    this.selectPet(pet.id);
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
    const selection = this.selected();
    if (selection) this.selectPet(selection.id);
    try {
      const { collection, kills } = this.load();
      const result = evolvePet(collection, id, kills, Date.now());
      if (!result.ok) return;
      patchProgressValues(this.storage, new Map([[PET_STORAGE_KEY, result.collection]]));
      // 進化後目標會離開「未取得」篩選，保留目前詳情與焦點。
      if (this.filter() === 'missing' && selection?.id === id) this.filter.set(allPetsFilter);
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
      const result = changePetTraining(collection.training ?? EMPTY_PET_TRAINING, stash.kafra, choice, delta, zenyToKafra);
      if (result) this.saveTraining(collection, stash, result.training, result.balance);
    } catch {
      this.message.set(this.i18n.translate('global.saveChangesFailed'));
    }
  }

  /** 重置所有寵物技能並退回本功能花費的卡普拉點數。 */
  protected resetTraining(): void {
    try {
      const { collection, stash } = this.load();
      const refund = petTrainingRefund(collection.training ?? EMPTY_PET_TRAINING, zenyToKafra);
      const kafra = (stash.kafra) + refund;
      if (refund > 0 && Number.isSafeInteger(kafra)) this.saveTraining(collection, stash, EMPTY_PET_TRAINING, kafra);
    } catch {
      this.message.set(this.i18n.translate('global.saveChangesFailed'));
    }
  }

  /** 同一筆交易保存訓練等級及共用錢包。 */
  private saveTraining(collection: PetCollection, stash: ReturnType<typeof readAccountStash>, training: PetTraining, kafra: number): void {
    patchProgressValues(this.storage, new Map<ProgressKey, unknown>([
      [PET_STORAGE_KEY, { ...collection, training }],
      [ACCOUNT_STASH_STORAGE_KEY, { ...stash, kafra }],
    ]));
    this.message.set(this.i18n.translate('pet.training.saved'));
  }

  /** 關閉寵物管理員對話框。 */
  protected close(event?: Event): void {
    event?.preventDefault();
    this.dialog().nativeElement.close();
    this.closed.emit();
  }

  /** 讀取目前收藏、共用錢包與跨角色擊殺紀錄。讀取錯誤由呼叫端處理。 */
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
