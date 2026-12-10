/**
 * 廣場武器商對話視窗（Armero，對應原作 main-B5fPZH1M.js `VU(a)`）。
 * 提供目前角色以 60 卡普拉點數補購自身可裝備的新手武器。
 */

import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import type { AccountStash } from '@entities/account-stash';
import { getCardById } from '@entities/card';
import type { Character } from '@entities/character';
import { formatItemDisplayName } from '@entities/item';
import { AssetManifestService, resolveManifestCardImageUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoGearIconComponent, RoButtonDirective, RoWindowComponent } from '@shared/ui';
import {
  ARMORY_WEAPON_PRICE,
  buyArmoryStarterWeapon,
  buyCollectionOffer,
  countOwnedStarterWeapon,
  listCollectionOffers,
  listArmoryWeaponsForCharacter,
  type CollectionOffer,
} from '../model/armory.rules';

export interface ArmoryPurchaseEvent {
  readonly stash: AccountStash;
  readonly itemId: number;
}

/** 依目前角色職業顯示可補購的新手武器。 */
@Component({
  selector: 'ro-armory-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoGearIconComponent, RoWindowComponent, RoButtonDirective, TranslatePipe],
  template: `
    <ro-window
      class="armory-window"
      [windowTitle]="'npc.names.armory' | translate"
      [closable]="true"
      [closeLabel]="'global.close' | translate"
      (closed)="closed.emit()"
    >
      <div class="armory-body">
        <div class="armory-tabs" role="group" [attr.aria-label]="'npc.names.armory' | translate">
          @for (tab of tabs; track tab.id) {
            <button roButton type="button" [attr.aria-pressed]="activeTab() === tab.id"
              [variant]="activeTab() === tab.id ? 'primary' : 'default'" (click)="selectTab(tab.id)">
              {{ tab.label | translate }}
            </button>
          }
        </div>
        @if (activeTab() !== 'starter') {
          <p class="armory-intro">{{ 'npc.armory.collectionOffer' | translate }}</p>
          <input type="search" [placeholder]="'npc.armory.searchCollection' | translate"
            [attr.aria-label]="'npc.armory.searchCollection' | translate"
            [value]="query()" (input)="query.set($any($event.target).value)" />
          <div class="armory-list">
            @for (offer of collectionOffers(); track offer.id) {
              <div class="armory-row" [attr.data-collection-id]="offer.id">
                @if (offer.kind === 'gear') {
                  <ro-gear-icon class="armory-icon" [itemId]="offer.id" />
                } @else if (cardImage(offer.id); as image) {
                  <img [src]="image" width="32" height="38" alt="" loading="lazy" />
                } @else {
                  <span></span>
                }
                <b class="armory-info">{{ offerName(offer) }}</b>
                <span class="armory-qty">
                  {{ 'npc.inventory.ownedAmount' | translate: { n: collectionOwned(offer) } }}
                </span>
                <button roButton type="button" class="armory-buy-btn" [disabled]="stash().kafra < offer.price"
                  (click)="buyCollection(offer)">
                  {{ offer.price }} {{ 'npc.currency.kafra' | translate }}
                </button>
              </div>
            } @empty {
              <p class="armory-intro">{{ 'npc.armory.noCollectionOffers' | translate }}</p>
            }
          </div>
        } @else if (weapons().length > 0) {
          @let shortKafra = stash().kafra < price;
          <p class="armory-intro">
            {{
              'npc.armory.replacementOffer'
                | translate: { who: character().name, price: formattedPrice() }
            }}
          </p>

          <div class="armory-list">
            @for (weapon of weapons(); track weapon.id) {
              <div class="armory-row" [attr.data-weapon-id]="weapon.id">
                <ro-gear-icon class="armory-icon" [itemId]="weapon.id" />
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
                  [disabled]="shortKafra"
                  (click)="buy(weapon.id)"
                >
                  <span [class.ro-shortage]="shortKafra">{{ price }} {{ 'npc.currency.kafra' | translate }}</span>
                </button>
              </div>
            }
          </div>
          @if (shortKafra) {
            <p class="ro-shortage" role="status">{{ 'npc.workshop.shortKafra' | translate }}</p>
          }
        } @else {
          <p class="armory-intro">
            {{ 'npc.armory.noCompatibleWeapon' | translate: { who: character().name } }}
          </p>
        }

        @if (lastPurchase(); as bought) {
          <p class="armory-feedback" role="status">
            {{
              'npc.armory.purchaseSuccess'
                | translate: { what: bought.name, price: bought.price, who: character().name }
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
      .armory-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .armory-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 50dvh;
        overflow-y: auto;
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
      .armory-icon { --gear-icon-size: 32px; }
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
  protected readonly lastPurchase = signal<{ readonly name: string; readonly price: string } | null>(null);
  protected readonly tabs = [
    { id: 'starter', label: 'npc.armory.startingWeapon' },
    { id: 'gear', label: 'npc.armory.collectionEquipment' },
    { id: 'card', label: 'npc.armory.collectionCards' },
  ] as const;
  protected readonly activeTab = signal<'starter' | CollectionOffer['kind']>('starter');
  protected readonly query = signal('');
  protected readonly collectionOffers = computed(() => {
    const kind = this.activeTab();
    if (kind === 'starter') return [];
    const query = this.query().trim().toLocaleLowerCase();
    return listCollectionOffers(this.character(), kind)
      .filter((offer) => this.offerName(offer).toLocaleLowerCase().includes(query) || String(offer.id) === query);
  });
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

  /** 返回收藏商品名稱供畫面和搜尋使用。 */
  protected offerName(offer: CollectionOffer): string {
    if (offer.kind === 'gear') return this.weaponName(offer.id);
    const card = getCardById(offer.id);
    return card ? this.i18n.translate(card.englishName ?? card.name) : String(offer.id);
  }

  /** 讀取卡片索引的縮圖路徑。 */
  protected cardImage(id: number): string | null {
    const manifest = this.assets.manifest();
    return manifest ? resolveManifestCardImageUrl(manifest, id, this.assets.base()) : null;
  }

  /** 切換商品類型並清除上一類型的搜尋與回饋。 */
  protected selectTab(tab: 'starter' | CollectionOffer['kind']): void {
    this.activeTab.set(tab);
    this.query.set('');
    this.lastPurchase.set(null);
  }

  /** 計算帳號倉庫持有的同種收藏商品。 */
  protected collectionOwned(offer: CollectionOffer): number {
    return offer.kind === 'card' ? this.stash().cards[offer.id] ?? 0
      : this.stash().inventory.filter(({ itemId }) => itemId === offer.id).length;
  }

  /** 由廣場保存完成扣款及入庫的同一份結果。 */
  protected buyCollection(offer: CollectionOffer): void {
    const stash = buyCollectionOffer(this.stash(), this.character(), offer);
    if (!stash) return;
    this.lastPurchase.set({ name: this.offerName(offer), price: `${offer.price} ${this.i18n.translate('npc.currency.kafra')}` });
    this.purchased.emit({ stash, itemId: offer.id });
  }

  protected ownedCount(itemId: number): number {
    return countOwnedStarterWeapon(this.stash(), this.character().id, itemId);
  }

  protected buy(itemId: number): void {
    const result = buyArmoryStarterWeapon(this.stash(), this.character(), itemId);
    if (!result.ok) return;
    this.lastPurchase.set({ name: this.weaponName(itemId), price: this.formattedPrice() });
    this.purchased.emit({ stash: result.stash, itemId });
  }
}
