import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { BASE_LIMITS, type FpOffer, type GearAffix } from '@game/equipment';
import type { GearInstance } from '@game/inventory';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';
import { formatAffix, formatSlotGearAffix } from '@web/ui/item';

export const FORGE_SIDES = ['left', 'right'] as const;
export type ForgeSide = typeof FORGE_SIDES[number];

/** 依詞綴順序交錯放左右。左右只是排版，沒有前綴或後綴的意義。 */
export function forgeSide(index: number): ForgeSide {
  return index % 2 === 0 ? FORGE_SIDES[0] : FORGE_SIDES[1];
}

/** 單一節點。有詞綴、可新增的空槽，或需先填前面槽位的空槽。 */
export interface ForgeSlot {
  readonly index: number;
  readonly side: ForgeSide;
  readonly kind: 'affix' | 'add' | 'wait';
  readonly affix?: GearAffix;
  readonly tier: number;
  readonly upgrade?: FpOffer;
  readonly reroll?: FpOffer;
  readonly adds: readonly FpOffer[];
}

/** 鑄造版面：裝備在中間，詞綴節點分左右，點節點後在下方顯示操作。付款由父視窗處理。 */
@Component({
  selector: 'ro-blacksmith-forge-board',
  imports: [NgTemplateOutlet, TranslatePipe, RoButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './blacksmith-forge-board.component.html',
  styleUrl: './blacksmith-forge-board.component.css',
})
export class BlacksmithForgeBoardComponent {
  private readonly i18n = inject(TranslateService);
  readonly gear = input.required<GearInstance>();
  readonly offers = input.required<readonly FpOffer[]>();
  readonly saving = input(false);
  readonly itemName = input('');
  readonly apply = output<FpOffer>();

  protected readonly selected = signal<number | null>(null);
  private readonly selectedUid = signal<string | undefined>(undefined);

  constructor() {
    // 換裝備時清除選取。
    effect(() => {
      const uid = this.gear().uid;
      if (uid !== this.selectedUid()) {
        this.selectedUid.set(uid);
        this.selected.set(null);
      }
    });
  }

  protected readonly fp = computed(() => this.gear().baseProgress?.fp ?? 0);
  protected readonly limits = computed(() => BASE_LIMITS[this.gear().baseProgress?.tier ?? 1]);

  protected readonly slots = computed<readonly ForgeSlot[]>(() => {
    const affixes = (this.gear().affixes ?? []) as readonly GearAffix[];
    const offers = this.offers();
    return Array.from({ length: this.limits().affixes }, (_, index): ForgeSlot => {
      const affix = affixes[index];
      if (affix) {
        return {
          index, side: forgeSide(index), kind: 'affix', affix, tier: affix.tier ?? 1, adds: [],
          upgrade: offers.find(o => o.action === 'upgrade' && o.index === index),
          reroll: offers.find(o => o.action === 'reroll' && o.index === index),
        };
      }
      const adds = index === affixes.length ? offers.filter(o => o.action === 'add' && o.index === index) : [];
      return { index, side: forgeSide(index), kind: index === affixes.length ? 'add' : 'wait', tier: 1, adds };
    });
  });
  protected readonly leftSlots = computed(() => this.slots().filter(s => s.side === 'left'));
  protected readonly rightSlots = computed(() => this.slots().filter(s => s.side === 'right'));
  protected readonly current = computed(() => this.slots().find(s => s.index === this.selected()));
  protected readonly filled = computed(() => this.slots().filter(s => s.kind === 'affix').length);

  /** 節點狀態標籤。沒有升級項目時不顯示。 */
  protected status(slot: ForgeSlot): 'can' | 'noShard' | 'noFp' | undefined {
    const up = slot.upgrade;
    if (!up) return undefined;
    if (!this.fp()) return 'noFp';
    return up.owned ? 'can' : 'noShard';
  }

  protected canPay(offer: FpOffer): boolean {
    return !this.saving() && this.fp() > 0 && offer.owned > 0;
  }

  protected select(slot: ForgeSlot): void {
    if (slot.kind === 'wait') return;
    this.selected.set(this.selected() === slot.index ? null : slot.index);
  }

  /** 沿用鑄造頁的詞綴格式。 */
  protected text(affix: GearAffix): string {
    const gear = this.gear();
    const format = gear.affixPoolRules !== undefined ? formatSlotGearAffix : formatAffix;
    return format(affix, 1, (key, args) => this.i18n.t(key, args),
      (id) => `skill.${localeKeySegment(id)}.name`);
  }

  /** 顯示結果範圍。上下限顯示值相同時只列一次。 */
  protected range(offer: FpOffer): string {
    const low = this.text({ ...offer.affix, value: offer.low });
    const high = this.text({ ...offer.affix, value: offer.high });
    return low === high ? low : this.i18n.t('npc.blacksmith.upgrade.range', { min: low, max: high });
  }

  /** 新增項目只列名稱。數值範圍另外顯示。 */
  protected name(offer: FpOffer): string {
    return this.text({ ...offer.affix, value: offer.low });
  }
}
