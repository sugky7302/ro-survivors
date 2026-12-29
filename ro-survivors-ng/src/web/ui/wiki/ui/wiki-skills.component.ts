import { RoItemIconDirective } from '@web/ui/controls';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { expeditionTiming } from '@game';
import { initialStats } from '@game/characters';
import { getJob, JobId, jobTranslationKey } from '@game/jobs';
import {
  ACTIVE_SKILL_SPECS, CARD_PROJECTILE_CAP, CARD_TARGET_CAP,
  SKILL_TAG_LABEL_KEYS, SkillType, SKILL_TYPE_WIKI_META, SKILL_WIKI_DESC_KEYS,
  SKILL_WIKI_TARGET_INFO, type SkillDef, type SkillUpgradeAspect,
} from '@game/skills';
import { AssetManifestService, resolveAssetUrl } from '@web/adapters/assets';
import { formatLocale, localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { wikiJobSkills } from '../model/wiki-atlas';

const ASPECT_LABEL_KEYS: Readonly<Record<SkillUpgradeAspect, string>> = {
  dmg: 'wiki.skillAspect.dmg',
  cd: 'wiki.skillAspect.cd',
  area: 'wiki.skillAspect.area',
  reach: 'wiki.skillAspect.reach',
  count: 'wiki.skillAspect.count',
  targets: 'wiki.skillAspect.targets',
  pierce: 'wiki.skillAspect.pierce',
  speed: 'wiki.skillAspect.speed',
  duration: 'wiki.skillAspect.duration',
  effect: 'wiki.skillAspect.effect',
};

/** 劍士起始技能在原作百科中顯示的類型。 */
const SWORDSMAN_WIKI_TYPES: Readonly<Partial<Record<string, SkillType>>> = {
  bash: SkillType.Single,
  magnum: SkillType.Aoe,
  sword_dance: SkillType.Aoe,
  shield_bash: SkillType.Projectile,
  provoke: SkillType.Control,
  demoralizing_shout: SkillType.Control,
  endure: SkillType.Buff,
  hp_recovery: SkillType.Buff,
};

/** 百科技能章（對齊原作 `B9` 與 `J9`）：運作方式、類型強化表、投射物／貫穿提示與全職業技能檢視。 */
@Component({
  selector: 'ro-wiki-skills',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoItemIconDirective, NgTemplateOutlet, TranslatePipe],
  templateUrl: './wiki-skills.component.html',
  styleUrl: './wiki-skills.component.css',
})
export class WikiSkillsComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  readonly jobId = input<JobId>(JobId.Swordsman);
  readonly jobName = input<string>();
  readonly showTypes = input(false);
  protected readonly jobTranslationKey = jobTranslationKey;
  protected readonly projectileTipArgs = { 0: CARD_PROJECTILE_CAP, 1: CARD_TARGET_CAP };

  protected readonly typeRows = computed(() =>
    SKILL_TYPE_WIKI_META.map((row) => ({
      type: row.type,
      labelKey: `wiki.skillType.${row.type}`,
      aspectsText: row.aspects.map((aspect) => this.i18n.translate(ASPECT_LABEL_KEYS[aspect])).join(' · '),
    })),
  );

  protected readonly baseJob = computed(() => {
    const base = getJob(this.jobId())?.base;
    return base ? getJob(base) : undefined;
  });

  protected readonly skillCards = computed(() => {
    const base = initialStats();
    return wikiJobSkills(this.jobId()).map(({ skill, source }) => {
      const id = skill.id;
      const type = skill.type ?? SWORDSMAN_WIKI_TYPES[id];
      const typeLabel = type
        ? this.i18n.translate(`wiki.skillType.${type}`)
        : '';
      const castLabel = this.formatCastLabel(skill, base);
      const subtitle = castLabel ? (typeLabel ? `${typeLabel} · ${castLabel}` : castLabel) : typeLabel;
      const tags = skill.tags.map((tag) => this.i18n.translate(SKILL_TAG_LABEL_KEYS[tag]));
      const descKey = SKILL_WIKI_DESC_KEYS[skill.id] ?? skill.desc ?? '';
      const targetHtml = this.formatTargetHtml(skill.id);
      return { id, name: `skill.${localeKeySegment(id)}.name`, icon: skill.icon, subtitle, tags, descKey, targetHtml, source };
    });
  });

  /** 從遊戲素材根目錄解析技能圖示。 */
  protected iconUrl(icon: string): string {
    return resolveAssetUrl(`icons/${icon}.png`, this.assets.base());
  }

  /** 使用出征三段計時與未配點角色的素質。 */
  private formatCastLabel(skill: SkillDef, stats: ReturnType<typeof initialStats>): string {
    if (!skill.cast || !ACTIVE_SKILL_SPECS[skill.id]) return '';
    const seconds = expeditionTiming(skill.id, stats).castMs / 1000;
    if (seconds <= 0) return this.i18n.translate('wiki.guide.instantCast');
    const formatted = seconds.toLocaleString(formatLocale(this.i18n.locale(), 'interface'));
    return `${this.i18n.translate('wiki.guide.cast')} ${formatted} s`;
  }

  /** 對齊原作 `J9(skillId)` 的目標數提示字串。 */
  private formatTargetHtml(skillId: string): string | null {
    const info = SKILL_WIKI_TARGET_INFO[skillId];
    if (!info) return null;
    if (info === 'area') return this.i18n.translate('wiki.guide.everyEnemyInItsAreaNoCap');
    if (info === 'pierce') return this.i18n.translate('wiki.guide.passesThroughEveryEnemyInItsPathNoCap');
    if (info.grows) {
      if (info.cardMax > 0) {
        return this.i18n.translate('wiki.guide.b0BWhenLearnedCardsAddUpTo1TalentsAddOnTop', {
          0: info.n,
          1: info.cardMax,
        });
      }
      return this.i18n.translate('wiki.guide.b0BWhenLearnedTalentsAddMoreCardsDonT', {
        0: info.n,
      });
    }
    return this.i18n.translate('wiki.guide.b0BCardsDonTAddMore', { 0: info.n });
  }
}
