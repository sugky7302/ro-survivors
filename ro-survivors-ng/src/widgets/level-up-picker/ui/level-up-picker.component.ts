import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  RUN_LEVEL_CARD_CHOICES, RUN_LEVEL_DAMAGE_PER_LEVEL, RUN_LEVEL_HP_PER_LEVEL, RUN_SKILL_SLOTS,
} from '@entities/character';
import { getRarityHexColor } from '@entities/item';
import { getSkill } from '@entities/skill';
import { formatLocale, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { PICKER_SKILL_COPY } from '../model/picker-skill-copy';
import type { PickerChoiceView, PickerView } from '../model/picker-view';

/** 原作 ml、Gw 與 h4 的升級選卡呈現。選項、重抽、放逐與專注都交給戰鬥控制器。 */
@Component({
  selector: 'level-up-picker',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:keydown)': 'onKeydown($event)' },
  templateUrl: './level-up-picker.component.html',
  styleUrl: './level-up-picker.component.css',
})
export class LevelUpPickerComponent {
  private readonly i18n = inject(TranslateService);

  readonly picker = input.required<PickerView>();
  readonly choose = output<number>();
  readonly reroll = output<void>();
  readonly banish = output<number>();
  readonly focus = output<number>();
  readonly autoSelectSkills = output<void>();

  protected readonly isLevelPicker = computed(() => {
    const source = this.picker().source;
    return !source || source === 'level' || source === 'bank';
  });

  protected readonly cards = computed(() => this.picker().choices.map((choice) => this.buildCard(choice)));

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

  protected showPerk(perk: 'reroll' | 'banish' | 'focus', remaining: number): boolean {
    return (this.picker().perkLimits?.[perk] ?? remaining) > 0;
  }

  protected enableAutoSelect(): void {
    if (this.isLevelPicker() && this.picker().canAutoSelectSkills) this.autoSelectSkills.emit();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!/^\d$/.test(event.key)) return;
    const index = Number(event.key) - 1;
    if (index < 0 || index >= RUN_LEVEL_CARD_CHOICES || !this.picker().choices[index]) return;
    event.preventDefault();
    this.choose.emit(index);
  }

  protected iconUrl(icon: string): string {
    if (icon.startsWith('/') || icon.startsWith('assets/')) return icon;
    if (icon.startsWith('icons/') || icon.startsWith('items/') || icon.startsWith('runitems/')) return 'assets/' + icon;
    if (/^\d+$/.test(icon)) return 'assets/items/' + icon + '.png';
    return 'assets/icons/' + icon + '.png';
  }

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

    return {
      ...choice,
      isNewSkill,
      badgeKey: choice.badgeKey ?? (isNewSkill ? 'Habilidad' : undefined),
      freshKey: choice.freshKey ?? (isNewSkill ? '¡NUEVA!' : undefined),
      title, subtitle, lines,
      color: isNewSkill ? '#7fb2ff' : (choice.rarity ?? 0) <= 0 ? '#9aa6c4' : getRarityHexColor(choice.rarity),
      actionable: kind !== 'heal' && choice.titleKey !== 'Carne',
    };
  }
}
