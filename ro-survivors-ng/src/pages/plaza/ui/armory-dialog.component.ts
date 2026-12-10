/**
 * 廣場武器商對話視窗（Armero，對應原作 main-B5fPZH1M.js `VU(a)`）。
 * 提供目前角色以 60 卡普拉點數補購自身可裝備的新手武器。
 */

import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import type { AccountStash } from '@entities/account-stash';
import type { Character } from '@entities/character';
import { formatItemDisplayName } from '@entities/item';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import {
  ARMORY_WEAPON_PRICE,
  buyArmoryStarterWeapon,
  countOwnedStarterWeapon,
  listArmoryWeaponsForCharacter,
} from '../model/armory.rules';

export interface ArmoryPurchaseEvent {
  readonly stash: AccountStash;
  readonly itemId: number;
}

@Component({
  selector: 'ro-armory-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, TranslatePipe],
  template: `
    <ro-window
      class="armory-window"
      [windowTitle]="'npc.names.armory' | translate"
      [closable]="true"
      [closeLabel]="'global.close' | translate"
      (closed)="closed.emit()"
    >
      <div class="armory-body">
        @if (weapons().length > 0) {
          <p class="armory-intro">
            {{
              'npc.armory.replacementOffer'
                | translate: { who: character().name, price: formattedPrice() }
            }}
          </p>

          <div class="armory-list">
            @for (weapon of weapons(); track weapon.id) {
              <div class="armory-row" [attr.data-weapon-id]="weapon.id">
                <img class="armory-icon" [src]="itemIcon(weapon.id)" alt="" />
                <div class="armory-info">
                  <b>{{ weaponName(weapon.id) }}</b>
                  <small>{{ 'npc.armory.startingWeapon' | translate }}</small>
                </div>
                <span class="armory-qty">
                  {{ 'npc.inventory.ownedAmount' | translate: { n: ownedCount(weapon.id) } }}
                </span>
                <button
                  roButton
                  type="button"
                  class="armory-buy-btn"
                  [disabled]="stash().kafra < price"
                  (click)="buy(weapon.id)"
                >
                  {{ price }} {{ 'npc.currency.kafra' | translate }}
                </button>
              </div>
            }
          </div>
        } @else {
          <p class="armory-intro">
            {{ 'npc.armory.noCompatibleWeapon' | translate: { who: character().name } }}
          </p>
        }

        @if (lastPurchasedItemId(); as boughtId) {
          <p class="armory-feedback" role="status">
            {{
              'npc.armory.purchaseSuccess'
                | translate: { what: weaponName(boughtId), price: formattedPrice(), who: character().name }
            }}
          </p>
        }

        <div class="armory-footer">
          <span class="armory-kafra">{{ stash().kafra }} {{ 'npc.currency.kafra' | translate }}</span>
          <button roButton type="button" (click)="closed.emit()">
            {{ 'global.close' | translate }}
          </button>
        </div>
      </div>
    </ro-window>
  `,
  styles: [
    `
      .armory-window {
        display: block;
        width: min(560px, 92vw);
      }
      .armory-body {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .armory-intro {
        margin: 0;
        line-height: 1.5;
      }
      .armory-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .armory-row {
        display: grid;
        grid-template-columns: 36px 1fr auto auto;
        align-items: center;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 6px;
        background: rgb(0 0 0 / 18%);
        border: 1px solid light-dark(rgb(255 255 255 / 10%), color-mix(in srgb, var(--ro-line) 10%, transparent));
      }
      .armory-icon {
        width: 32px;
        height: 32px;
        object-fit: contain;
        image-rendering: pixelated;
      }
      .armory-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .armory-info small {
        opacity: 0.72;
        font-size: 0.8rem;
      }
      .armory-qty {
        font-size: 0.85rem;
        opacity: 0.82;
        white-space: nowrap;
      }
      .armory-feedback {
        margin: 0;
        padding: 8px 10px;
        border-radius: 6px;
        background: rgb(72 150 96 / 20%);
        border: 1px solid light-dark(rgb(120 214 148 / 35%), color-mix(in srgb, var(--ro-border) 35%, transparent));
      }
      .armory-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding-top: 6px;
        border-top: 1px solid light-dark(rgb(255 255 255 / 10%), color-mix(in srgb, var(--ro-line) 10%, transparent));
      }
      .armory-kafra {
        opacity: 0.8;
        font-size: 0.9rem;
      }
    `,
  ],
})
export class ArmoryDialogComponent {
  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly purchased = output<ArmoryPurchaseEvent>();
  readonly closed = output<void>();

  private readonly i18n = inject(TranslateService);
  private readonly assets = inject(AssetManifestService);

  protected readonly price = ARMORY_WEAPON_PRICE;
  protected readonly lastPurchasedItemId = signal<number | null>(null);
  protected readonly weapons = computed(() => listArmoryWeaponsForCharacter(this.character()));
  protected readonly formattedPrice = computed(
    () => `${ARMORY_WEAPON_PRICE} ${this.i18n.translate('npc.currency.kafra')}`,
  );

  constructor() {
    void this.assets.load().catch(() => undefined);
  }

  protected weaponName(itemId: number): string {
    return formatItemDisplayName({ itemId }, (key) => this.i18n.translate(key), this.i18n.locale());
  }

  protected itemIcon(itemId: number): string {
    const manifest = this.assets.manifest();
    return (
      (manifest && resolveManifestItemIconUrl(manifest, itemId, this.assets.base())) ??
      this.assets.resolveUrl(`items/${itemId}.png`)
    );
  }

  protected ownedCount(itemId: number): number {
    return countOwnedStarterWeapon(this.stash(), this.character().id, itemId);
  }

  protected buy(itemId: number): void {
    const result = buyArmoryStarterWeapon(this.stash(), this.character(), itemId);
    if (!result.ok) return;
    this.lastPurchasedItemId.set(itemId);
    this.purchased.emit({ stash: result.stash, itemId });
  }
}
