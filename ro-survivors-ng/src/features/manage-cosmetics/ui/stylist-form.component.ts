import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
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
import {
  AssetManifestService,
  getHairStyleIds,
  personalCosmeticOptions,
  personalCosmeticPart,
  type PersonalCosmeticKind,
  type PalettePartRef,
} from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import { characterBodyKey } from '../model/paperdoll-appearance';
import { isStylistLookAllowed, stylistDyes, type DyeChoice } from '../model/stylist';
import { CharacterPaperdollComponent } from './character-paperdoll.component';
import { StylistSwatchComponent } from './stylist-swatch.component';

@Component({
  selector: 'ro-stylist-form',
  imports: [CharacterPaperdollComponent, StylistSwatchComponent, TranslatePipe, RoButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (draft(); as look) {
      <div class="create-body">
        <div class="preview-col">
          <div id="st-preview" class="preview-frame">
            <ro-character-paperdoll
              [character]="previewCharacter()"
              [inventory]="inventory()"
              [worn]="worn()"
              [direction]="direction()"
              [width]="200"
              [height]="230"
              pose="idle"
              [showShadow]="true"
            />
          </div>
          <div class="btn-row center">
            <button
              id="st-rot-l"
              roButton
              size="small"
              type="button"
              [attr.title]="'npc.stylist.rotate' | translate"
              [attr.aria-label]="'npc.stylist.rotate' | translate"
              (click)="rotate(1)"
            >
              ⟲
            </button>
            <button
              id="st-rot-r"
              roButton
              size="small"
              type="button"
              [attr.title]="'npc.stylist.rotate' | translate"
              [attr.aria-label]="'npc.stylist.rotate' | translate"
              (click)="rotate(-1)"
            >
              ⟳
            </button>
          </div>
        </div>
        <div class="form-col">
          @for (choice of personalChoices(); track choice.kind) {
            <div class="field">
              <label class="field-label" [for]="'st-personal-' + choice.kind">{{ choice.label | translate }}</label>
              <select #personalChoice [id]="'st-personal-' + choice.kind" [name]="choice.kind"
                class="personal-choice" [value]="look.personal?.[choice.kind] ?? ''"
                (change)="pickPersonal(choice.kind, personalChoice.value)">
                <option value="" [selected]="!look.personal?.[choice.kind]">{{ 'npc.stylist.defaultAppearance' | translate }}</option>
                @for (option of choice.options; track option.id) {
                  <option [value]="option.id" [selected]="look.personal?.[choice.kind] === option.id">{{ option.name }}</option>
                }
              </select>
            </div>
          }
          @if (!personalHairPart()) {
            <div class="field">
              <span class="field-label">{{ 'npc.stylist.hairstyle' | translate }}</span>
              <div class="stepper">
                <button
                  id="st-hair-prev"
                  roButton
                  size="small"
                  type="button"
                  [attr.aria-label]="'global.previous' | translate"
                  (click)="stepHair(-1)"
                >
                  ◀
                </button>
                <span id="st-hair">{{ hairPosition() }} / {{ hairTotal() }}</span>
                <button
                  id="st-hair-next"
                  roButton
                  size="small"
                  type="button"
                  [attr.aria-label]="'global.next' | translate"
                  (click)="stepHair(1)"
                >
                  ▶
                </button>
              </div>
            </div>
          }
          <div class="field">
            <span class="field-label">{{ 'npc.stylist.hairColor' | translate }}</span>
            <div id="st-haircolors" class="swatches">
              @for (row of hairColors(); track row) {
                <button
                  roButton
                  type="button"
                  class="swatch"
                  [active]="displayHairColor() === row"
                  [attr.aria-pressed]="displayHairColor() === row"
                  [attr.title]="hairColorLabel(row)"
                  [attr.aria-label]="hairColorLabel(row)"
                  (click)="pickHairColor(row)"
                >
                  <ro-stylist-swatch [part]="headPart()" [row]="row" />
                </button>
              }
            </div>
          </div>
          @if (!personalOutfitPart()) {
            <div class="field">
              <span class="field-label">{{ 'npc.stylist.clothesColor' | translate }}</span>
              <div id="st-clothcolors" class="swatches">
                @for (dye of dyes(); track dye.row) {
                  <button
                    roButton
                    type="button"
                    class="swatch"
                    [class.locked]="dye.locked"
                    [active]="look.cloth === dye.row"
                    [attr.aria-pressed]="look.cloth === dye.row"
                    [attr.title]="dyeTitle(dye)"
                    [attr.aria-label]="dyeTitle(dye)"
                    (click)="pickClothColor(dye.row)"
                  >
                    <ro-stylist-swatch [part]="bodyPart()" [row]="dye.row" />
                    @if (dye.locked) {
                      <i class="swatch-lock" aria-hidden="true">🔒</i>
                    }
                  </button>
                }
              </div>
            </div>
          }
          <div id="st-note" class="info-panel" role="status">
            @if (selectedLockedDye(); as locked) {
              🔒 <b>{{ dyeName(locked) }}</b
              >: {{ dyeLockReason(locked) }}.
              <span class="muted">{{
                'npc.stylist.lockedPreview' | translate
              }}</span>
            } @else if (statusText()) {
              <b>{{ statusText() | translate }}</b>
            } @else {
              <span class="muted">{{
                'npc.stylist.appearanceHint'
                  | translate
              }}</span>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .personal-choice {
      inline-size: 100%;
      min-block-size: 42px;
      padding: 4px 8px;
      font: inherit;
      color: var(--ro-text);
      background: var(--ro-surface);
      border: 1px solid var(--ro-border);
      border-radius: 8px;
    }

    .create-body {
      display: flex;
      gap: 14px;
      overflow: auto;
    }
    .preview-col {
      width: 214px;
      flex: none;
    }
    .preview-frame {
      width: 200px;
      height: 230px;
      margin: 0 auto;
      border: 1px solid var(--ro-line);
      border-radius: 12px;
      overflow: hidden;
      background:
        radial-gradient(ellipse 30% 6% at 50% 90%, rgba(29, 45, 87, 0.3), transparent),
        radial-gradient(ellipse at 50% 85%, light-dark(#f1f6ff, var(--ro-surface)), light-dark(#c6d7f5, var(--ro-selected)), #8fa8de);
      box-shadow: inset 0 0 18px rgba(0, 0, 0, 0.2);
    }
    .form-col {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .field {
      display: flex;
      flex-direction: column;
    }
    .field-label {
      font-weight: 800;
      color: var(--ro-blue-3);
    }
    .stepper {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-top: 4px;
      font-weight: 700;
      color: var(--ro-text);
    }
    .stepper span {
      min-width: 64px;
      text-align: center;
    }
    .swatches {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 4px;
    }
    .swatch {
      position: relative;
      width: 36px;
      height: 36px;
      padding: 0;
      margin: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .swatch-lock {
      position: absolute;
      right: 1px;
      bottom: 0;
      font-size: var(--fs-xs);
      font-style: normal;
      line-height: 1;
    }
    #st-note {
      margin-top: 4px;
    }
    @media (max-width: 600px) {
      .create-body {
        flex-direction: column;
      }
      .preview-col {
        width: 100%;
      }
    }
    @media (max-height: 500px) {
      .preview-col {
        width: 160px;
      }
      .preview-frame {
        width: 150px;
        height: 172px;
      }
    }
  `,
})
/** 以草稿預覽原有配色和選用的個人造型。 */
export class StylistFormComponent {
  readonly character = input.required<CharacterV1>();
  readonly inventory = input<readonly GearInstance[]>([]);
  readonly worn = input<WornCosmetics>({});
  readonly unlocked = input<readonly (number | string)[]>([]);
  readonly bestTowerFloor = input(0);
  readonly appliedMessage = input('');
  readonly applied = output<CharacterLook>();
  readonly draftEdited = output<void>();

  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  protected readonly draft = signal<CharacterLook | null>(null);
  protected readonly direction = signal(0);
  protected readonly localEdited = signal(false);

  protected readonly previewCharacter = computed(() => ({
    ...this.character(),
    look: this.draft() ?? this.character().look,
  }));
  protected readonly hairIds = computed(() => {
    const manifest = this.assets.manifest();
    const look = this.draft();
    if (!manifest || !look) return [];
    return getHairStyleIds(manifest, look.gender);
  });
  protected readonly hairPosition = computed(() => {
    const look = this.draft();
    const ids = this.hairIds();
    if (!look || !ids.length) return look?.hair ?? 1;
    const idx = ids.indexOf(look.hair);
    return idx >= 0 ? idx + 1 : 1;
  });
  protected readonly hairTotal = computed(() => this.hairIds().length || 1);
  private readonly bodyKey = computed(() => {
    const preferred = characterBodyKey(this.character());
    return this.assets.manifest()?.characters.bodies[preferred]?.[this.character().look.gender] ? preferred : 'swordsman';
  });

  protected readonly personalChoices = computed(() => {
    const manifest = this.assets.manifest();
    const gender = this.draft()?.gender;
    if (!manifest || !gender) return [];
    const kinds: readonly PersonalCosmeticKind[] = ['outfit', 'hair', 'headwear', 'robe'];
    return kinds
      .map((kind) => ({ kind, label: `npc.stylist.personal.${kind}`,
        options: personalCosmeticOptions(manifest, kind, gender, this.bodyKey()) }))
      .filter(({ options }) => options.length > 0);
  });

  protected readonly personalHairPart = computed(() => this.selectedPersonalPart('hair'));
  protected readonly personalOutfitPart = computed(() => this.selectedPersonalPart('outfit'));
  protected readonly displayHairColor = computed(() => this.personalHairPart()
    ? this.draft()?.personal?.hairColor ?? 0 : this.draft()?.hairColor ?? 0);

  /** 查找可用於目前職業及體型的草稿部件。 */
  private selectedPersonalPart(kind: PersonalCosmeticKind): PalettePartRef | undefined {
    const manifest = this.assets.manifest();
    const draft = this.draft();
    return manifest && draft
      ? personalCosmeticPart(manifest, kind, draft.gender, this.bodyKey(), draft.personal?.[kind])
      : undefined;
  }

  protected readonly headPart = computed<PalettePartRef | undefined>(() => {
    const look = this.draft();
    if (!look) return undefined;
    return this.personalHairPart() ?? this.assets.manifest()?.characters.heads[look.gender]?.[look.hair];
  });
  protected readonly bodyPart = computed<PalettePartRef | undefined>(() => {
    const look = this.draft();
    if (!look) return undefined;
    return this.assets.manifest()?.characters.bodies[characterBodyKey(this.character())]?.[
      look.gender
    ];
  });
  protected readonly dyes = computed(() => {
    const manifest = this.assets.manifest();
    return manifest
      ? stylistDyes(manifest, this.character(), this.unlocked(), this.bestTowerFloor())
      : [];
  });
  protected readonly selectedLockedDye = computed(() => {
    const cloth = this.draft()?.cloth;
    if (cloth === undefined) return undefined;
    return this.dyes().find((dye) => dye.row === cloth && dye.locked);
  });
  protected readonly hairColors = computed(() => {
    const count = this.headPart()?.palettes ?? 1;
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
  readonly changed = computed(() => {
    const next = this.draft();
    if (!next) return false;
    const before = this.character().look;
    return (
      before.hair !== next.hair ||
      before.hairColor !== next.hairColor ||
      before.cloth !== next.cloth ||
      before.personal?.hair !== next.personal?.hair ||
      before.personal?.hairColor !== next.personal?.hairColor ||
      before.personal?.outfit !== next.personal?.outfit ||
      before.personal?.headwear !== next.personal?.headwear ||
      before.personal?.robe !== next.personal?.robe
    );
  });
  readonly canApply = computed(() => this.changed() && this.isAllowed());
  protected readonly statusText = computed(() => (this.localEdited() ? '' : this.appliedMessage()));

  constructor() {
    effect(() => {
      this.draft.set({ ...this.character().look });
      this.localEdited.set(false);
    });
    void this.assets.load().catch(() => undefined);
  }

  @HostListener('window:keydown', ['$event'])
  /** 選單的方向鍵交給原生控制項。 */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.target instanceof HTMLSelectElement) return;
    if (event.key === 'ArrowLeft') this.rotate(1);
    else if (event.key === 'ArrowRight') this.rotate(-1);
  }

  rotate(step: number): void {
    this.direction.update((value) => (value + step + 8) % 8);
  }

  protected stepHair(step: number): void {
    const look = this.draft();
    const manifest = this.assets.manifest();
    const choices = this.hairIds();
    if (!manifest || !look || !choices.length) return;
    const hair = choices[(choices.indexOf(look.hair) + step + choices.length) % choices.length];
    const max = manifest.characters.heads[look.gender]?.[hair]?.palettes ?? 1;
    this.draft.set({ ...look, hair, hairColor: look.hairColor < max ? look.hairColor : 0 });
    this.markEdited();
  }

  /** 切換本機外觀草稿。切換髮型時重設個人的髮色列。 */
  protected pickPersonal(kind: PersonalCosmeticKind, id: string): void {
    const look = this.draft();
    if (!look) return;
    const personal = { ...look.personal };
    if (id) personal[kind] = id;
    else delete personal[kind];
    if (kind === 'hair') delete personal.hairColor;
    this.draft.set({ ...look, personal: Object.keys(personal).length ? personal : undefined });
    this.markEdited();
  }

  /** 分開保存基本髮色與個人髮型所用的髮色。 */
  protected pickHairColor(row: number): void {
    const look = this.draft();
    if (!look) return;
    this.draft.set(this.personalHairPart()
      ? { ...look, personal: { ...look.personal, hairColor: row } }
      : { ...look, hairColor: row });
    this.markEdited();
  }

  protected pickClothColor(row: number): void {
    const look = this.draft();
    if (!look) return;
    this.draft.set({ ...look, cloth: row });
    this.markEdited();
  }

  protected hairColorLabel(row: number): string {
    return row === 0
      ? this.i18n.translate('npc.stylist.original')
      : this.i18n.translate('npc.stylist.color', { n: row });
  }

  /** 顯示預設顏色或素材清單中的染色名稱。 */
  protected dyeName(dye: DyeChoice): string {
    return dye.labelKey ? this.i18n.t(dye.labelKey, { n: dye.row }) : dye.label;
  }

  protected dyeLockReason(dye: DyeChoice): string {
    if (!dye.lockReasonKey) return '';
    return this.i18n.translate(dye.lockReasonKey, dye.lockReasonArgs);
  }

  protected dyeTitle(dye: DyeChoice): string {
    const name = this.dyeName(dye);
    return dye.locked ? `${name} — ${this.dyeLockReason(dye)}` : name;
  }

  reset(): void {
    this.draft.set({ ...this.character().look });
    this.markEdited();
  }

  apply(): void {
    const look = this.draft();
    if (look && this.canApply()) {
      this.localEdited.set(false);
      this.applied.emit(look);
    }
  }

  private markEdited(): void {
    this.localEdited.set(true);
    this.draftEdited.emit();
  }
}
