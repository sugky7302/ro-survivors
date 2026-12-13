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
import type { AccountStash } from '@entities/account-stash';
import { JobId } from '@entities/job';
import {
  JEWEL_COLOR_NAME_KEYS,
  formatJewelLabel,
  formatJewelValue,
  getJewelSocketCount,
  JEWEL_BREAK_DUST,
  JEWEL_COLORS,
  JEWEL_COLOR_META,
  JEWEL_CRAFT_DUST_COST,
  JEWEL_CRAFT_KAFRA_COST,
  JEWEL_CRAFT_QUALITY_ODDS,
  JEWEL_FIXED_STATS,
  JEWEL_FIXED_STAT_LABELS,
  JEWEL_SKILL_TABLE,
  JEWEL_UTILITY_LABELS,
  getJewelBreakDust,
  makeBasicJewelWhat,
  parseJewelKey,
  JewelColor,
  JewelQuality,
  type JewelBaseJobId,
  type JewelUtilityKind,
  type ParsedJewel,
} from '@entities/jewel';
import { AssetManifestService, resolveManifestIconUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import {
  RoButtonDirective,
  RoTabsComponent,
  RoWindowComponent,
  type RoTabItem,
} from '@shared/ui';
import { breakJewelsInStash, craftTargetedJewelInStash } from '../model/jeweler.rules';

export const JewelerTab = {
  Craft: 'craft',
  Break: 'break',
} as const;

/** 珠寶商只提供製作與粉碎。 */
export type JewelerTab = (typeof JewelerTab)[keyof typeof JewelerTab];

/** 將寶石庫存與貨幣結算交給城鎮保存。 */
export interface JewelerChangeEvent {
  readonly stash: AccountStash;
}

/** 可在寶石製作面板選擇的基礎職業。 */
const BASE_JOBS: readonly JewelBaseJobId[] = [
  JobId.Swordsman,
  JobId.Mage,
  JobId.Archer,
  JobId.Acolyte,
  JobId.Thief,
  JobId.Merchant,
];

/** 粉碎清單使用的寶石庫存與顯示資訊。 */
interface OwnedJewelRow {
  readonly key: string;
  readonly parsed: ParsedJewel;
  readonly count: number;
  readonly label: string;
  readonly valueText: string;
  readonly dustEach: number;
  readonly colorCss: string;
  readonly iconUrl: string | null;
}

@Component({
  selector: 'ro-jeweler-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoTabsComponent, RoButtonDirective, TranslatePipe],
  styleUrl: '../../../shared/styles/ro-workshop.css',
  template: `
    <ro-window
      class="work-window"
      [padded]="false"
      [windowTitle]="'npc.names.jeweler' | translate"
      [closable]="true"
      [closeLabel]="'global.close' | translate"
      (closed)="closed.emit()"
    >
      <span roWindowHeaderExtra class="work-wallet">{{ 'npc.workshop.kafra' | translate: { count: stash().kafra } }}</span>
      @if (hasTier3Content()) {
        <div class="jw-top">
          <ro-tabs id="jw-tabs" [tabs]="tabItems()" [(activeId)]="activeTab" />
          <div id="jw-wallet" class="jw-wallet">
            <span>{{ 'npc.jeweler.gemDust' | translate }}: <b>{{ stash().dust ?? 0 }}</b></span>
          </div>
        </div>
        <div id="jw-content" class="work-content">
        @switch (activeTab()) {
          @case ('craft') {
            <div class="craft-layout">
              <div class="color-bar">
                @for (c of colors; track c) {
                  <button
                    type="button"
                    class="color-btn"
                    [class.active]="craftColor() === c"
                    (click)="selectCraftColor(c)"
                  >
                    <span class="dot" [style.background]="colorMeta[c].css"></span>
                    <span>{{ colorLabelKey(c) | translate }}</span>
                  </button>
                }
              </div>

              <div class="craft-desc">{{ colorMeta[craftColor()].description }}</div>

              @if (craftColor() === 'r' || craftColor() === 'y') {
                <div class="job-bar">
                  @for (jb of baseJobs; track jb) {
                    <button
                      type="button"
                      class="pill"
                      [class.active]="craftJob() === jb"
                      (click)="selectCraftJob(jb)"
                    >
                      {{ ('npc.jeweler.job.' + jb) | translate }}
                    </button>
                  }
                </div>
              }

              <div class="target-grid">
                @for (opt of craftTargetOptions(); track opt.what) {
                  <button
                    type="button"
                    class="pill"
                    [class.active]="craftWhat() === opt.what"
                    (click)="selectCraftWhat(opt.what)"
                  >
                    {{ opt.label }}
                  </button>
                }
              </div>

              @if (craftColor() === 'y' && craftUtilOptions().length > 0) {
                <div class="util-bar">
                  @for (u of craftUtilOptions(); track u) {
                    <button
                      type="button"
                      class="pill"
                      [class.active]="craftUtil() === u"
                      (click)="craftUtil.set(u)"
                    >
                      {{ utilLabel(u) }}
                    </button>
                  }
                </div>
              }

              <div class="odds-strip">
                @for (pct of craftOdds; track $index) {
                  <span class="odd-chip" [class]="'r' + $index">Q{{ $index }}: {{ pct }}%</span>
                }
              </div>

              <div class="cost-box">
                <span>{{ 'npc.jeweler.gemDust' | translate }}: <b [class.ro-shortage]="(stash().dust ?? 0) < craftDustCost">{{ craftDustCost }}</b></span>
                <span>·</span>
                <span>{{ 'npc.currency.kafra' | translate }}: <b [class.ro-shortage]="stash().kafra < craftKafraCost">{{ craftKafraCost }}</b></span>
              </div>

              @if (lastCraftedKey(); as crafted) {
                <div class="craft-reveal">
                  <span class="dot" [style.background]="colorCssOf(crafted)"></span>
                  <b class="quality-name" [attr.data-quality]="jewelQuality(crafted)">{{ formatJewelLabel(crafted) }}</b>
                  <span>({{ formatJewelValue(crafted) }})</span>
                </div>
              }
            </div>
          }

          @case ('break') {
            <div class="break-layout">
              @if (hasHighRarityMarked()) {
                <div class="break-warn">
                  {{ 'npc.jeweler.highRarityWarning' | translate }}
                </div>
              }

              <div class="jewel-list break-list">
                @for (j of allOwnedJewels(); track j.key) {
                  <div class="jewel-row static">
                    <span class="dot" [style.background]="j.colorCss"></span>
                    <span class="j-name" [class]="'r' + j.parsed.quality">{{ j.label }}</span>
                    <span class="j-val">+{{ j.dustEach }} dust</span>
                    <div class="qty-step">
                      <button
                        type="button"
                        class="step-btn"
                        [disabled]="markedCount(j.key) <= 0"
                        (click)="adjustBreakCount(j.key, -1, j.count)"
                      >
                        −
                      </button>
                      <b>{{ markedCount(j.key) }} / {{ j.count }}</b>
                      <button
                        type="button"
                        class="step-btn"
                        [disabled]="markedCount(j.key) >= j.count"
                        (click)="adjustBreakCount(j.key, 1, j.count)"
                      >
                        +
                      </button>
                    </div>
                  </div>
                } @empty {
                  <div class="muted-empty">—</div>
                }
              </div>
            </div>
          }
        }
        </div>

      } @else {
        <p class="work-content jw-empty work-muted">{{ 'npc.jeweler.noJewels' | translate }}</p>
      }

      <div roWindowFooter class="work-foot">
        @if (activeTab() === 'break' && breakDustPreview() > 0) {
          <span class="dust-preview">+{{ breakDustPreview() }} {{ 'npc.jeweler.gemDust' | translate }}</span>
        }
        @if (hasTier3Content() && activeTab() === 'craft') {
          @if ((stash().dust ?? 0) < craftDustCost || stash().kafra < craftKafraCost) {
            <p class="work-foot-note ro-shortage" role="status">
              <span aria-hidden="true">ⓘ</span>
              @if ((stash().dust ?? 0) < craftDustCost) {
                <span>{{ 'npc.workshop.shortDust' | translate }}</span>
              }
              @if (stash().kafra < craftKafraCost) {
                <span>{{ 'npc.workshop.shortKafra' | translate }}</span>
              }
            </p>
          }
          <button
            type="button"
            roButton
            variant="primary"
            [disabled]="!canCraft()"
            (click)="onCraftClick()"
          >
            {{ 'npc.jeweler.craft' | translate }}
          </button>
        } @else if (hasTier3Content() && activeTab() === 'break') {
          <button
            type="button"
            roButton
            variant="danger"
            [disabled]="breakDustPreview() <= 0"
            (click)="onBreakClick()"
          >
            {{ 'npc.jeweler.break' | translate }}
          </button>
        }
      </div>
    </ro-window>
  `,
  styles: `
    .work-content, .jw-top { padding-inline: var(--work-pad); }
    .work-content { padding-bottom: 18px; }
    #jw-content { min-height: 0; }
    .jw-empty { margin: 4px 0; }
    .work-foot:not(:has(p)) { justify-content: flex-end; }

    .jw-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding-block: 8px;
    }

    .jw-wallet {
      display: flex;
      gap: 12px;
      font-size: var(--fs-xs);
      color: var(--ro-muted);
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
    }

    .jw-wallet b {
      color: var(--ro-blue-3);
      font-weight: 900;
    }

    .craft-layout,
    .break-layout {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .sub-head {
      font-size: var(--fs-xs);
      font-weight: 900;
      color: var(--ro-blue-3);
    }

    .jewel-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 260px;
      overflow-y: auto;
    }

    .jewel-row {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 5px 8px;
      border-radius: 9px;
      border: 1px solid var(--ro-line);
      background: var(--ro-surface);
      font: inherit;
      font-size: var(--fs-xs);
      text-align: left;
      cursor: pointer;
    }

    .jewel-row.static {
      cursor: default;
    }

    .ico img {
      width: 20px;
      height: 20px;
      image-rendering: pixelated;
    }

    .dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      flex: none;
      display: inline-block;
    }

    .color-bar,
    .job-bar,
    .target-grid,
    .util-bar,
    .odds-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .color-btn,
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid var(--ro-line);
      background: var(--ro-surface);
      color: var(--ro-text);
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
      padding: 4px 10px;
      border-radius: 999px;
      cursor: pointer;
    }

    .color-btn.active,
    .pill.active {
      background: var(--ro-blue-fill);
      border-color: var(--ro-blue-3);
      color: #fff;
    }

    .craft-desc {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .odd-chip {
      padding: 2px 8px;
      border-radius: 8px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
      font-size: 11px;
      font-weight: 900;
    }

    .cost-box {
      display: flex;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 10px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
      font-size: var(--fs-xs);
    }

    .craft-reveal {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 10px;
      background: light-dark(#eef9f1, var(--ro-positive-panel));
      border: 1px solid light-dark(#96d1a4, var(--ro-border));
      color: light-dark(#1f6b33, var(--success));
      font-size: var(--fs-sm);
    }

    .break-warn {
      padding: 7px 10px;
      border-radius: 8px;
      background: light-dark(#fff4df, var(--ro-warm-panel));
      border: 1px solid light-dark(#e6c278, var(--ro-border));
      color: light-dark(#824f00, #f2cb8d);
      font-size: var(--fs-xs);
      font-weight: 800;
    }

    .qty-step {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .step-btn {
      width: 24px;
      height: 24px;
      border-radius: 6px;
      border: 1px solid var(--ro-line);
      background: var(--ro-panel);
      font-weight: 900;
      cursor: pointer;
    }

    .dust-preview {
      font-size: var(--fs-xs);
      font-weight: 900;
      color: var(--ro-green);
      align-self: center;
    }

    .muted,
    .muted-empty {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    :is(.r0, .r1, .r2, .r3, .r4, .r5) { color: var(--quality-light-ink); }

  `,
})
/** 顯示持有材料，並結算寶石製作與粉碎。 */
export class JewelerDialogComponent {
  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  readonly stash = input.required<AccountStash>();
  readonly stashChanged = output<JewelerChangeEvent>();
  readonly closed = output<void>();

  readonly activeTab = signal<string>('craft');

  // Craft state
  readonly craftColor = signal<JewelColor>('g');
  readonly craftJob = signal<JewelBaseJobId>('swordsman');
  readonly craftWhat = signal<string>('str');
  readonly craftUtil = signal<JewelUtilityKind>('haste');
  readonly lastCraftedKey = signal<string | null>(null);

  // Break state
  readonly breakSelection = signal<Readonly<Record<string, number>>>({});

  readonly colors = JEWEL_COLORS;
  readonly colorMeta = JEWEL_COLOR_META;
  readonly baseJobs = BASE_JOBS;
  readonly craftOdds = JEWEL_CRAFT_QUALITY_ODDS;
  readonly craftDustCost = JEWEL_CRAFT_DUST_COST;
  readonly craftKafraCost = JEWEL_CRAFT_KAFRA_COST;
  readonly breakDustTable = JEWEL_BREAK_DUST;

  readonly hasTier3Content = computed(
    () =>
      this.stash().inventory.some((gear) => gear.forge === undefined
        ? getJewelSocketCount(gear.tier ?? 1, gear.qualityUpgrade?.socketQuality ?? gear.quality ?? 0) > 0
        : (gear.jewels?.length ?? 0) > 0) ||
      this.allOwnedJewels().length > 0 ||
      (this.stash().dust ?? 0) > 0,
  );

  readonly tabItems = computed<readonly RoTabItem[]>(() => [
    { id: 'craft', label: this.i18n.t('npc.jeweler.craft') },
    { id: 'break', label: this.i18n.t('npc.jeweler.break') },
  ]);

  readonly allOwnedJewels = computed<readonly OwnedJewelRow[]>(() => {
    const manifest = this.manifestService.manifest();
    const jewels = this.stash().jewels ?? {};
    const rows: OwnedJewelRow[] = [];
    for (const [key, count] of Object.entries(jewels)) {
      if (count <= 0) continue;
      const parsed = parseJewelKey(key);
      if (!parsed) continue;
      const meta = JEWEL_COLOR_META[parsed.color];
      rows.push({
        key,
        parsed,
        count,
        label: formatJewelLabel(key, (label) => this.i18n.t(label)),
        valueText: formatJewelValue(key),
        dustEach: getJewelBreakDust(key),
        colorCss: meta.css,
        iconUrl: manifest ? resolveManifestIconUrl(manifest, meta.icon) : null,
      });
    }
    return rows.sort((a, b) => b.parsed.quality - a.parsed.quality || a.key.localeCompare(b.key));
  });

  readonly craftTargetOptions = computed<readonly { readonly what: string; readonly label: string }[]>(() => {
    const color = this.craftColor();
    if (color === JewelColor.Emerald || color === JewelColor.Topaz || color === JewelColor.Aquamarine) {
      return JEWEL_FIXED_STATS[color].map((stat) => ({
        what: stat,
        label: JEWEL_FIXED_STAT_LABELS[stat],
      }));
    }
    const job = this.craftJob();
    const skillMap = JEWEL_SKILL_TABLE[job];
    const opts: { what: string; label: string }[] = [];
    for (const [skill, spec] of Object.entries(skillMap)) {
      if (color === JewelColor.Ruby && !spec.dmg) continue;
      const what = skill === 'basic' ? makeBasicJewelWhat(job) : skill;
      opts.push({ what, label: skill === 'basic' ? 'Basic Attack' : skill });
    }
    return opts;
  });

  readonly craftUtilOptions = computed<readonly JewelUtilityKind[]>(() => {
    if (this.craftColor() !== JewelColor.Citrine) return [];
    const job = this.craftJob();
    const what = this.craftWhat();
    const skill = what.startsWith('basic-') ? 'basic' : what;
    return JEWEL_SKILL_TABLE[job][skill]?.utils ?? ['haste'];
  });

  readonly canCraft = computed(() => {
    const st = this.stash();
    return (
      (st.dust ?? 0) >= JEWEL_CRAFT_DUST_COST &&
      st.kafra >= JEWEL_CRAFT_KAFRA_COST &&
      this.craftWhat().length > 0
    );
  });

  readonly breakDustPreview = computed(() => {
    let sum = 0;
    for (const [key, qty] of Object.entries(this.breakSelection())) {
      if (qty > 0) sum += getJewelBreakDust(key) * qty;
    }
    return sum;
  });

  readonly hasHighRarityMarked = computed(() =>
    Object.entries(this.breakSelection()).some(([key, qty]) => {
      if (qty <= 0) return false;
      const parsed = parseJewelKey(key);
      return !!parsed && parsed.quality >= JewelQuality.Epic;
    }),
  );

  /** 載入寶石語系並校正製作目標。 */
  constructor() {
    void this.i18n.preloadDomains(['npc', 'equipment', 'skill', 'attribute', 'card']);
    effect(() => {
      const opts = this.craftTargetOptions();
      if (opts.length > 0 && !opts.some((o) => o.what === this.craftWhat())) {
        this.craftWhat.set(opts[0]!.what);
      }
    });
    effect(() => {
      const utils = this.craftUtilOptions();
      if (utils.length > 0 && !utils.includes(this.craftUtil())) {
        this.craftUtil.set(utils[0]!);
      }
    });
  }

  selectCraftColor(color: JewelColor): void {
    this.craftColor.set(color);
    this.lastCraftedKey.set(null);
  }

  selectCraftJob(job: JewelBaseJobId): void {
    this.craftJob.set(job);
  }

  selectCraftWhat(what: string): void {
    this.craftWhat.set(what);
  }

  /** 取得目前顏色的寶石名稱翻譯 key。 */
  colorLabelKey(c: JewelColor): string {
    return JEWEL_COLOR_NAME_KEYS[c];
  }

  utilLabel(u: JewelUtilityKind): string {
    return JEWEL_UTILITY_LABELS[u];
  }


  colorCssOf(key: string): string {
    const parsed = parseJewelKey(key);
    return parsed ? JEWEL_COLOR_META[parsed.color].css : '#888';
  }

  /** 顯示完成製作的寶石名稱。 */
  formatJewelLabel(key: string): string {
    return formatJewelLabel(key, (label) => this.i18n.t(label));
  }

  /** 提供製作結果的品質色。 */
  protected jewelQuality(key: string): number | undefined {
    return parseJewelKey(key)?.quality;
  }

  /** 顯示製作結果的單手數值。 */
  protected formatJewelValue(key: string): string {
    return formatJewelValue(key);
  }

  onCraftClick(): void {
    const res = craftTargetedJewelInStash(
      this.stash(),
      this.craftColor(),
      this.craftWhat(),
      this.craftColor() === JewelColor.Citrine ? this.craftUtil() : undefined,
    );
    if (!res.ok || !res.jewelKey) return;
    this.lastCraftedKey.set(res.jewelKey);
    this.stashChanged.emit({ stash: res.stash });
  }

  markedCount(key: string): number {
    return this.breakSelection()[key] ?? 0;
  }

  adjustBreakCount(key: string, delta: number, max: number): void {
    const next = Math.max(0, Math.min(max, this.markedCount(key) + delta));
    this.breakSelection.update((prev) => {
      const copy = { ...prev };
      if (next > 0) copy[key] = next;
      else delete copy[key];
      return copy;
    });
  }

  onBreakClick(): void {
    const res = breakJewelsInStash(this.stash(), this.breakSelection());
    if (!res.ok) return;
    this.breakSelection.set({});
    this.stashChanged.emit({ stash: res.stash });
  }
}
