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
  normalizeAccountStash, ACHIEVEMENT_STORAGE_KEY, progressionDyes, type AchievementProgress,
  COSMETICS_STORAGE_KEY, parseCosmeticCollection, wornCosmetics,
} from '@game/inventory';
import { readAccountStash } from '@web/adapters/account-stash';
import { CHARACTER_STORAGE_KEY, type CharacterLook } from '@game/characters';
import { CharacterRepository } from '@web/adapters/character';
import { patchProgressValues, progressRevision, readProgressValue } from '@web/adapters/save-game';
import { bestClearedTowerFloor } from '@game/stages';
import { isStylistLookAllowed } from '@web/adapters/manage-cosmetics';
import { StylistFormComponent } from '@web/ui/manage-cosmetics';
import { AssetManifestService } from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';

/** 造型師視窗（#stylist / Estilista）：調整髮型、髮色與服裝顏色，對齊原作無外觀分頁。 */
@Component({
  selector: 'ro-cosmetics',
  imports: [RoWindowComponent, RoButtonDirective, TranslatePipe, StylistFormComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog [attr.aria-label]="'npc.names.stylist' | translate" (cancel)="close($event)">
      <ro-window class="stylist-window" [windowTitle]="'npc.names.stylist' | translate">
        @if (state().character; as character) {
          <ro-stylist-form
            #stylist
            [character]="character"
            [inventory]="state().stash.inventory"
            [worn]="worn(state().collection, character.id)"
            [unlocked]="state().dyes"
            [bestTowerFloor]="state().bestFloor"
            [appliedMessage]="message()"
            (draftEdited)="message.set('')"
            (applied)="saveLook($event)"
          />
        } @else {
          <p role="status">{{ 'npc.stylist.selectCharacter' | translate }}</p>
        }
        <div roWindowFooter class="btn-row pad">
          <button
            id="st-reset"
            roButton
            type="button"
            [disabled]="!stylist()?.changed()"
            (click)="stylist()?.reset()"
          >
            {{ 'npc.stylist.undo' | translate }}
          </button>
          <span class="spacer"></span>
          <button id="st-close" roButton type="button" (click)="close()">
            {{ 'global.close' | translate }}
          </button>
          <button
            id="st-ok"
            roButton
            variant="primary"
            type="button"
            [disabled]="!stylist()?.canApply()"
            (click)="stylist()?.apply()"
          >
            {{ 'npc.stylist.apply' | translate }}
          </button>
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
      width: min(600px, calc((100vw - 24px) / var(--ui)));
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
  readonly closed = output<void>();
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly characters = inject(CharacterRepository);
  private readonly assets = inject(AssetManifestService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly stylist = viewChild<StylistFormComponent>('stylist');
  protected readonly message = signal('');
  protected readonly worn = wornCosmetics;

  protected readonly state = computed(() => {
    progressRevision();
    try {
      return this.load();
    } catch {
      return {
        character: undefined,
        stash: normalizeAccountStash(),
        collection: parseCosmeticCollection(undefined),
        dyes: [],
        bestFloor: 0,
      };
    }
  });

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal?.();
    });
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
      this.message.set('npc.stylist.saved');
    } catch {
      this.message.set('global.saveChangesFailed');
    }
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.dialog().nativeElement.close();
    this.closed.emit();
  }

  /** 依帳號紀錄載入染色，也接受尚未補登獎勵的舊存檔。 */
  private load() {
    const roster = this.characters.read();
    const id = this.characterId() ?? this.characters.activeId();
    const character = id ? roster.find((entry) => entry.id === id) : undefined;
    const stash = readAccountStash(this.storage, roster);
    const collection = parseCosmeticCollection(
      readProgressValue(this.storage, COSMETICS_STORAGE_KEY),
    );
    const stored = readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as
      | Partial<AchievementProgress>
      | undefined;
    const bestFloor = bestClearedTowerFloor(roster);
    return {
      character,
      roster,
      stash,
      collection,
      bestFloor,
      dyes: progressionDyes(stored?.dyes, roster),
    };
  }
}
