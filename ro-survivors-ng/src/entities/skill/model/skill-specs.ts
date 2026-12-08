import source from '../data/skill-specs.data.json';
import legacySources from '../../../../public/locales/en-us/skill.json';
import { restoreCatalogSource } from '@shared/lib/i18n';
import type { ActiveSkillSpec, PassiveSkillSpec } from './skill-specs.schema';

export type { ActiveSkillArchetype, ActiveSkillSpec, PassiveSkillSpec, SkillEffectParam, SkillHitFlags } from './skill-specs.schema';

/** 原作主動技能規格，沿用相容名稱供戰鬥、選卡與重播組字。 */
export const ACTIVE_SKILL_SPECS = restoreCatalogSource(
  source.active as unknown as Readonly<Record<string, ActiveSkillSpec>>, 'skill', legacySources,
);

/** 原作被動技能規格，依內部識別碼查找屬性成長。 */
export const PASSIVE_SKILL_SPECS = restoreCatalogSource(
  source.passive as Readonly<Record<string, PassiveSkillSpec>>, 'skill', legacySources,
);
