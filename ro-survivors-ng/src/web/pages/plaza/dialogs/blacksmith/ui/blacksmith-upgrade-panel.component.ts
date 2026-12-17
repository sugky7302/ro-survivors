import { displayRows, indexedAffixes } from '../model/affix-display';
import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import type { GearInstance } from '@game/inventory';
import { fixedAffixCount, formatAffix, formatSlotGearAffix } from '@web/ui/item';
import {
  FORGE_QUALITIES, type ForgeQuality, GearEffectKind, getGearEffect, materializeGearUpgrade,
  readForgeState, type GearAffix, type GearUpgradeDraft,
} from '@game/equipment';
import type { JobId } from '@game/jobs';
import { computeGearInstanceScore } from '@web/ui/inspect-gear';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';

/** 呈現正式升階報價。控制項只更新選擇，父視窗負責驗證並儲存。 */
@Component({
  selector: 'ro-blacksmith-upgrade-panel',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './blacksmith-upgrade-panel.component.html',
  styleUrl: './blacksmith-upgrade-panel.component.css',
})
export class BlacksmithUpgradePanelComponent {
  private readonly i18n = inject(TranslateService);
  readonly draft = input.required<GearUpgradeDraft<GearInstance>>();
  readonly forgeDust = input.required<number>();
  readonly kafra = input.required<number>();
  readonly job = input.required<JobId>();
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

  /** 依原裝備的詞綴規則格式化報價數值，避免重複套用精煉倍率。 */
  protected affixText(affix: GearAffix): string {
    const gear = this.draft().gear;
    const format = gear.affixPoolRules !== undefined && !readForgeState(gear)
      ? formatSlotGearAffix : formatAffix;
    return format(affix, 1, (key, args) => this.i18n.t(key, args),
      (id) => `skill.${localeKeySegment(id)}.name`);
  }

  /** 格式化可重擲的上下限。顯示結果相同時只列一個值。 */
  protected affixRange(low: GearAffix, high: GearAffix): string {
    const min = this.affixText(low);
    const max = this.affixText(high);
    return min === max ? min : this.i18n.t('npc.blacksmith.upgrade.range', { min, max });
  }

  /** 以正式品質名稱顯示升階目標。 */
  protected qualityName(quality: ForgeQuality): string {
    return this.i18n.t('equipment.forge.quality.' + FORGE_QUALITIES[quality].key);
  }

  /** 每組保留一個候選，讓預覽與送交確認的選擇相同。 */
  protected choose(id: string, index: number): void {
    this.choices.update((choices) => ({ ...choices, [id]: index }));
  }
}
