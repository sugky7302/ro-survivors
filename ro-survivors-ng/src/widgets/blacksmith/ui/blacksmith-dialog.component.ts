/**
 * 鐵匠忽克連精煉視窗（#smith / Herrero Hollgrehenn）。
 * 對齊原作 main-B5fPZH1M.js 的 `WU()`：分頁含數量、未選取狀態、物品列（卡槽 ◆◇／狀態／GS）、
 * 選取後的裝備卡、礦石列、+1~+10 精煉階梯、安全／警告、增幅預覽與結果回饋。
 */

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
import type { AccountStash, EquipmentReference, GearInstance } from '@entities/account-stash';
import { scoreCardSlots } from '@entities/card';
import type { Character } from '@entities/character';
import {
  MAX_REFINE_LEVEL,
  REFINE_ORES,
  buildGearAffixLines,
  calculateItemGearScore,
  computeRefinedBaseStats,
  formatItemDisplayName,
  getEffectiveItemTier,
  getEquipmentById,
  getRarityByIndex,
  getRefineKind,
  getRefineMultiplier,
  getRefineSuccessRate,
  getSafeRefineLevel,
  isTwoHandedWeapon,
  type GearAffix,
  GearSlotKind,
} from '@entities/item';
import { JEWEL_TWO_HANDED_MULTIPLIER, scoreJewelSlots } from '@entities/jewel';
import { getSkill } from '@entities/skill';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { OverlayService, RoButtonDirective, RoWindowComponent } from '@shared/ui';
import {
  getBlacksmithRefinePreview,
  isRefinableGear,
  performLocalRefine,
  type BlacksmithRefineOutcome,
} from '../model/blacksmith.rules';

export interface BlacksmithChangeEvent {
  readonly character: Character;
  readonly stash: AccountStash;
  readonly outcome: BlacksmithRefineOutcome;
}

type SmithFilter = 'all' | 'weapon' | 'armor';

/** 原作 D7 / a$：裝備欄位的翻譯 key。 */
const GEAR_SLOT_KEYS: Readonly<Record<GearSlotKind, string>> = {
  [GearSlotKind.HeadTop]: 'npc.inventory.slot.head',
  [GearSlotKind.HeadMid]: 'npc.inventory.slot.head',
  [GearSlotKind.HeadLow]: 'npc.inventory.slot.head',
  [GearSlotKind.Armor]: 'npc.inventory.slot.armor',
  [GearSlotKind.Weapon]: 'npc.inventory.slot.weapon',
  [GearSlotKind.Shield]: 'npc.inventory.slot.shield',
  [GearSlotKind.Garment]: 'npc.inventory.slot.garment',
  [GearSlotKind.Shoes]: 'npc.inventory.slot.shoes',
  [GearSlotKind.Acc]: 'npc.inventory.slot.accessory',
};

interface SmithTab {
  readonly id: SmithFilter;
  readonly nameKey: string;
  readonly count: number;
  readonly disabled: boolean;
}

interface GainRow {
  readonly k: string;
  readonly x: string;
  readonly y: string;
  readonly same: boolean;
}

@Component({
  selector: 'ro-blacksmith-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, TranslatePipe],
  template: `
    <ro-window
      class="smith-window"
      [windowTitle]="'npc.names.smith' | translate"
      [closable]="true"
      [closeLabel]="'global.close' | translate"
      (closed)="closed.emit()"
    >
      <div class="smith-body">
        <aside class="smith-side">
          <div class="inv-filters">
            @for (tab of filterTabs(); track tab.id) {
              <button
                type="button"
                class="inv-chip"
                [class.active]="filter() === tab.id"
                [disabled]="tab.disabled"
                (click)="selectFilter(tab.id)"
              >
                {{ tab.nameKey | translate }} <small>{{ tab.count }}</small>
              </button>
            }
          </div>

          <div class="cand-list">
            @for (gear of refinableItems(); track gear.uid) {
              <button
                type="button"
                class="cand"
                [class]="'q' + (gear.quality ?? 0)"
                [class.sel]="selectedGear()?.uid === gear.uid"
                [attr.data-uid]="gear.uid"
                (click)="selectGear(gear.uid)"
              >
                <span class="ico">
                  @if (itemIcon(gear.itemId); as url) {
                    <img [src]="url" alt="" />
                  } @else {
                    <span>#{{ gear.itemId }}</span>
                  }
                </span>
                <span class="cand-info">
                  <b class="quality-name" [attr.data-quality]="gear.quality ?? 0">{{ displayName(gear) }}</b>
                  <small>{{ statusKey(gear) | translate }}</small>
                </span>
                <span class="cand-side">
                  @if (gear.cards.length) {
                    <span class="card-gems" [class.has]="filledCards(gear) > 0">{{ cardGems(gear) }}</span>
                  }
                  <span class="gs">GS <b>{{ gearScore(gear) }}</b></span>
                </span>
              </button>
            } @empty {
              <div class="empty-note">{{ 'npc.blacksmith.empty' | translate }}</div>
            }
          </div>
        </aside>

        <section class="smith-detail">
          @if (selectedGear(); as gear) {
            @if (preview(); as info) {
              <div class="eq-item">
                <img class="big" [src]="itemIcon(gear.itemId) ?? ''" alt="" />
                <div class="eq-info">
                  <div class="eq-name">
                    <b class="quality-name" [attr.data-quality]="gear.quality ?? 0">{{ displayName(gear) }}</b>
                    @if (gear.cards.length) {
                      <span class="card-gems" [class.has]="filledCards(gear) > 0">{{ cardGems(gear) }}</span>
                    }
                    <span class="gs">GS <b>{{ gearScore(gear) }}</b></span>
                  </div>
                  <span class="muted">
                    {{ qualityText(gear) }} · {{ slotAndTier(gear) }} ·
                    {{ 'npc.blacksmith.safeLimit' | translate: { n: info.safeLevel } }}
                  </span>
                  @if (baseStatsText(gear, info.currentLevel); as stats) {
                    <div class="base-stats">{{ stats }}</div>
                  }
                </div>
              </div>

              <div class="ref-ores">
                <div class="ref-ore sel">
                  @if (itemIcon(info.oreId); as oreUrl) {
                    <img [src]="oreUrl" alt="" />
                  }
                  <span class="cand-info">
                    <b>{{ oreName(info.oreId) }}</b>
                    <small>{{ 'npc.inventory.ownedAmount' | translate: { n: info.oreOwned } }}</small>
                  </span>
                  @if (info.currentLevel < info.maxLevel) {
                    <span class="pct">{{ info.successRate }}%</span>
                  }
                </div>
              </div>

              <div class="ref-ladder">
                @for (step of ladderSteps; track step) {
                  <span
                    [class.done]="step <= info.currentLevel"
                    [class.next]="step === info.nextLevel && info.currentLevel < info.maxLevel"
                    [class.risk]="rateOf(step) < 100"
                  >
                    +{{ step }}<b>{{ rateOf(step) }}%</b>
                  </span>
                }
              </div>

              @if (info.currentLevel >= info.maxLevel) {
                <div class="ref-safe">{{ 'npc.blacksmith.atMaximum' | translate: { n: info.maxLevel } }}</div>
              } @else if (info.successRate >= 100) {
                <div class="ref-safe">{{ 'npc.blacksmith.safeHint' | translate: { n: info.safeLevel } }}</div>
              } @else {
                <div class="ref-warn">
                  {{
                    'npc.blacksmith.riskHint'
                      | translate: { p: info.successRate }
                  }}
                  @if (hasJewels(gear)) {
                    {{ 'npc.blacksmith.riskGemLoss' | translate }}
                  }
                </div>
              }

              @if (gainRows(gear, info); as rows) {
                <div class="box-title">{{ 'npc.blacksmith.refinedPreview' | translate: { n: info.nextLevel } }}</div>
                <div class="ref-gain">
                  @for (row of rows; track $index) {
                    <span [class.same]="row.same">{{ row.k ? row.k + ' ' : '' }}{{ row.x }}</span>
                    <span [class.same]="row.same">▶</span>
                    <i [class.same]="row.same">{{ row.y }}</i>
                  }
                </div>
              }

              @if (lastMessage(); as msg) {
                <div class="ref-result" [class.ok]="msg.ok" [class.fail]="!msg.ok">{{ msg.text }}</div>
              }
            }
          } @else {
            <div class="empty-note">{{ 'npc.blacksmith.chooseGear' | translate }}</div>
          }
        </section>
      </div>

      <div roWindowFooter class="btn-row pad">
        <button type="button" roButton (click)="closed.emit()">
          {{ 'global.close' | translate }}
        </button>
        <span class="spacer"></span>
        <button
          type="button"
          roButton
          variant="primary"
          [disabled]="!preview()?.canRefine"
          (click)="onRefineClick()"
        >
          @if (preview(); as info) {
            @if (info.currentLevel >= info.maxLevel) {
              {{ 'npc.blacksmith.refine' | translate }} (+{{ info.maxLevel }})
            } @else {
              {{ 'npc.blacksmith.refineTo' | translate: { n: info.nextLevel } }}
            }
          } @else {
            {{ 'npc.blacksmith.refine' | translate }}
          }
        </button>
      </div>
    </ro-window>
  `,
  styles: `
    .smith-window {
      width: min(780px, calc(100vw - 24px));
      max-height: calc(100vh - 40px);
    }

    .smith-body {
      display: grid;
      grid-template-columns: 280px 1fr;
      gap: 12px;
      min-height: 0;
      overflow-y: auto;
    }

    .smith-side {
      min-width: 0;
    }

    .inv-filters {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      margin-bottom: 8px;
    }

    .inv-chip {
      font: inherit;
      font-size: var(--fs-sm);
      font-weight: 800;
      color: #5a6a92;
      padding: 3px 9px;
      border-radius: 10px;
      cursor: pointer;
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
    }

    .inv-chip.active {
      color: #fff;
      background: var(--ro-title);
      border-color: var(--ro-blue-2);
      text-shadow: 1px 1px 0 #1d2d57;
    }

    .inv-chip:disabled {
      opacity: 0.55;
      cursor: default;
    }

    .inv-chip small {
      font-size: var(--fs-xs);
      font-weight: 700;
      opacity: 0.75;
    }

    .cand-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 420px;
      overflow-y: auto;
    }

    .cand {
      font: inherit;
      color: inherit;
      text-align: start;
      display: grid;
      grid-template-columns: 34px 1fr auto;
      align-items: center;
      gap: 8px;
      padding: 4px 6px 4px 4px;
      cursor: pointer;
      background: #fff;
      border: 1px solid var(--ro-line);
      border-left-width: 3px;
      border-radius: 10px;
      text-align: left;
    }

    .cand:hover,
    .cand.sel {
      border-color: var(--ro-blue-1);
      box-shadow: 0 0 0 2px #6f8fd840;
    }

    .cand.sel {
      background: #f1f5ff;
    }

    .cand:is(.q0, .q1, .q2, .q3, .q4, .q5) { border-left-color: var(--quality-border); }

    .cand .ico {
      position: relative;
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--ro-slot);
      border: 1px solid var(--ro-slot-border);
      border-radius: 8px;
    }

    .cand .ico img {
      width: 24px;
      height: 24px;
      image-rendering: pixelated;
    }

    .cand-info {
      min-width: 0;
    }

    .cand-info b,
    .cand-info small {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .cand-info small {
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }

    .cand-side {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 3px;
    }

    .card-gems {
      color: #b04ab0;
      font-size: var(--fs-sm);
      white-space: nowrap;
      letter-spacing: 1px;
    }

    .gs {
      display: inline-flex;
      align-items: baseline;
      gap: 4px;
      padding: 0 7px;
      border-radius: 8px;
      font-size: var(--fs-xs);
      font-weight: 700;
      color: var(--ro-muted);
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
      white-space: nowrap;
    }

    .smith-detail {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .empty-note {
      color: #9ba6c2;
      font-size: var(--fs-sm);
      padding: 4px;
    }

    .eq-item {
      display: flex;
      gap: 10px;
    }

    .eq-item .big {
      width: 40px;
      height: 40px;
      padding: 6px;
      box-sizing: content-box;
      image-rendering: pixelated;
      flex: none;
      background: var(--ro-slot);
      border: 1px solid var(--ro-slot-border);
      border-radius: 12px;
    }

    .eq-info {
      flex: 1;
      min-width: 0;
    }

    .eq-name {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }

    .eq-name b {
      font-size: var(--fs-md);
      font-weight: 900;
    }

    .eq-info .muted {
      display: block;
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }

    .base-stats {
      margin-top: 2px;
      font-weight: 800;
      color: #2f5fbf;
      font-size: var(--fs-xs);
    }

    .ref-ores {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .ref-ore {
      display: grid;
      grid-template-columns: 28px 1fr auto;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      cursor: pointer;
      text-align: left;
      font: inherit;
      color: var(--ro-text);
      background: #fff;
      border: 1px solid var(--ro-line);
      border-radius: 10px;
    }

    .ref-ore.sel {
      border-color: var(--ro-blue-2);
      background: #f1f5ff;
      box-shadow: 0 0 0 2px #3a5bb459;
    }

    .ref-ore img {
      width: 26px;
      height: 26px;
      image-rendering: pixelated;
    }

    .ref-ore .pct {
      font-size: var(--fs-md);
      font-weight: 900;
      color: var(--ro-blue-2);
    }

    .ref-ladder {
      display: grid;
      grid-template-columns: repeat(10, 1fr);
      gap: 3px;
      margin-bottom: 8px;
    }

    .ref-ladder span {
      padding: 2px 0;
      text-align: center;
      font-size: var(--fs-xs);
      font-weight: 800;
      line-height: 1.25;
      color: var(--ro-muted);
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
      border-radius: 6px;
    }

    .ref-ladder span b {
      display: block;
      color: var(--ro-text);
    }

    .ref-ladder span.done {
      background: #e2f3e6;
      border-color: #9fd2ab;
    }

    .ref-ladder span.next {
      border-color: var(--ro-blue-2);
      box-shadow: 0 0 0 2px #3a5bb44d;
    }

    .ref-ladder span.risk {
      color: #b03a2e;
    }

    .ref-safe,
    .ref-warn {
      padding: 6px 8px;
      margin: 6px 0;
      font-size: var(--fs-sm);
      font-weight: 700;
      border-radius: 8px;
    }

    .ref-safe {
      color: #2f7d45;
      background: #eaf7ed;
      border: 1px solid #b8e0c2;
    }

    .ref-warn {
      color: #b03a2e;
      background: #fdeeee;
      border: 1px solid #f0c4c0;
    }

    .box-title {
      font-weight: 900;
      font-size: var(--fs-sm);
      letter-spacing: 0.6px;
      text-transform: uppercase;
      color: var(--ro-blue-2);
      margin-bottom: 6px;
    }

    .ref-gain {
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: 2px 10px;
      margin: 6px 0;
      font-size: var(--fs-sm);
    }

    .ref-gain i {
      font-style: normal;
      font-weight: 800;
      color: var(--ro-blue-2);
    }

    .ref-gain .same {
      color: var(--ro-muted);
      font-weight: 400;
    }

    .ref-result {
      min-height: 20px;
      margin-top: 6px;
      font-weight: 800;
      text-align: center;
    }

    .ref-result.ok {
      color: #1f6b33;
    }

    .ref-result.fail {
      color: #a62626;
    }

    :is(.r0, .r1, .r2, .r3, .r4, .r5) { color: var(--quality-light-ink); }

    @media (max-width: 700px) {
      .smith-body {
        grid-template-columns: 1fr;
      }

      .smith-side .cand-list {
        max-height: 200px;
      }

      .ref-ladder {
        grid-template-columns: repeat(5, 1fr);
      }
    }
  `,
})
export class BlacksmithDialogComponent {
  /** 原作 `j$`：依角色記住上次選取的物品。 */
  private static readonly lastSelection = new Map<string, string>();

  private readonly manifestService = inject(AssetManifestService);
  private readonly overlay = inject(OverlayService);
  private readonly i18n = inject(TranslateService);

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly otherCharacters = input<readonly EquipmentReference[]>([]);

  readonly refined = output<BlacksmithChangeEvent>();
  readonly closed = output<void>();

  readonly filter = signal<SmithFilter>('all');
  readonly selectedUid = signal<string | null>(null);
  readonly lastMessage = signal<{ readonly ok: boolean; readonly text: string } | null>(null);

  constructor() {
    effect(() => {
      const charId = this.character().id;
      const saved = BlacksmithDialogComponent.lastSelection.get(charId);
      if (saved && this.selectedUid() === null && this.refinableItems().some((g) => g.uid === saved)) {
        this.selectedUid.set(saved);
      }
    });
  }

  readonly safeLevel = getSafeRefineLevel();
  readonly ladderSteps = Array.from({ length: MAX_REFINE_LEVEL }, (_, i) => i + 1);

  readonly refinableAll = computed<readonly GearInstance[]>(() => {
    const char = this.character();
    const equippedSet = new Set(Object.values(char.equipped));
    return this.stash()
      .inventory.filter((gear) => isRefinableGear(gear, char.id))
      .sort((a, b) => {
        const eqDiff = Number(equippedSet.has(b.uid)) - Number(equippedSet.has(a.uid));
        return eqDiff || (b.refine ?? 0) - (a.refine ?? 0) || (b.quality ?? 0) - (a.quality ?? 0);
      });
  });

  readonly refinableItems = computed<readonly GearInstance[]>(() => {
    const flt = this.filter();
    if (flt === 'all') return this.refinableAll();
    return this.refinableAll().filter((gear) => getRefineKind(getEquipmentById(gear.itemId)) === flt);
  });

  readonly filterTabs = computed<readonly SmithTab[]>(() => {
    const list = this.refinableAll();
    const counts: Record<SmithFilter, number> = { all: list.length, weapon: 0, armor: 0 };
    for (const gear of list) {
      const kind = getRefineKind(getEquipmentById(gear.itemId));
      if (kind === 'weapon') counts.weapon += 1;
      else if (kind === 'armor') counts.armor += 1;
    }
    return [
      { id: 'all', nameKey: 'npc.inventory.filter.all', count: counts.all, disabled: false },
      { id: 'weapon', nameKey: 'npc.inventory.filter.weapons', count: counts.weapon, disabled: counts.weapon === 0 },
      { id: 'armor', nameKey: 'npc.inventory.filter.armors', count: counts.armor, disabled: counts.armor === 0 },
    ];
  });

  /** 原作開啟時不預選：僅在使用者點擊後才有選取。 */
  readonly selectedGear = computed<GearInstance | null>(() => {
    const uid = this.selectedUid();
    if (!uid) return null;
    return this.refinableItems().find((g) => g.uid === uid) ?? null;
  });

  readonly preview = computed(() => {
    const gear = this.selectedGear();
    return gear ? getBlacksmithRefinePreview(gear, this.stash()) : null;
  });

  selectFilter(id: SmithFilter): void {
    if (this.filter() === id) return;
    this.filter.set(id);
  }

  selectGear(uid: string): void {
    this.selectedUid.set(uid);
    BlacksmithDialogComponent.lastSelection.set(this.character().id, uid);
    this.lastMessage.set(null);
  }

  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  displayName(gear: GearInstance): string {
    return formatItemDisplayName({
      itemId: gear.itemId,
      refine: gear.refine,
      affixes: gear.affixes as readonly GearAffix[] | undefined,
    }, (key) => this.i18n.translate(key), this.i18n.locale());
  }


  /** 取得裝備中的狀態或欄位翻譯 key。 */
  statusKey(gear: GearInstance): string {
    if (this.isEquipped(gear.uid)) return 'npc.blacksmith.equipped';
    const slot = getEquipmentById(gear.itemId)?.slot;
    return slot ? GEAR_SLOT_KEYS[slot] : '';
  }

  filledCards(gear: GearInstance): number {
    return gear.cards.filter(Boolean).length;
  }

  cardGems(gear: GearInstance): string {
    const filled = this.filledCards(gear);
    return '◆'.repeat(filled) + '◇'.repeat(gear.cards.length - filled);
  }

  hasJewels(gear: GearInstance): boolean {
    return (gear.jewels ?? []).some(Boolean);
  }

  gearScore(gear: GearInstance): number {
    const def = getEquipmentById(gear.itemId);
    if (!def) return 0;
    const job = this.character().job;
    const cardSum = scoreCardSlots(gear.cards, job);
    const jewelMult = isTwoHandedWeapon(def) ? JEWEL_TWO_HANDED_MULTIPLIER : 1;
    const jewelSum = scoreJewelSlots(gear.jewels as readonly (string | null)[] | undefined, job, jewelMult);
    return calculateItemGearScore(
      {
        itemId: gear.itemId,
        quality: gear.quality,
        tier: gear.tier,
        refine: gear.refine,
        affixes: gear.affixes as readonly GearAffix[] | undefined,
      },
      job,
      { cardScoresSum: cardSum, jewelScoresSum: jewelSum },
    );
  }

  /** 顯示精煉面板的裝備品質。 */
  qualityText(gear: GearInstance): string {
    return this.i18n.t(`npc.inventory.quality.${getRarityByIndex(gear.quality ?? 0).index}`);
  }

  /** 顯示裝備類型及階級。 */
  slotAndTier(gear: GearInstance): string {
    const kind = getRefineKind(getEquipmentById(gear.itemId));
    const slotKey = kind === 'armor' ? 'npc.inventory.slot.armor' : 'npc.inventory.slot.weapon';
    return `${this.i18n.translate(slotKey)} · Tier ${getEffectiveItemTier(gear)}`;
  }

  isEquipped(uid: string): boolean {
    return Object.values(this.character().equipped).includes(uid);
  }

  rateOf(step: number): number {
    return getRefineSuccessRate(step);
  }

  multOf(level: number): number {
    return getRefineMultiplier(level);
  }

  baseStatsText(gear: GearInstance, level: number): string {
    const s = computeRefinedBaseStats(gear, level);
    const parts: string[] = [];
    if (s.atk > 0) parts.push(`+${s.atk} ATK`);
    if (s.matk > 0) parts.push(`+${s.matk} MATK`);
    if (s.def > 0) parts.push(`DEF ${this.fmtDef(s.def)}`);
    return parts.join(' · ') || '—';
  }

  gainRows(gear: GearInstance, info: ReturnType<typeof getBlacksmithRefinePreview>): GainRow[] {
    if (!info || info.currentLevel >= info.maxLevel) return [];
    const translate = (key: string, args?: Record<string, string | number>): string => this.i18n.translate(key, args);
    const skillName = (id: string): string => getSkill(id)?.name ?? id;

    const cur = computeRefinedBaseStats(gear, info.currentLevel);
    const next = computeRefinedBaseStats(gear, info.nextLevel);
    const max = computeRefinedBaseStats(gear, info.maxLevel);

    const curLines = buildGearAffixLines({ ...gear, refine: info.currentLevel }, translate, skillName);
    const nextLines = buildGearAffixLines({ ...gear, refine: info.nextLevel }, translate, skillName);
    const maxLines = buildGearAffixLines({ ...gear, refine: info.maxLevel }, translate, skillName);

    const rows: GainRow[] = [];
    const push = (k: string, x: string, y: string, mx: string): void => {
      if (x !== mx) rows.push({ k, x, y, same: x === y });
    };
    push('ATK', String(cur.atk), String(next.atk), String(max.atk));
    push('MATK', String(cur.matk), String(next.matk), String(max.matk));
    push('DEF', this.fmtDef(cur.def), this.fmtDef(next.def), this.fmtDef(max.def));

    const len = Math.max(curLines.length, nextLines.length, maxLines.length);
    const fmtLine = (line?: { readonly text: string; readonly starred: boolean }): string =>
      line ? (line.starred ? `★ ${line.text}` : line.text) : '';
    for (let i = 0; i < len; i++) {
      push('', fmtLine(curLines[i]), fmtLine(nextLines[i]), fmtLine(maxLines[i]));
    }
    return rows;
  }

  private fmtDef(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }

  /** 查找精煉礦石名稱。未知的礦石仍以 ID 顯示。 */
  oreName(oreId: number): string {
    const ore = REFINE_ORES.find((entry) => entry.id === oreId);
    return ore ? this.i18n.t(`npc.blacksmith.ore.${ore.id}`) : `#${oreId}`;
  }

  onRefineClick(): void {
    const gear = this.selectedGear();
    const info = this.preview();
    if (!gear || !info || !info.canRefine) return;

    const execute = () => {
      const outcome = performLocalRefine(
        this.character(),
        this.stash(),
        gear.uid,
        this.otherCharacters(),
      );
      if (!outcome.attempted) return;
      if (outcome.success) {
        this.lastMessage.set({
          ok: true,
          text: this.i18n.translate('npc.blacksmith.refineSuccess', { n: outcome.newRefine }),
        });
      } else {
        this.lastMessage.set({
          ok: false,
          text: this.i18n.translate('npc.blacksmith.refineFailure', {
            what: this.displayName(gear),
          }),
        });
      }
      this.refined.emit({
        character: outcome.character,
        stash: outcome.stash,
        outcome,
      });
    };

    if (info.canBreak) {
      void this.overlay
        .openDialog({
          title: this.i18n.translate('npc.blacksmith.refine'),
          message: this.i18n.translate(
            'npc.blacksmith.confirmRisk',
            {
              p: info.successRate,
              what: this.displayName(gear),
            },
          ),
          actions: [
            { id: 'go', label: this.i18n.translate('npc.blacksmith.refine'), danger: true },
            { id: 'cancel', label: this.i18n.translate('global.close') },
          ],
        })
        .then((id) => {
          if (id === 'go') execute();
        });
    } else {
      execute();
    }
  }
}
