import { ChangeDetectionStrategy, Component, computed, input, model, output, signal } from '@angular/core';
import { REGION_ACHIEVEMENTS, cosmeticDefinition, type AccountStash, type CosmeticCollection } from '@game/inventory';
import { getMonster } from '@game/monsters';
import {
  SNOW_RECIPES, redeemSnowCosmetic, craftStocking, craftFestivalIncense, FESTIVAL_INCENSE_COSTS, FESTIVAL_RECIPES, getFestivalBalances,
  redeemFestivalCosmetic, type FestivalFragmentIndex,
} from '@game/stages';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective, RoGearIconComponent } from '@web/ui/controls';

/** 節慶地圖的兌換與儀式選項。倉庫和造型必須由廣場一次寫入。 */
@Component({
  selector: 'ro-festival-offerings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RoButtonDirective, RoGearIconComponent],
  template: `
    @if (stageId() === 'snow_festival') {
      <p>{{ 'stage.xmas.hint' | translate }}</p>
      <div class="options">
        @for (key of giftKeys; track key; let i = $index) {
          <button type="button" roButton [disabled]="balances().fragments[i]! < costs[i]!" (click)="stocking(i)">
            {{ key | translate }} {{ balances().fragments[i] }}/{{ costs[i] }} · {{ 'festival.event.craft' | translate }}
          </button>
        }
      </div>
      <div class="choices">
        @for (row of snowRecipes; track row.index) {
          @for (id of row.choices; track id) {
            @let owned = cosmetics().owned.includes(id);
            <button type="button" [attr.data-costume]="id" [disabled]="owned || !balances().fragments[row.index]" (click)="redeem(id)">
              <ro-gear-icon [itemId]="id" [label]="name(id) | translate" size="small" />
              <span>{{ name(id) | translate }}</span>
              <b>{{ (owned ? 'festival.event.obtained' : giftKeys[row.index]!) | translate }}</b>
            </button>
          }
        }
      </div>
      <label><input type="checkbox" [disabled]="!balances().incense" [checked]="incense() && !!balances().incense"
        (change)="incense.set(!incense())" /> {{ 'stage.xmas.stocking' | translate }} × {{ balances().incense }}</label>
    } @else {
    <h4>{{ 'festival.event.collection' | translate }}</h4>
    <p>{{ 'stage.journey.reward' | translate }}</p>
    <div class="options">
      @for (row of recipes; track row.index) {
        <button type="button" roButton [attr.aria-pressed]="index() === row.index" (click)="index.set(row.index)">
          {{ row.nameKey | translate }} × {{ balances().fragments[row.index] }}
        </button>
      }
    </div>
    @let row = recipe();
    @let count = balances().fragments[row.index];
    <p>@for (mob of row.sources; track mob.id) {
      {{ monsterName(mob.id) | translate }}{{ $last ? '' : ' · ' }}
    }</p>
    <div class="choices">
      @for (id of row.choices; track id) {
        @let owned = cosmetics().owned.includes(id);
        <button type="button" [disabled]="owned || count < row.price" (click)="redeem(id)" [attr.data-costume]="id">
          <ro-gear-icon [itemId]="id" [label]="name(id) | translate" size="small" />
          <span>{{ name(id) | translate }}</span>
          <b>{{ owned ? ('festival.event.obtained' | translate) : ('× ' + row.price) }}</b>
        </button>
      }
    </div>
    <div class="options">
      <button type="button" roButton [disabled]="count < costs[index()]" (click)="craft()">
        {{ 'festival.event.craft' | translate }} · {{ 'festival.event.incense' | translate }} ({{ costs[index()] }})
      </button>
      <label><input type="checkbox" [disabled]="!balances().incense" [checked]="incense() && !!balances().incense"
        (change)="incense.set(!incense())" /> {{ 'festival.event.lightIncense' | translate }} × {{ balances().incense }}</label>
    </div>
    <p>{{ 'stage.journey.incense' | translate }}</p>
    <h4>{{ 'achievement.chronicle.achievements' | translate }}</h4>
    @for (goal of goals; track goal.id) {
      <div class="goal">
        <ro-gear-icon [itemId]="goal.reward" [label]="name(goal.reward) | translate" size="small" />
        <span><b>{{ goal.name | translate }}</b> · {{ goal.description | translate }}<br />
          {{ name(goal.reward) | translate }}
          @if (cosmetics().owned.includes(goal.reward)) { · {{ 'festival.event.obtained' | translate }} }
        </span>
      </div>
    }
    }
  `,
  styles: `
    :host { display: grid; gap: 9px; min-width: 0; }
    p, h4 { margin: 0; }
    .goal {
      display: flex; align-items: center; gap: 8px; padding: 7px 9px;
      background: var(--ro-panel-2); border-radius: 8px;
    }
    .options { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    [aria-pressed=true] { outline: 2px solid currentColor; outline-offset: -2px; }
    input[type=checkbox] { accent-color: var(--ro-blue-2); }
    label { display: inline-flex; align-items: center; gap: 5px; }
    .choices { display: grid; max-height: 220px; overflow: auto; gap: 4px; padding: 1px; }
    .choices button {
      display: flex; min-height: 34px; align-items: center; gap: 6px; padding: 4px 7px;
      font: inherit; color: inherit; background: var(--ro-surface); border: 1px solid var(--ro-line);
      border-radius: 8px; text-align: start; cursor: pointer;
    }
    .choices button:disabled { cursor: default; color: var(--ro-muted); background: var(--ro-panel-2); }
    .choices span { min-width: 0; overflow-wrap: anywhere; }
    .choices b { margin-inline-start: auto; flex: 0 0 auto; }
    @media (max-width: 720px) { .choices { max-height: 160px; } }
  `,
})
export class FestivalOfferingsComponent {
  readonly stageId = input('louyang');
  protected readonly snowRecipes = SNOW_RECIPES;
  protected readonly giftKeys = ['stage.xmas.gift', 'stage.xmas.knight', 'stage.xmas.fang'];

  /** 僅在禮物足夠時送出新的倉庫。 */
  protected stocking(index: number): void {
    if (index !== 0 && index !== 1 && index !== 2) return;
    const stash = craftStocking(this.stash(), index);
    if (stash !== this.stash()) this.changed.emit({ stash });
  }

  readonly stash = input.required<AccountStash>();
  readonly cosmetics = input.required<CosmeticCollection>();
  readonly incense = model(false);
  readonly changed = output<{ stash: AccountStash; cosmetics?: CosmeticCollection }>();
  protected readonly index = signal<FestivalFragmentIndex>(0);
  protected readonly goals = REGION_ACHIEVEMENTS;
  protected readonly recipes = FESTIVAL_RECIPES;
  protected readonly costs = FESTIVAL_INCENSE_COSTS;
  protected readonly recipe = computed(() => this.recipes[this.index()]!);
  protected readonly balances = computed(() => getFestivalBalances(this.stash(), this.stageId()));

  /** 從造型目錄取得本地化名稱。 */
  protected name(id: number): string { return cosmeticDefinition(id)?.nameKey ?? String(id); }

  /** 顯示這組碎片的實際掉落來源。 */
  protected monsterName(id: string): string { return getMonster(id)?.name ?? id; }

  /** 僅在所選節慶的材料足夠時送出兌換。 */
  protected redeem(id: number): void {
    const redeem = this.stageId() === 'snow_festival' ? redeemSnowCosmetic : redeemFestivalCosmetic;
    const result = redeem(this.stash(), this.cosmetics(), id);
    if (result) this.changed.emit(result);
  }

  /** 以目前選取的碎片合成一支香，入場時另行消耗。 */
  protected craft(): void {
    const result = craftFestivalIncense(this.stash(), this.index());
    if (result.ok) this.changed.emit({ stash: result.stash });
  }
}
