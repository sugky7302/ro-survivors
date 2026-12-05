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
import type { CharacterLook, CharacterV1 } from '@entities/character';
import type { WornCosmetics } from '@entities/cosmetics';
import { AssetManifestService, getHairStyleIds } from '@shared/lib/assets';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import { isStylistLookAllowed, stylistDyes } from '../model/stylist';
import { CharacterPaperdollComponent } from './character-paperdoll.component';

@Component({
  selector: 'ro-stylist-form',
  imports: [CharacterPaperdollComponent, TranslatePipe, RoButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (draft(); as look) {
      <div class="create-body">
        <div class="preview">
          <ro-character-paperdoll
            [character]="previewCharacter()"
            [inventory]="inventory()"
            [worn]="worn()"
            [direction]="direction()"
          />
          <div class="btn-row">
            <button
              roButton
              size="small"
              type="button"
              [attr.aria-label]="'Girar' | translate"
              (click)="rotate(1)"
            >
              ⟲
            </button>
            <button
              roButton
              size="small"
              type="button"
              [attr.aria-label]="'Girar' | translate"
              (click)="rotate(-1)"
            >
              ⟳
            </button>
          </div>
        </div>
        <div class="form-col">
          <fieldset>
            <legend>{{ 'Peinado' | translate }}</legend>
            <div class="options">
              <button
                roButton
                size="small"
                type="button"
                [attr.aria-label]="'Anterior' | translate"
                (click)="stepHair(-1)"
              >
                ◀
              </button>
              <b>{{ look.hair }}</b>
              <button
                roButton
                size="small"
                type="button"
                [attr.aria-label]="'Siguiente' | translate"
                (click)="stepHair(1)"
              >
                ▶
              </button>
            </div>
          </fieldset>
          <fieldset>
            <legend>{{ 'Color de pelo' | translate }}</legend>
            <div class="options">
              @for (row of hairColors(); track row) {
                <button
                  roButton
                  size="small"
                  type="button"
                  [active]="look.hairColor === row"
                  [attr.aria-pressed]="look.hairColor === row"
                  [attr.aria-label]="'Color {n}' | translate: { n: row }"
                  (click)="draft.set({ ...look, hairColor: row })"
                >
                  {{ row }}
                </button>
              }
            </div>
          </fieldset>
          <fieldset>
            <legend>{{ 'Color de ropa' | translate }}</legend>
            <div class="options">
              @for (dye of dyes(); track dye.row) {
                <button
                  roButton
                  size="small"
                  type="button"
                  [active]="look.cloth === dye.row"
                  [attr.aria-pressed]="look.cloth === dye.row"
                  [attr.title]="dye.label | translate: { n: dye.row }"
                  (click)="draft.set({ ...look, cloth: dye.row })"
                >
                  @if (dye.color) {
                    <span class="swatch" [style.background]="dye.color" aria-hidden="true"></span>
                  }
                  {{ dye.label | translate: { n: dye.row } }}
                  @if (dye.locked) {
                    <span aria-hidden="true">🔒</span>
                  }
                </button>
              }
            </div>
          </fieldset>
          @if (!isAllowed() && dyes().length) {
            <p class="info-panel">
              {{
                (look.cloth === bloodSavageRow()
                  ? 'Se desbloquea al superar el piso {n} de la Endless Tower'
                  : 'Tinte especial: se consigue más adelante'
                ) | translate: { n: 50 }
              }}
            </p>
          }
        </div>
      </div>
      <div class="btn-row actions">
        <button roButton type="button" (click)="reset()">{{ 'Deshacer' | translate }}</button>
        <span class="spacer"></span>
        <button
          roButton
          variant="primary"
          type="button"
          [disabled]="!isAllowed() || !changed()"
          (click)="save(look)"
        >
          {{ 'Aplicar' | translate }}
        </button>
      </div>
    }
  `,
  styles: `
    .create-body {
      display: grid;
      grid-template-columns: minmax(135px, 176px) 1fr;
      gap: 12px;
    }
    .preview {
      display: grid;
      justify-items: center;
      align-content: start;
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
      border-radius: var(--radius-window);
    }
    .options {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
    }
    fieldset {
      padding: 0;
      border: none;
      margin: 0 0 10px;
      min-width: 0;
    }
    legend {
      font-weight: 800;
      margin-bottom: 4px;
    }
    .swatch {
      display: inline-block;
      width: 12px;
      height: 12px;
      border: 1px solid var(--ro-line);
      border-radius: 3px;
    }
    .actions {
      margin-top: 8px;
    }
    @media (max-width: 490px) {
      .create-body {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class StylistFormComponent {
  readonly character = input.required<CharacterV1>();
  readonly inventory = input<readonly GearInstance[]>([]);
  readonly worn = input<WornCosmetics>({});
  readonly unlocked = input<readonly (number | string)[]>([]);
  readonly bestTowerFloor = input(0);
  readonly applied = output<CharacterLook>();
  private readonly assets = inject(AssetManifestService);
  protected readonly draft = signal<CharacterLook | null>(null);
  protected readonly direction = signal(0);
  protected readonly previewCharacter = computed(() => ({
    ...this.character(),
    look: this.draft() ?? this.character().look,
  }));
  protected readonly dyes = computed(() => {
    const manifest = this.assets.manifest();
    return manifest
      ? stylistDyes(manifest, this.character(), this.unlocked(), this.bestTowerFloor())
      : [];
  });
  protected readonly bloodSavageRow = computed(
    () => this.dyes().find(({ label }) => label === 'Blood Savage')?.row,
  );
  protected readonly hairColors = computed(() => {
    const look = this.draft();
    if (!look) return [];
    const count = this.assets.manifest()?.characters.heads[look.gender]?.[look.hair]?.palettes ?? 1;
    return Array.from({ length: count }, (_, index) => index);
  });
  protected readonly isAllowed = computed(() => {
    const manifest = this.assets.manifest();
    const draft = this.draft();
    return (
      !!manifest &&
      !!draft &&
      isStylistLookAllowed(
        manifest,
        this.character(),
        draft,
        this.unlocked(),
        this.bestTowerFloor(),
      )
    );
  });
  protected readonly changed = computed(() => {
    const before = this.character().look;
    const next = this.draft();
    return (
      !!next &&
      (before.hair !== next.hair ||
        before.hairColor !== next.hairColor ||
        before.cloth !== next.cloth)
    );
  });

  constructor() {
    effect(() => this.draft.set({ ...this.character().look }));
    void this.assets.load().catch(() => undefined);
  }

  protected rotate(step: number): void {
    this.direction.update((value) => (value + step + 8) % 8);
  }

  protected stepHair(step: number): void {
    const look = this.draft();
    const manifest = this.assets.manifest();
    if (!manifest || !look) return;
    const choices = getHairStyleIds(manifest, look.gender);
    if (!choices.length) return;
    const hair = choices[(choices.indexOf(look.hair) + step + choices.length) % choices.length];
    const max = manifest.characters.heads[look.gender]?.[hair]?.palettes ?? 1;
    this.draft.set({ ...look, hair, hairColor: look.hairColor < max ? look.hairColor : 0 });
  }

  protected reset(): void {
    this.draft.set({ ...this.character().look });
  }
  protected save(look: CharacterLook): void {
    if (this.isAllowed() && this.changed()) this.applied.emit(look);
  }
}
