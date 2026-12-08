import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output } from '@angular/core';
import {
  RUN_LEVEL_CARD_CHOICES, RUN_LEVEL_DAMAGE_PER_LEVEL, RUN_LEVEL_HP_PER_LEVEL, RUN_SKILL_SLOTS,
} from '@entities/character';
import { getRarityByIndex } from '@entities/item';
import { chestCardCopy, chestItemIcon, runItemTooltip } from '@entities/run-item';
import { deityEffectTexts, getSkill, SkillTooltipDirective } from '@entities/skill';
import { formatLocale, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoQualityTooltipDirective } from '@shared/ui';
import { PICKER_SKILL_COPY } from '../model/picker-skill-copy';
import type { PickerChoiceView, PickerView } from '../model/picker-view';

/** 原作 ml、Gw 與 _b 的選卡呈現。所有選卡操作都交給戰鬥控制器。 */
@Component({
  selector: 'level-up-picker',
  imports: [TranslatePipe, RoQualityTooltipDirective, SkillTooltipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:keydown)': 'onKeydown($event)' },
  templateUrl: './level-up-picker.component.html',
  styleUrls: ['./level-up-picker.component.css', './level-up-picker-chest.css'],
})
export class LevelUpPickerComponent {
  private readonly i18n = inject(TranslateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly picker = input.required<PickerView>();
  readonly choose = output<number>();
  readonly reroll = output<void>();
  readonly rerollCard = output<number>();
  readonly banish = output<number>();
  readonly banishUpgrade = output<number>();
  readonly focus = output<number>();
  readonly autoSelectSkills = output<void>();
  readonly autoSelectChests = output<void>();
  readonly deitySlot = output<void>();

  protected readonly isLevelPicker = computed(() => {
    const source = this.picker().source;
    return !source || source === 'level' || source === 'bank';
  });

  protected readonly isChestPicker = computed(() => this.picker().source === 'chest');
  protected readonly showAutoChests = computed(() => this.isChestPicker() && this.picker().canAutoSelectChests === true);

  protected readonly cards = computed(() => this.picker().choices.map((choice) =>
    this.isChestPicker() ? this.buildChestCard(choice) : this.buildCard(choice),
  ));

  protected readonly titleKey = computed(() => {
    if (this.isLevelPicker()) return '¡Level Up!';
    switch (this.picker().source) {
      case 'chest': return 'Cofre del tesoro';
      case 'deity': return 'Elige tu Deity';
      case 'shrine': return 'Santuario';
      default: return 'Elige una habilidad';
    }
  });

  protected readonly subtitleKey = computed(() => {
    const view = this.picker();
    if (this.isLevelPicker()) {
      const slots = view.skillSlots;
      const hasFreeSlot = slots ? slots.learned.length < RUN_SKILL_SLOTS[slots.jobRank]
        : this.cards().some((card) => card.isNewSkill);
      return hasFreeSlot ? 'Elige una habilidad' : 'Mejora una habilidad';
    }
    if (view.source === 'chest') {
      return view.chestCost === undefined ? 'Elige una pieza' : 'Elige una pieza · −{cost} zeny';
    }
    return '';
  });

  protected readonly chestArgs = computed(() => ({ cost: this.picker().chestCost ?? 0 }));

  protected readonly gainArgs = computed(() => {
    const level = this.picker().level;
    if (!this.isLevelPicker() || level === undefined) return null;
    const number = new Intl.NumberFormat(formatLocale(this.i18n.locale(), 'interface'), { maximumFractionDigits: 1 });
    return { n: level, d: number.format(RUN_LEVEL_DAMAGE_PER_LEVEL * 100), h: number.format(RUN_LEVEL_HP_PER_LEVEL * 100) };
  });

  protected readonly skillBar = computed(() => {
    const slots = this.picker().skillSlots;
    if (!this.isLevelPicker() || !slots) return null;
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

  protected showPerk(perk: keyof NonNullable<PickerView['perkLimits']>, remaining: number): boolean {
    return (this.picker().perkLimits?.[perk] ?? remaining) > 0;
  }

  protected enableAutoSelect(): void {
    if (this.isLevelPicker() && this.picker().canAutoSelectSkills) this.autoSelectSkills.emit();
    if (this.showAutoChests()) this.autoSelectChests.emit();
  }

  /** 點卡片或按數字鍵時送出選擇。 */
  protected pick(index: number): void {
    this.choose.emit(index);
  }

  /** 讓數字鍵啟動畫面上的選卡按鈕，沿用點擊音效和選取行為。 */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!/^\d$/.test(event.key)) return;
    const index = Number(event.key) - 1;
    if (index < 0 || index >= RUN_LEVEL_CARD_CHOICES || !this.picker().choices[index]) return;
    event.preventDefault();
    this.host.nativeElement.querySelector<HTMLButtonElement>(`button.pk-card[data-index="${index}"]`)?.click();
  }

  protected iconUrl(icon: string): string {
    if (icon.startsWith('/') || icon.startsWith('assets/')) return icon;
    if (icon.startsWith('icons/') || icon.startsWith('items/') || icon.startsWith('runitems/')) return 'assets/' + icon;
    if (/^\d+$/.test(icon)) return 'assets/items/' + icon + '.png';
    return 'assets/icons/' + icon + '.png';
  }

  /** 將寶箱項目的既有品質套用到卡片外框及品質標籤。 */
  private buildChestCard(choice: PickerChoiceView) {
    const itemId = choice.targetId ?? choice.id.split(':')[1];
    const item = this.chestBar()?.slots.find((slot) => slot.state === 'filled' && slot.itemId === itemId);
    const quality = getRarityByIndex(choice.rarity);
    const copy = chestCardCopy(itemId, choice.descriptionArgs?.['value'], item?.values ?? [],
      (key) => this.i18n.translate(key));
    const name = this.i18n.translate(choice.titleKey);
    const typeKey = copy?.typeKey ?? choice.subKey;
    const title = item ? name + ' +' + ((item.level ?? 0) + 1) : name;
    const lines = choice.lines?.length ? choice.lines : copy?.lines ?? [];
    const icon = chestItemIcon(itemId, choice.icon);
    const tooltip = copy ? runItemTooltip({
      slot: copy.slot,
      title,
      icon: this.iconUrl(icon),
      quality: quality.index,
      lines,
      stacks: (item?.values?.length ?? 0) + 1,
    }, (key, args) => this.i18n.translate(key, args)) : null;
    return {
      ...choice,
      icon,
      isNewSkill: false,
      badgeKey: quality.name,
      freshKey: item ? undefined : '¡NUEVO!',
      title,
      subtitle: typeKey ? this.i18n.translate(typeKey) : '',
      lines, tooltip,
      quality: quality.index,
      actionable: true,
    };
  }

  /** 將一般選卡的品質與內容組合成顯示資料。 */
  private buildCard(choice: PickerChoiceView) {
    const [kind, id] = choice.id.split(':');
    const skillId = choice.targetId ?? id;
    const isNewSkill = this.isLevelPicker() &&
      (kind === 'new' || kind === 'passive' || choice.freshKey === '¡NUEVA!');
    const skill = isNewSkill && skillId ? getSkill(skillId) : undefined;
    const source = isNewSkill && skillId ? PICKER_SKILL_COPY[skillId] : undefined;
    const title = this.i18n.translate(choice.titleKey);
    const originalName = skill && skill.name !== title ? '(' + skill.name + ')' : '';
    const typeKey = source?.typeKey ?? choice.subKey;
    const subtype = typeKey ? this.i18n.translate(typeKey, choice.descriptionArgs) : '';
    const subtitle = [originalName, subtype].filter(Boolean).join(' · ');
    const descriptionKey = source?.descriptionKey ?? choice.descriptionKey;
    const lines = choice.lines?.length ? choice.lines
      : descriptionKey && descriptionKey !== '¡NUEVA!' && descriptionKey !== typeKey
        ? [this.i18n.translate(descriptionKey, choice.descriptionArgs)] : [];

    const quality = getRarityByIndex(choice.rarity).index;
    const deityRank = Number(choice.descriptionArgs?.['n'] ?? 1);
    const tooltip = kind === 'deity' && skillId ? runItemTooltip({
      slot: 'skill',
      title,
      quality,
      icon: this.iconUrl(choice.icon),
      lines: deityEffectTexts(skillId, deityRank).map((key) => this.i18n.translate(key)),
      stacks: deityRank,
    }, (key, args) => this.i18n.translate(key, args)) : this.picker().isTower ? {
      title, quality,
      body: {
        subtitle: subtitle || this.i18n.translate('hud.runTooltip.towerUpgrade'),
        icon: this.iconUrl(choice.icon),
        lines,
      },
    } : null;

    return {
      ...choice,
      isNewSkill,
      badgeKey: choice.badgeKey ?? (isNewSkill ? 'Habilidad' : undefined),
      freshKey: choice.freshKey ?? (isNewSkill ? '¡NUEVA!' : undefined),
      title, subtitle, lines, tooltip,
      quality,
      actionable: kind !== 'heal' && choice.titleKey !== 'Carne',
    };
  }
}
