import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { BASE_LIMITS, type FpOffer, type GearAffix } from '@game/equipment';
import type { GearInstance } from '@game/inventory';
import { BlacksmithForgeStageComponent, type StageSlot } from './blacksmith-forge-stage.component';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';
import { compactRange } from './forge-range';
import { formatAffix, formatSlotGearAffix } from '@web/ui/item';

/** 單一節點。有詞綴、可新增的空槽，或需先填前面槽位的空槽。 */
export interface ForgeSlot {
  readonly index: number;
  readonly kind: 'affix' | 'add' | 'wait';
  readonly affix?: GearAffix;
  readonly tier: number;
  readonly upgrade?: FpOffer;
  readonly reroll?: FpOffer;
  readonly adds: readonly FpOffer[];
}

/** 鑄造版面：裝備在中間，詞綴節點分左右，點節點後在操作欄顯示範圍與費用。付款由父視窗處理。 */
@Component({
  selector: 'ro-blacksmith-forge-board',
  imports: [TranslatePipe, RoButtonDirective, BlacksmithForgeStageComponent],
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
  readonly itemId = input.required<number>();
  readonly qualityName = input('');
  readonly message = input('');
  readonly apply = output<FpOffer>();

  protected readonly selected = signal<number | null>(null);
  private readonly selectedUid = signal<string | undefined>(undefined);

  /** 換裝備時清除上一件裝備的節點選取。 */
  constructor() {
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
          index, kind: 'affix', affix, tier: affix.tier ?? 1, adds: [],
          upgrade: offers.find(o => o.action === 'upgrade' && o.index === index),
          reroll: offers.find(o => o.action === 'reroll' && o.index === index),
        };
      }
      const adds = index === affixes.length ? offers.filter(o => o.action === 'add' && o.index === index) : [];
      return { index, kind: index === affixes.length ? 'add' : 'wait', tier: 1, adds };
    });
  });
  /** 交給舞台顯示的節點資料。 */
  protected readonly stageSlots = computed<readonly StageSlot[]>(() => this.slots().map((slot): StageSlot => {
    if (slot.kind !== 'affix') {
      return { index: slot.index, kind: slot.kind, name: this.i18n.t('npc.fp.board.empty'),
        hint: this.i18n.t(slot.kind === 'add' ? 'npc.fp.board.emptyHint' : 'npc.fp.board.wait') };
    }
    const status = this.status(slot);
    const text = (key: string, args?: Readonly<Record<string, string | number>>) => this.i18n.t(key, args);
    return {
      index: slot.index, kind: 'affix', tier: slot.tier, name: this.text(slot.affix!),
      range: slot.reroll ? text('npc.fp.board.range', { tier: slot.tier, range: this.range(slot.reroll) }) : undefined,
      badge: status === 'can' ? { tone: 'ok', text: text('npc.fp.board.canUp', { tier: slot.upgrade!.affix.tier }) }
        : status === 'noShard' ? { tone: 'warn', text: text('npc.fp.board.noShard') }
        : status === 'noFp' ? { tone: 'warn', text: text('npc.fp.board.noFp') }
        : status === 'max' ? { tone: 'max', text: text('npc.fp.board.maxed') } : undefined,
    };
  }));
  protected readonly steps = [1, 2, 3, 4, 5] as const;
  protected readonly caption = computed(() => this.i18n.t('npc.fp.board.fp', { count: this.fp(), max: this.limits().fp }));
  protected readonly fpState = computed(() => ({ value: this.fp(), max: this.limits().fp }));
  protected readonly meta = computed(() => this.i18n.t('npc.fp.board.itemMeta', {
    tier: this.gear().baseProgress?.tier ?? 1, count: this.filled(), max: this.limits().affixes,
  }));

  protected readonly current = computed(() => this.slots().find(s => s.index === this.selected()));
  protected readonly filled = computed(() => this.slots().filter(s => s.kind === 'affix').length);

  /** 節點狀態標籤。最高階標示已滿，其餘沒有升級項目時不顯示。 */
  protected status(slot: ForgeSlot): 'can' | 'noShard' | 'noFp' | 'max' | undefined {
    const up = slot.upgrade;
    if (!up) return slot.tier === this.steps.length ? 'max' : undefined;
    if (!this.fp()) return 'noFp';
    return up.owned ? 'can' : 'noShard';
  }

  /** 判斷 FP 與對應碎片是否足夠，且沒有進行中的保存。 */
  protected canPay(offer: FpOffer): boolean {
    return !this.saving() && this.fp() > 0 && offer.owned > 0;
  }

  /** 選取節點。再按一次取消選取。 */
  protected select(index: number): void {
    this.selected.set(this.selected() === index ? null : index);
  }

  /** 沿用鑄造頁的詞綴格式。 */
  protected text(affix: GearAffix): string {
    const gear = this.gear();
    const format = gear.affixPoolRules !== undefined ? formatSlotGearAffix : formatAffix;
    return format(affix, 1, (key, args) => this.i18n.t(key, args),
      (id) => `skill.${localeKeySegment(id)}.name`);
  }

  /** 顯示結果範圍。上下限顯示值相同時只列一次，並省略上限前重複的名稱。 */
  protected range(offer: FpOffer): string {
    const bare = (value: string): string => {
      const cut = value.search(/[+\-\d]/);
      return cut > 0 ? value.slice(cut) : value;
    };
    return compactRange(bare(this.text({ ...offer.affix, value: offer.low })), bare(this.text({ ...offer.affix, value: offer.high })),
      (min, max) => this.i18n.t('npc.blacksmith.upgrade.range', { min, max }));
  }

  /** 新增項目只列名稱。數值範圍另外顯示。 */
  protected name(offer: FpOffer): string {
    return this.text({ ...offer.affix, value: offer.low });
  }
}
