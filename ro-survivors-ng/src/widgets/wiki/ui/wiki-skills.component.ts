import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { castTimeSeconds, initialStats, RUN_SKILL_SLOTS } from '@entities/character';
import { getFirstJobs, getJob, getSecondJobs, type JobDef } from '@entities/job';
import {
  CARD_PROJECTILE_CAP,
  CARD_TARGET_CAP,
  getJobSkillPool,
  getSkill,
  SKILL_TAG_LABEL_KEYS,
  SKILL_TYPE_WIKI_META,
  SKILL_WIKI_DESC_KEYS,
  SKILL_WIKI_TARGET_INFO,
  type SkillDef,
  type SkillUpgradeAspect,
} from '@entities/skill';
import { getJobTalents } from '@entities/talent';
import { AssetManifestService, resolveAssetUrl } from '@shared/lib/assets';
import { formatLocale, TranslatePipe, TranslateService } from '@shared/lib/i18n';

const ASPECT_LABEL_KEYS: Readonly<Record<SkillUpgradeAspect, string>> = {
  dmg: 'daño',
  cd: 'enfriamiento',
  area: 'área',
  reach: 'alcance',
  count: 'cantidad',
  targets: 'objetivos',
  pierce: 'probabilidad de perforar',
  speed: 'velocidad',
  duration: 'duración',
  effect: 'efecto',
};

const FIRST_JOBS = getFirstJobs().filter(({ tier }) => tier !== 'extended');
const SECOND_JOBS = FIRST_JOBS.flatMap((job) => getSecondJobs(job.id));

/** 劍士技能的百科顯示資料取自原作 `PT` 與 `ET`。 */
const SWORDSMAN_WIKI_META: Readonly<Partial<Record<string, Pick<SkillDef, 'type' | 'tags'>>>> = {
  bash: { type: 'single', tags: ['melee', 'single', 'physical', 'neutral'] },
  magnum: { type: 'aoe', tags: ['aura', 'area', 'melee', 'physical', 'fire'] },
  sword_dance: { type: 'aoe', tags: ['aura', 'area', 'melee', 'physical', 'neutral'] },
  shield_bash: { type: 'projectile', tags: ['melee', 'projectile', 'pierce', 'physical', 'neutral'] },
  provoke: { type: 'control', tags: ['aura', 'area', 'neutral'] },
  demoralizing_shout: { type: 'control', tags: ['aura', 'area', 'melee', 'physical', 'neutral'] },
  endure: { type: 'buff', tags: ['buff'] },
  hp_recovery: { type: 'buff', tags: ['buff'] },
};

interface SkillJobTab {
  readonly key: string;
  readonly job: JobDef;
  readonly name: string;
  readonly icon: string;
}

function buildJobTabs(): readonly SkillJobTab[] {
  const toTab = (job: JobDef, female = false): SkillJobTab => {
    const key = female ? 'dancer' : job.id;
    const name = female ? (job.nameF ?? job.name) : job.name;
    const icon = job.rank === 2 ? `job_${key}` : (getSkill(job.start)?.icon ?? 'sm_bash');
    return { key, job, name, icon };
  };
  return [
    ...FIRST_JOBS.map((job) => toTab(job)),
    ...SECOND_JOBS.flatMap((job) => (job.nameF ? [toTab(job), toTab(job, true)] : [toTab(job)])),
  ];
}

function ownSkillIds(job: JobDef): readonly string[] {
  if (job.rank === 1) return getJobSkillPool(job.id);
  return [...new Set(getJobTalents(job.id).flatMap(({ learn }) => (learn ? [learn] : [])))];
}

/** 百科技能章（對齊原作 `B9` 與 `J9`）：運作方式、類型強化表、投射物／貫穿提示與全職業技能檢視。 */
@Component({
  selector: 'ro-wiki-skills',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  templateUrl: './wiki-skills.component.html',
  styleUrl: './wiki-skills.component.css',
})
export class WikiSkillsComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  protected readonly selectedJobKey = signal<string>('swordsman');
  protected readonly jobTabs = buildJobTabs();
  protected readonly skillSlotArgs = { 0: RUN_SKILL_SLOTS[1], 1: RUN_SKILL_SLOTS[2] };
  protected readonly projectileTipArgs = { 0: CARD_PROJECTILE_CAP, 1: CARD_TARGET_CAP };

  protected readonly typeRows = computed(() =>
    SKILL_TYPE_WIKI_META.map((row) => ({
      type: row.type,
      labelKey: row.labelKey,
      aspectsText: row.aspects.map((aspect) => this.i18n.translate(ASPECT_LABEL_KEYS[aspect])).join(' · '),
    })),
  );

  protected readonly selectedJob = computed(
    () => this.jobTabs.find((tab) => tab.key === this.selectedJobKey()) ?? this.jobTabs[0],
  );

  protected readonly inheritedBannerArgs = computed(() => {
    const tab = this.selectedJob();
    const base = tab.job.base ? getJob(tab.job.base) : undefined;
    if (!base) return null;
    return {
      0: this.i18n.translate(tab.name),
      1: this.i18n.translate(base.name),
    };
  });

  protected readonly skillCards = computed(() => {
    const tab = this.selectedJob();
    const ids = ownSkillIds(tab.job);
    const baseDex = initialStats().dex;
    return ids.flatMap((id) => {
      const skill = getSkill(id);
      if (!skill) return [];
      const wikiMeta = SWORDSMAN_WIKI_META[id];
      const type = skill.type ?? wikiMeta?.type;
      const typeLabel = type
        ? this.i18n.translate(SKILL_TYPE_WIKI_META.find((m) => m.type === type)?.labelKey ?? type)
        : '';
      const castLabel = this.formatCastLabel(skill, baseDex);
      const subtitle = castLabel ? (typeLabel ? `${typeLabel} · ${castLabel}` : castLabel) : typeLabel;
      const tags = (skill.tags ?? wikiMeta?.tags ?? []).map((tag) => this.i18n.translate(SKILL_TAG_LABEL_KEYS[tag] ?? tag));
      const descKey = SKILL_WIKI_DESC_KEYS[skill.id] ?? skill.desc ?? '';
      const targetHtml = this.formatTargetHtml(skill.id);
      return [{ id: skill.id, name: skill.name, icon: skill.icon, subtitle, tags, descKey, targetHtml }];
    });
  });

  protected iconUrl(icon: string): string {
    return resolveAssetUrl(`icons/${icon}.png`, this.assets.base());
  }

  private formatCastLabel(skill: SkillDef, dex: number): string {
    if (!skill.cast) return '';
    const baseCast = skill.cast.mode === 'area' ? 5 : 2;
    const seconds = castTimeSeconds(baseCast, skill.cast.mode, dex, 0);
    if (seconds <= 0) return this.i18n.translate('Casteo instantáneo');
    const formatted = (Math.round(seconds * 10) / 10).toLocaleString(formatLocale(this.i18n.locale(), 'interface'));
    return `${this.i18n.translate('Casteo')} ${formatted} s`;
  }

  /** 對齊原作 `J9(skillId)` 的目標數提示字串。 */
  private formatTargetHtml(skillId: string): string | null {
    const info = SKILL_WIKI_TARGET_INFO[skillId];
    if (!info) return null;
    if (info === 'area') return this.i18n.translate('todos los enemigos de su área, sin tope');
    if (info === 'pierce') return this.i18n.translate('atraviesa a todos los que encuentra a su paso, sin tope');
    if (info.grows) {
      if (info.cardMax > 0) {
        return this.i18n.translate('<b>{0}</b> al aprenderla; las cartas suman hasta +{1} y los talentos, aparte', {
          0: info.n,
          1: info.cardMax,
        });
      }
      return this.i18n.translate('<b>{0}</b> al aprenderla; los talentos suman más (las cartas no)', {
        0: info.n,
      });
    }
    return this.i18n.translate('<b>{0}</b> (las cartas no suman más)', { 0: info.n });
  }
}
