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
import { normalizeAccountStash, readAccountStash } from '@entities/account-stash';
import {
  ACHIEVEMENT_STORAGE_KEY,
  normalizeAchievements,
  type AchievementProgress,
} from '@entities/achievement';
import {
  CHARACTER_STORAGE_KEY,
  CharacterRepository,
  normalizeCharacter,
  type CharacterLook,
} from '@entities/character';
import {
  COSMETICS_STORAGE_KEY,
  parseCosmeticCollection,
  wornCosmetics,
  type CosmeticCollection,
} from '@entities/cosmetics';
import { patchProgressValues, progressRevision, readProgressValue } from '@entities/save-game';
import {
  CosmeticWardrobeComponent,
  isStylistLookAllowed,
  StylistFormComponent,
} from '@features/manage-cosmetics';
import { AssetManifestService } from '@shared/lib/assets';
import { TranslatePipe } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { RoButtonDirective, RoTabsComponent, RoWindowComponent } from '@shared/ui';

@Component({
  selector: 'ro-cosmetics',
  imports: [
    RoWindowComponent,
    RoButtonDirective,
    RoTabsComponent,
    TranslatePipe,
    CosmeticWardrobeComponent,
    StylistFormComponent,
  ],
  providers: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog [attr.aria-label]="'Estilista' | translate" (cancel)="close($event)">
      <ro-window [windowTitle]="'Estilista' | translate">
        @if (state().character; as character) {
          <ro-tabs [tabs]="tabs()" [(activeId)]="tab" [ariaLabel]="'Estilista' | translate" />
          @if (tab() === 'wardrobe') {
            <ro-cosmetic-wardrobe
              [character]="character"
              [inventory]="state().stash.inventory"
              [collection]="state().collection"
              [kills]="state().achievements.kills"
              (wear)="saveWorn($event)"
            />
          } @else {
            <ro-stylist-form
              [character]="character"
              [inventory]="state().stash.inventory"
              [worn]="worn(state().collection, character.id)"
              [unlocked]="state().dyes"
              [bestTowerFloor]="state().bestFloor"
              (applied)="saveLook($event)"
            />
          }
        } @else {
          <p role="status">{{ 'Selecciona un personaje' | translate }}</p>
        }
        @if (message()) {
          <p role="status" class="info-panel">{{ message() | translate }}</p>
        }
        <div roWindowFooter class="btn-row pad">
          <span class="spacer"></span
          ><button roButton type="button" (click)="close()">{{ 'Cerrar' | translate }}</button>
        </div>
      </ro-window>
    </dialog>
  `,
  styles: `
    dialog {
      padding: 0;
      border: 0;
      color: var(--ro-text);
      background: transparent;
      zoom: var(--ui);
      width: min(640px, calc((100vw - 24px) / var(--ui)));
    }
    dialog::backdrop {
      background: rgb(15 20 40 / 0.56);
    }
    ro-window {
      max-height: min(710px, calc(94dvh / var(--ui)));
    }
  `,
})
export class CosmeticsComponent {
  readonly characterId = input<string | null>(null);
  readonly initialTab = input<'stylist' | 'wardrobe'>('stylist');
  readonly closed = output<void>();
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly characters = inject(CharacterRepository);
  private readonly translate = inject(TranslatePipe);
  private readonly assets = inject(AssetManifestService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly tab = signal('stylist');
  protected readonly message = signal('');
  protected readonly worn = wornCosmetics;
  protected readonly tabs = computed(() => [
    { id: 'stylist', label: this.translate.transform('Estilista') },
    { id: 'wardrobe', label: this.translate.transform('Cosméticos') },
  ]);
  protected readonly state = computed(() => {
    progressRevision();
    try {
      return this.load();
    } catch {
      return {
        character: undefined,
        stash: normalizeAccountStash(),
        achievements: normalizeAchievements(),
        collection: parseCosmeticCollection(undefined),
        dyes: [],
        bestFloor: 0,
      };
    }
  });

  constructor() {
    afterNextRender(() => {
      this.tab.set(this.initialTab());
      this.dialog().nativeElement.showModal();
    });
  }

  protected saveWorn(proposed: CosmeticCollection): void {
    try {
      const { character, collection } = this.load();
      if (!character) return;
      const selection = wornCosmetics({ ...collection, worn: proposed.worn }, character.id);
      const worn = { ...collection.worn };
      if (Object.keys(selection).length) worn[character.id] = selection;
      else delete worn[character.id];
      patchProgressValues(
        this.storage,
        new Map([[COSMETICS_STORAGE_KEY, { ...collection, worn }]]),
      );
      this.message.set('');
    } catch {
      this.message.set('No se pudieron guardar los cambios.');
    }
  }

  protected saveLook(look: CharacterLook): void {
    try {
      const { character, roster, dyes, bestFloor } = this.load();
      const manifest = this.assets.manifest();
      if (
        !character ||
        !manifest ||
        !isStylistLookAllowed(manifest, character, look, dyes, bestFloor)
      )
        return;
      patchProgressValues(
        this.storage,
        new Map([
          [
            CHARACTER_STORAGE_KEY,
            roster.map((entry) => (entry.id === character.id ? { ...entry, look } : entry)),
          ],
        ]),
      );
      this.message.set('');
    } catch {
      this.message.set('No se pudieron guardar los cambios.');
    }
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.dialog().nativeElement.close();
    this.closed.emit();
  }

  private load() {
    const roster = this.characters.read();
    const id = this.characterId() ?? this.characters.activeId();
    const character = id ? roster.find((entry) => entry.id === id) : undefined;
    const stash = readAccountStash(this.storage, roster);
    const collection = parseCosmeticCollection(
      readProgressValue(this.storage, COSMETICS_STORAGE_KEY),
    );
    const stored = readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as
      Partial<AchievementProgress> | undefined;
    const bestFloor = Math.max(
      0,
      ...roster
        .filter((entry) => entry.id !== 'dev')
        .map((entry) => {
          const tower = entry['endless'];
          return tower &&
            typeof tower === 'object' &&
            'best' in tower &&
            typeof tower.best === 'number'
            ? tower.best
            : 0;
        }),
    );
    return {
      character,
      roster,
      stash,
      collection,
      bestFloor,
      dyes: Array.isArray(stored?.dyes) ? stored.dyes : [],
      achievements: normalizeAchievements(stored, roster.map(normalizeCharacter)),
    };
  }
}
