import { RoItemIconDirective } from '@web/ui/controls';
import {
  ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, OnDestroy, OnInit, output, signal,
} from '@angular/core';
import {
  RUN_LEVEL_CARD_CHOICES, RUN_LEVEL_DAMAGE_PER_LEVEL, RUN_LEVEL_HP_PER_LEVEL, RUN_SKILL_SLOTS,
} from '@game/characters';
import { FORGE_QUALITIES, ForgeQuality } from '@game/equipment';
import { getRarityByIndex } from '@web/shared/rarity';
import { chestCardCopy, chestItemIcon, runItemTooltip } from '@web/ui/run-item';
import { SkillTooltipDirective } from '@web/ui/skill';
import { getSkill } from '@game/skills';
import { formatLocale, TranslatePipe, TranslateService, type TranslationArgs } from '@web/adapters/locale';
import { RoQualityTooltipDirective, StatDeltaRowsComponent } from '@web/ui/controls';
import { PICKER_SKILL_COPY } from '../model/picker-skill-copy';
import type { PickerChoiceView, PickerView } from '../model/picker-view';

/**
 * 選單出現動畫（使用者 2026-12-08 的要求）。
 * 卡片由 0.6 倍放大、依序轉正並淡入；動畫期間不接受點卡與 1–3 快捷鍵，避免誤觸。
 */
const CARD_ENTER_MS = 320;
/** 卡片之間的出現間隔（毫秒）。 */
const CARD_STAGGER_MS = 70;
/** 開啟「減少動態效果」時只保留的淡入時間（毫秒）。 */
const REDUCED_MOTION_MS = 150;

/** 原作 ml、Gw 與 _b 的選卡呈現。所有選卡操作都交給戰鬥控制器。 */
@Component({
  selector: 'level-up-picker',
  imports: [RoItemIconDirective, TranslatePipe, RoQualityTooltipDirective, SkillTooltipDirective, StatDeltaRowsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:keydown)': 'onKeydown($event)' },
  templateUrl: './level-up-picker.component.html',
  styleUrls: [
    './level-up-picker.component.css',
    './level-up-picker-chest.css',
    './level-up-picker-aura.css',
    './level-up-picker-effects.css',
  ],
})
export class LevelUpPickerComponent implements OnInit, OnDestroy {
  private readonly i18n = inject(TranslateService);

  /** 為技能、道具與既有續玩資料查詢目前語系的顯示文字。 */
  private label(source: string, args?: TranslationArgs): string {
    return this.i18n.translate(source, args);
  }

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private revealTimer?: ReturnType<typeof setTimeout>;

  readonly picker = input.required<PickerView>();
  readonly choose = output<number>();
  readonly reroll = output<void>();
  readonly rerollCard = output<number>();
  readonly banish = output<number>();
  readonly banishUpgrade = output<number>();
  readonly focus = output<number>();
  readonly autoSelectSkills = output<void>();
  readonly autoSelectChests = output<void>();

  /** 優秀以上的卡片顯示品質光暈。 */
  protected readonly auraMinimumQuality = ForgeQuality.Uncommon;

  /** 使用者開啟「減少動態效果」時，直接呈現靜態畫面。 */
  protected readonly reducedMotion =
    this.host.nativeElement.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    === true;

  /** 出現動畫還沒播完；期間點卡片與 1–3 快捷鍵都不會有反應。 */
  protected readonly revealing = signal(true);

  /** 卡片動畫時長與間隔，同時提供給 CSS 變數（`--pk-card-ms`、`--pk-stagger-ms`）。 */
  protected readonly cardEnterMs = `${CARD_ENTER_MS}ms`;
  protected readonly cardStaggerMs = `${CARD_STAGGER_MS}ms`;

  /** 等最後一張卡播完才開放操作。靜態模式只保留短暫的誤觸防護。 */
  ngOnInit(): void {
    const cards = Math.max(1, this.picker().choices.length);
    const totalMs = this.reducedMotion
      ? REDUCED_MOTION_MS
      : CARD_ENTER_MS + (cards - 1) * CARD_STAGGER_MS;
    this.revealTimer = setTimeout(() => this.revealing.set(false), totalMs);
  }

  /** 選單被關掉時取消尚未到期的計時器。 */
  ngOnDestroy(): void {
    if (this.revealTimer !== undefined) clearTimeout(this.revealTimer);
  }

  /** 卡片出現前的起始旋轉：左邊 −8°、右邊 +8°，中間 −4°（只有一張時 −4°）。 */
  protected cardRotate(index: number): string {
    const last = this.cards().length - 1;
    if (last <= 0 || (index !== 0 && index !== last)) return '-4deg';
    return index === 0 ? '-8deg' : '8deg';
  }

  protected readonly isLevelPicker = computed(() => {
    const source = this.picker().source;
    return !source || source === 'level' || source === 'bank';
  });

  protected readonly isChestPicker = computed(() => this.picker().source === 'chest');
  protected readonly showAutoChests = computed(() => this.isChestPicker() && this.picker().canAutoSelectChests === true);

  protected readonly cards = computed(() => this.picker().choices.map((choice) =>
    this.isChestPicker() || choice.id.startsWith('run_item:') ? this.buildChestCard(choice) : this.buildCard(choice),
  ));

  protected readonly isTalentPicker = computed(() => {
    const { choices } = this.picker();
    return choices.length > 0 && choices.every(choice => choice.id.startsWith('talent:'));
  });

  protected readonly titleKey = computed(() => {
    if (this.isTalentPicker()) return 'talent.pool.choose';
    if (this.isLevelPicker()) return 'skill.picker.levelUp';
    switch (this.picker().source) {
      case 'chest': return 'skill.picker.treasureChest';
      case 'shrine': return 'skill.picker.sanctuary';
      case 'room': return this.picker().roomTitleKey ?? 'skill.picker.chooseASkill';
      case 'altar': return 'battle.altar.title';
      default: return 'skill.picker.chooseASkill';
    }
  });

  protected readonly subtitleKey = computed(() => {
    if (this.isTalentPicker()) return '';
    const view = this.picker();
    if (this.isLevelPicker()) {
      const slots = view.skillSlots;
      const hasFreeSlot = slots ? slots.learned.length < RUN_SKILL_SLOTS[slots.jobRank]
        : this.cards().some((card) => card.isNewSkill);
      return hasFreeSlot ? 'skill.picker.chooseASkill' : 'skill.picker.upgradeASkill';
    }
    if (view.source === 'altar') return 'battle.altar.subtitle';
    if (view.source === 'chest') {
      return view.chestCost === undefined ? 'skill.picker.chooseAnItem' : 'skill.picker.chooseAPieceCostZeny';
    }
    return '';
  });

  protected readonly subtitleArgs = computed(() => ({
    cost: this.picker().chestCost ?? 0,
  }));

  protected readonly gainArgs = computed(() => {
    const level = this.picker().level;
    if (this.isTalentPicker() || !this.isLevelPicker() || level === undefined) return null;
    const number = new Intl.NumberFormat(formatLocale(this.i18n.locale(), 'interface'), { maximumFractionDigits: 0 });
    const levels = Math.ceil(1 / (RUN_LEVEL_HP_PER_LEVEL * 100));
    return {
      n: level, d: number.format(RUN_LEVEL_DAMAGE_PER_LEVEL * 100),
      h: number.format(RUN_LEVEL_HP_PER_LEVEL * 100 * levels), levels: number.format(levels),
    };
  });

  protected readonly skillBar = computed(() => {
    const slots = this.picker().skillSlots;
    if (this.isTalentPicker() || !this.isLevelPicker() || !slots) return null;
    const limit = RUN_SKILL_SLOTS[slots.jobRank];
    return {
      count: slots.learned.length,
      limit,
      full: slots.learned.length >= limit,
      filled: [
        ...(slots.basic ? [{ ...slots.basic, isBasic: true }] : []),
        ...slots.learned.map((skill) => ({ ...skill, isBasic: false })),
      ],
      empty: Array.from({ length: Math.max(0, limit - slots.learned.length) }),
    };
  });

  protected readonly chestBar = computed(() => {
    const bar = this.picker().chestSlots;
    if (!this.isChestPicker() || !bar) return null;
    const slots = bar.entries
      .filter((slot) => slot.state !== 'hidden')
      .map((slot) => ({ ...slot, icon: chestItemIcon(slot.itemId, slot.icon) }));
    return { slots, count: slots.filter((slot) => slot.state === 'filled').length, capacity: bar.capacity };
  });

  protected readonly cardPerks = computed(() => {
    const { rerollCardsLeft = 0, banishUpsLeft = 0 } = this.picker();
    return {
      rerollCardsLeft,
      banishUpsLeft,
      showReroll: this.showPerk('reroll_card', rerollCardsLeft),
      showBanish: this.showPerk('banish_up', banishUpsLeft),
    };
  });

  /** 依本局提供的使用限制判斷是否顯示操作。 */
  protected showPerk(perk: keyof NonNullable<PickerView['perkLimits']>, remaining: number): boolean {
    return (this.picker().perkLimits?.[perk] ?? remaining) > 0;
  }

  /** 將自動選擇請求交給對應的選單事件。 */
  protected enableAutoSelect(): void {
    if (this.isLevelPicker() && this.picker().canAutoSelectSkills) this.autoSelectSkills.emit();
    if (this.showAutoChests()) this.autoSelectChests.emit();
  }

  /** 點卡片或按數字鍵時送出選擇；出現動畫期間忽略，避免還沒看到卡片就誤選。 */
  protected pick(index: number): void {
    if (this.revealing()) return;
    this.choose.emit(index);
  }

  /** 讓數字鍵啟動畫面上的選卡按鈕，沿用點擊音效和選取行為。 */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (this.revealing()) return;
    if (!/^\d$/.test(event.key)) return;
    const index = Number(event.key) - 1;
    if (index < 0 || index >= RUN_LEVEL_CARD_CHOICES || !this.picker().choices[index]) return;
    event.preventDefault();
    this.host.nativeElement.querySelector<HTMLButtonElement>(`button.pk-card[data-index="${index}"]`)?.click();
  }

  /** 解析選項顯示使用的圖示位置。 */
  protected iconUrl(icon: string): string {
    if (icon.startsWith('icons/room-boost/') || icon.startsWith('icons/room-tracks/')) return icon;
    if (icon.startsWith('/') || icon.startsWith('assets/') || icon.startsWith('talent-icons/')) return icon;
    if (icon.startsWith('icons/') || icon.startsWith('items/') || icon.startsWith('runitems/')) return 'assets/' + icon;
    if (/^\d+$/.test(icon)) return 'assets/items/' + icon + '.png';
    return 'assets/icons/' + icon + '.png';
  }

  /** 將既有選卡資料對齊共用品質名稱，並保留原標籤供舊資料判斷。 */
  private cardRarity(rarity?: number) {
    const { index, name } = getRarityByIndex(rarity);
    return { index, name, qualityKey: `equipment.forge.quality.${FORGE_QUALITIES[index as ForgeQuality].key}` };
  }

  /** 將寶箱項目的既有品質套用到卡片外框及品質標籤。 */
  private buildChestCard(choice: PickerChoiceView) {
    const itemId = choice.targetId ?? choice.id.split(':')[1];
    const item = this.picker().chestSlots?.entries.find((slot) => slot.state === 'filled' && slot.itemId === itemId);
    const quality = this.cardRarity(choice.rarity);
    const copy = chestCardCopy(itemId, choice.descriptionArgs?.['value'], item?.values ?? [],
      (key, args) => this.label(key, args), this.i18n.locale());
    const name = this.label(choice.titleKey);
    const typeKey = copy?.typeKey ?? choice.subKey;
    const title = item ? name + ' +' + ((item.level ?? 0) + 1) : name;
    const lines = choice.lines?.length ? choice.lines : copy?.lines ?? [];
    const effectRows = choice.effectRows?.length ? choice.effectRows : copy?.effectRows ?? [];
    const icon = chestItemIcon(itemId, choice.icon);
    const tooltip = copy ? runItemTooltip({
      slot: copy.slot,
      title,
      icon: this.iconUrl(icon),
      runItemId: itemId,
      quality: quality.index,
      lines,
      effectRows,
      stacks: item?.values?.length ? item.values.length + 1 : undefined,
    }, (key, args) => this.label(key, args)) : null;
    return {
      ...choice,
      runItemId: itemId,
      icon,
      isNewSkill: false,
      qualityKey: quality.qualityKey,
      badgeKey: undefined,
      freshKey: item ? undefined : 'skill.picker.newItem',
      title,
      subtitle: typeKey ? this.label(typeKey) : '',
      lines, effectRows, tooltip,
      quality: quality.index,
      actionable: true,
    };
  }

  /** 將一般選卡的品質與內容組合成顯示資料。 */
  private buildCard(choice: PickerChoiceView) {
    const [kind, id] = choice.id.split(':');
    const skillId = choice.targetId ?? id;
    const isNewSkill = this.isLevelPicker() &&
      (kind === 'new' || kind === 'passive' || choice.freshKey === 'skill.picker.newSkill');
    const skill = isNewSkill && skillId ? getSkill(skillId) : undefined;
    const source = isNewSkill && skillId ? PICKER_SKILL_COPY[skillId] : undefined;
    // 房間擴充卡的標題與格數說明共用同一份報價參數，避免滿軌過濾後編號錯位。
    const title = this.label(choice.titleKey, this.picker().source === 'room' ? choice.descriptionArgs : undefined);
    const sourceName = skill ? this.i18n.t(skill.originalNameKey) : '';
    const originalName = sourceName && sourceName !== title ? '(' + sourceName + ')' : '';
    const typeKey = source?.typeKey ?? choice.subKey;
    const subtype = typeKey ? this.label(typeKey, choice.descriptionArgs) : '';
    const level = choice.fromLevel !== undefined && typeKey === 'skill.picker.level'
      ? this.label('skill.picker.levelChange', { before: choice.fromLevel, after: choice.descriptionArgs?.['n'] ?? choice.fromLevel + 1 })
      : subtype;
    const subtitle = [originalName, level].filter(Boolean).join(' · ');
    const descriptionKey = source?.descriptionKey ?? choice.descriptionKey;
    const effectRows = choice.effectRows ?? [];
    const lines = choice.lines?.length ? choice.lines
      : (isNewSkill || effectRows.length === 0) && descriptionKey && descriptionKey !== 'skill.picker.newSkill' && descriptionKey !== typeKey
          ? [this.label(descriptionKey, choice.descriptionArgs)] : [];

    const hideTalentBadge = kind === 'talent' && choice.badgeKey === 'talent.pool.card' && typeKey === choice.badgeKey;
    const rarity = this.cardRarity(choice.rarity);
    const quality = rarity.index;
    const tooltip = this.picker().isTower ? {
      title, quality,
      body: {
        subtitle: subtitle || this.i18n.translate('hud.runTooltip.towerUpgrade'),
        icon: this.iconUrl(choice.icon),
        lines, effectRows,
      },
    } : null;

    return {
      ...choice,
      runItemId: undefined,
      isNewSkill,
      qualityKey: rarity.qualityKey,
      badgeKey: hideTalentBadge || choice.badgeKey === rarity.name || choice.badgeKey === rarity.qualityKey ? undefined
        : choice.badgeKey ?? (isNewSkill ? 'skill.picker.skill' : undefined),
      freshKey: choice.freshKey ?? (isNewSkill ? 'skill.picker.newSkill' : undefined),
      title, subtitle, lines: tooltip?.body?.lines ?? lines, effectRows, tooltip,
      quality,
      actionable: kind !== 'heal' && choice.titleKey !== 'skill.picker.meat',
    };
  }
}
