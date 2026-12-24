import { NgTemplateOutlet } from '@angular/common';
import { displayRows, indexedAffixes } from '../model/affix-display';
import { ChangeDetectionStrategy, Component, computed, inject, input, model, output } from '@angular/core';
import type { GearInstance } from '@game/inventory';
import { RoButtonDirective, RoGearIconComponent } from '@web/ui/controls';
import { fixedAffixCount } from '@web/ui/item';
import { compactRange } from './forge-range';
import { gearAffixText } from './affix-text';
import {
  FORGE_QUALITIES, type ForgeQuality, GearEffectKind, getGearEffect, materializeGearUpgrade,
  type GearAffix, type GearUpgradeDraft,
} from '@game/equipment';
import type { JobId } from '@game/jobs';
import { computeGearInstanceScore } from '@web/ui/inspect-gear';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';

/** 品質升階工作台：左側預覽，右側選擇效果並確認。父視窗負責驗證並儲存。 */
@Component({
  selector: 'ro-blacksmith-upgrade-panel',
  imports: [NgTemplateOutlet, TranslatePipe, RoButtonDirective, RoGearIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './blacksmith-upgrade-panel.component.html',
  styleUrls: ['./blacksmith-bench.css', './blacksmith-upgrade-panel.component.css'],
})
export class BlacksmithUpgradePanelComponent {
  private readonly i18n = inject(TranslateService);
  readonly draft = input.required<GearUpgradeDraft<GearInstance>>();
  readonly forgeDust = input.required<number>();
  readonly kafra = input.required<number>();
  readonly job = input.required<JobId>();
  readonly name = input('');
  readonly saving = input(false);
  readonly confirm = output<void>();
  readonly choices = model.required<Readonly<Record<string, number>>>();

  protected readonly indexedAffixes = indexedAffixes;
  protected readonly addedFixed = computed(() => displayRows(this.draft().addedFixed, affix => affix));
  protected readonly previewRows = computed(() => {
    const { rows, gear } = this.draft();
    // 舊裝備首次升階時，報價會在實例詞綴前補入基底的固定屬性。
    const innate = rows.length - (gear.affixes?.length ?? 0);
    return displayRows(rows, row => row.before, innate + fixedAffixCount(gear));
  });
  protected readonly gameplay = GearEffectKind.Gameplay;
  protected readonly effectDefinition = getGearEffect;
  protected readonly currentScore = computed(() => computeGearInstanceScore(this.draft().gear, this.job()));
  protected readonly upgradedScore = computed(() => {
    const promoted = materializeGearUpgrade(this.draft(), this.choices());
    return promoted ? computeGearInstanceScore(promoted, this.job()) : undefined;
  });

  protected readonly missingDust = computed(() => this.draft().dust - this.forgeDust());
  protected readonly missingKafra = computed(() => this.draft().kafra - this.kafra());
  /** 尚未選擇的項目名稱。全部選齊時為空字串。 */
  protected readonly stillNeeded = computed(() => {
    const { affixes, effects } = this.draft();
    const open = (id: string, options: readonly unknown[]) => options[this.choices()[id] ?? -1] === undefined;
    return [
      ...affixes.filter(group => open(group.id, group.options)).map(() => 'needAffix'),
      ...effects.filter(group => open(group.id, group.options))
        .map(group => group.id === GearEffectKind.Gameplay ? 'needGameplay' : 'needMinor'),
    ].map(key => this.i18n.t('npc.blacksmith.upgrade.' + key)).join(' · ');
  });
  /** 資源足夠且每組選齊才可確認。 */
  protected readonly ready = computed(() =>
    this.missingDust() <= 0 && this.missingKafra() <= 0 && !this.stillNeeded());

  /** 依原裝備的詞綴規則格式化報價數值，避免重複套用精煉倍率。 */
  protected affixText(affix: GearAffix): string {
    return gearAffixText(this.draft().gear, affix, this.i18n);
  }

  /** 格式化可重擲的上下限。顯示結果相同時只列一個值。 */
  protected affixRange(low: GearAffix, high: GearAffix): string {
    return compactRange(this.affixText(low), this.affixText(high),
      (min, max) => this.i18n.t('npc.blacksmith.upgrade.range', { min, max }));
  }

  /** 以正式品質名稱顯示升階目標。 */
  protected qualityName(quality: number): string {
    return this.i18n.t('equipment.forge.quality.' + FORGE_QUALITIES[quality as ForgeQuality].key);
  }

  /** 每組保留一個候選，讓預覽與送交確認的選擇相同。 */
  protected choose(id: string, index: number): void {
    this.choices.update((choices) => ({ ...choices, [id]: index }));
  }
}
