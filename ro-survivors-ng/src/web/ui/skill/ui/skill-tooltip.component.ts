import { RoItemIconDirective } from '@web/ui/controls';
import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, inject, input } from '@angular/core';
import { AssetManifestService, resolveManifestIconUrl } from '@web/adapters/assets';
import { TranslatePipe, TranslateService, type TranslationArgs } from '@web/adapters/locale';
import { layoutRoTooltip, placeRoTooltip, readRoAnchoredTooltipZoom } from '@web/ui/controls';
import {
  getSkill, getSkillTags, SkillKind, skillTooltipDescription, SKILL_TAG_LABEL_KEYS, SKILL_TYPE_WIKI_META,
} from '@game/skills';
import { baseSkillTooltipRows, type SkillTooltipData } from '../model/skill-tooltip';

/** 原作主檔 o4 / e4 與天賦計算器 ms / A 的技能提示。 */
@Component({
  selector: 'ro-skill-tooltip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoItemIconDirective, TranslatePipe],
  host: { role: 'tooltip', popover: 'manual' },
  template: `
    @if (placement() === 'above') {
      <header class="st-head quality-on-dark">
        @if (icon(); as url) { <img [roItemIcon]="url" alt="" /> }
        <div>
          <b [class.quality-badge]="data().quality != null" [attr.data-quality]="data().quality">{{ name() }} @if (originalName(); as original) { <span>({{ original }})</span> }</b>
          <small>{{ subtitle() }}</small>
        </div>
        @if (data().spCostText; as cost) { <strong class="st-sp">{{ cost }}</strong> }
      </header>
      @if (tags().length) {
        <div class="st-tags">
          @for (tag of tags(); track tag) { <span>{{ label(tag) }}</span> }
        </div>
      }
    } @else {
      <b class="talent-name">{{ name() }}</b>
    }
    @if (description(); as desc) {
      <div class="st-desc">{{ label(desc, data().descriptionArgs) }}</div>
    }
    @if (rows().length) {
      <dl class="st-rows">
        @for (row of rows(); track $index) {
          <dt>{{ label(row.label) }}</dt>
          <dd>{{ row.value }}</dd>
        }
      </dl>
    }
    @if (data().talents?.length) {
      <h3>{{ 'skill.tooltip.talents' | translate }}</h3>
      <ul class="st-talents">
        @for (talent of data().talents; track talent.name) {
          <li><b>{{ label(talent.name) }}{{ talent.count ? ' ×' + talent.count : '' }}</b>：<span>{{ label(talent.description) }}</span></li>
        }
      </ul>
    }
    @if (data().upgrades?.length) {
      <h3>{{ 'skill.tooltip.history' | translate }}</h3>
      <ul>
        @for (upgrade of data().upgrades; track $index) { <li>{{ upgrade }}</li> }
      </ul>
    }
  `,
  styles: `
    :host {
      position: fixed;
      z-index: 100;
      inset: auto;
      margin: 0;
      padding: 0;
      inline-size: 260px;
      max-inline-size: calc((100vw - 16px) / var(--ui, 1));
      max-block-size: calc((100dvh - 16px) / var(--ui, 1));
      overflow: auto;
      background: var(--item-card-surface);
      color: var(--item-card-text);
      border: 1px solid var(--ro-border);
      border-radius: 10px;
      box-shadow: 0 6px 22px #12265644;
      font: inherit;
      font-size: var(--fs-md);
      text-align: start;
      --ro-tooltip-zoom: var(--ui, 1);
      zoom: var(--ro-tooltip-zoom);
    }
    .st-head .quality-badge { padding: 1px 5px; border-radius: 4px; text-shadow: none; }
    .st-head { display: flex; align-items: center; gap: 8px; padding: 7px 10px; color: white; text-shadow: 1px 1px #1d2d57;
      /* 與「暫停」等視窗標題同色。header 因品質徽章設為深色配色，故固定使用淺色模式的漸層。 */
      background: linear-gradient(180deg, #97b1e6 0%, #7d9ad6 45%, #5f7fc0 55%, #3a559a 100%);
      border-bottom: 1px solid #2f4a8a; box-shadow: inset 0 1px rgba(255, 255, 255, 0.55); }
    .st-head img { width: 24px; height: 24px; box-sizing: content-box; padding: 3px; image-rendering: pixelated; background: var(--ro-panel); border: 1px solid var(--ro-border); border-radius: 7px; }
    .st-head b, .st-head small { display: block; }
    .st-head:has(.st-sp) { flex-wrap: wrap; row-gap: 4px; }
    .st-head:has(.st-sp) > div { flex: 1 1 3em; min-width: 0; overflow-wrap: anywhere; }
    .st-sp {
      flex: none;
      align-self: flex-start;
      margin-inline-start: auto;
      padding: 2px 7px;
      border: 1px solid #c4edff;
      border-radius: 6px;
      background: linear-gradient(#244c88, #163466);
      box-shadow: inset 0 1px 0 #ffffff30, 0 1px 2px #10295766;
      color: #fff;
      text-shadow: none;
      font-size: var(--fs-sm);
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      line-height: 1.3;
      white-space: nowrap;
    }
    .st-head b span { font-weight: normal; }
    .st-tags { display: flex; flex-wrap: wrap; gap: 3px; padding: 6px 10px 0; }
    .st-tags span { font-weight: 800; font-size: var(--fs-xs); padding: 1px 6px; border-radius: 7px; color: var(--ro-blue-2); background: var(--ro-panel-2); border: 1px solid var(--ro-line); }
    .talent-name { display: block; margin: 8px 10px 0; color: var(--ro-blue-2); }
    .st-desc { padding: 7px 10px; }
    /* 標籤欄依最長標籤取寬且不換行；數值欄吃剩餘寬度並可換行。 */
    /* 若用 1fr auto，過長的數值（例如暴擊階級分布）會把標籤擠成一字一行。 */
    .st-rows { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 3px 8px; margin: 0 10px 8px; padding-top: 5px; border-top: 1px solid var(--ro-line); }
    dt { color: var(--ro-muted); white-space: nowrap; }
    dd { margin: 0; color: var(--ro-blue-3); font-weight: 700; text-align: end; overflow-wrap: anywhere; }
    h3 { margin: 0 10px; padding-top: 5px; border-top: 1px solid var(--ro-line); font-size: var(--fs-xs); color: var(--ro-blue-2); }
    .st-talents { list-style: none; padding-inline: 10px; }
    .st-talents li { margin-bottom: 3px; }
    .st-talents b { color: var(--ro-blue-3); }
    ul { margin: 3px 0 8px; padding-inline: 24px 10px; }
  `,
})
export class SkillTooltipComponent {
  readonly data = input.required<SkillTooltipData>();
  readonly anchor = input.required<HTMLElement>();
  readonly placement = input<'above' | 'below'>('below');
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly i18n = inject(TranslateService);

  /** 為技能、道具與既有續玩資料查詢目前語系的顯示文字。 */
  protected label(source: string, args?: TranslationArgs): string {
    return this.i18n.translate(source, args);
  }

  private readonly assets = inject(AssetManifestService);
  private readonly skill = computed(() => getSkill(this.data().id));

  protected readonly name = computed(() => this.label(this.data().nameKey ?? this.skill()?.name ?? this.data().id));
  protected readonly originalName = computed(() => {
    const key = this.skill()?.originalNameKey;
    if (!key) return '';
    const name = this.i18n.t(key);
    return name === this.name() ? '' : name;
  });
  protected readonly icon = computed(() => {
    const manifest = this.assets.manifest();
    const icon = this.skill()?.icon;
    return this.data().icon || (manifest && icon ? resolveManifestIconUrl(manifest, icon) : null);
  });
  /** 靜態入口從技能規格取數值，戰鬥入口優先使用局內數值。 */
  protected readonly rows = computed(() => this.data().rows ?? baseSkillTooltipRows(
    this.data().id, this.i18n.locale(), (key, args) => this.label(key, args),
  ));

  protected readonly description = computed(() => this.data().descriptionKey
    || skillTooltipDescription(this.data().id, this.placement() === 'above' ? 'battle' : 'general'));
  protected readonly tags = computed(() => {
    const tags = (this.data().tags ?? getSkillTags(this.data().id)).map((tag) => SKILL_TAG_LABEL_KEYS[tag]);
    return this.data().id.startsWith('atk_') ? [...tags, 'skill.tooltip.basicAttack'] : tags;
  });
  protected readonly subtitle = computed(() => {
    const data = this.data();
    const skill = this.skill();
    const type = SKILL_TYPE_WIKI_META.find((row) => row.type === (data.type ?? skill?.type))?.labelKey;
    const category = data.id.startsWith('atk_') ? 'skill.tooltip.basicAttack' : skill?.kind === SkillKind.Passive ? 'skill.picker.passive' : type ?? 'skill.picker.active';
    return [this.label(data.categoryKey ?? category),
      data.id.startsWith('atk_') && type ? this.label(type) : '',
      this.label('skill.picker.level', { n: data.level ?? 1 })].filter(Boolean).join(' · ');
  });

  /** 在 Angular 完成繪製後，依提示的實際尺寸定位。 */
  constructor() {
    afterRenderEffect(() => {
      this.data();
      this.layout();
    });
  }

  /** 依目前縮放與視窗空間更新位置。支援 Popover 時將提示移到頂層。 */
  layout(): void {
    const anchor = this.anchor();
    const view = anchor.ownerDocument.defaultView;
    if (!view) return;
    const element = this.element.nativeElement;
    if (readRoAnchoredTooltipZoom(anchor) !== null) {
      layoutRoTooltip(anchor, element, this.placement());
      return;
    }
    element.style.removeProperty('--ro-tooltip-zoom');
    element.style.maxWidth = '';
    element.style.maxHeight = '';
    element.style.overflowY = '';
    if (typeof element.showPopover === 'function') {
      if (!element.matches(':popover-open')) element.showPopover();
    } else {
      element.removeAttribute('popover');
    }

    element.style.width = '';
    element.style.zoom = '';
    const trigger = anchor.getBoundingClientRect();
    const viewport = { width: view.innerWidth, height: view.innerHeight };
    let box = element.getBoundingClientRect();
    const scale = element.offsetWidth > 0 ? box.width / element.offsetWidth : 1;
    const placeAbove = this.placement() === 'above';
    const gap = placeAbove ? 10 : 8;
    const fits = () => trigger.top - box.height - gap >= 8 || trigger.bottom + gap + box.height <= viewport.height - 8;
    if (placeAbove && !fits()) {
      element.style.width = Math.min(box.width * 2, viewport.width - 16) / scale + 'px';
      box = element.getBoundingClientRect();
    }
    let { left, top } = placeRoTooltip(trigger, box, viewport, scale, this.placement(), gap);
    if (placeAbove && !fits()) {
      const right = viewport.width - trigger.right - gap;
      const leftSpace = trigger.left - gap;
      const x = right >= box.width + 8 || right >= leftSpace
        ? Math.min(viewport.width - box.width - 8, trigger.right + gap)
        : trigger.left - gap - box.width;
      left = Math.max(8, x) / scale;
      top = Math.max(8, Math.min(viewport.height - box.height - 8, trigger.top + (trigger.height - box.height) / 2)) / scale;
    }
    element.style.left = left + 'px';
    element.style.top = top + 'px';
  }
}
