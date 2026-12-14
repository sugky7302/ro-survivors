import { describe, expect, it } from 'vitest';
import { advancementFor } from '../characters/advancement';
import { physicalShare } from '../combat/damage-pipeline';
import { TALENT_CATALOG, TALENT_JOB_META } from '../talents/talents.catalog';
import { ADVANCED_SKILLS } from './advanced-skills.catalog';
import { jobSkillIds } from './expedition-catalog';
import { expeditionTiming } from './skill-executor';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import { skillTooltipDescription } from './skills.rules';

describe('職業技能目錄', () => {
  it('每個職業不投點也能按專精取得技能，進階主副專精只取本人路線', () => {
    const reachable = new Set<string>();
    expect(Object.keys(TALENT_JOB_META)).toHaveLength(23);
    for (const { id: job, rank } of Object.values(TALENT_JOB_META)) {
      const own = jobSkillIds(job);
      for (const spec of [0, 1, 2]) {
        const normal = jobSkillIds(job, { job, spec });
        expect(normal.some(id => ACTIVE_SKILL_SPECS[id]), job).toBe(true);
        expect(normal.some(id => ADVANCED_SKILLS.has(id))).toBe(false);
        for (const id of normal) reachable.add(id);
        for (const gender of ['m', 'f']) {
          const profile = { job, spec, secondarySpec: (spec + 1) % 3, look: { gender } };
          const advancedJob = advancementFor(profile);
          const ids = jobSkillIds(job, { ...profile, advancedJob });
          for (const id of ids) reachable.add(id);
          for (const node of Object.values(TALENT_CATALOG)) {
            if (node.job !== job || !node.learn) continue;
            const route = ADVANCED_SKILLS.get(node.learn);
            expect(own).toContain(node.learn);
            expect(normal.includes(node.learn), node.id).toBe(!route && (rank === 1 || spec === node.branch));
            const allowed = !route || !!advancedJob && route.routes.includes(advancedJob);
            const branch = rank === 1 || spec === node.branch || !!advancedJob && profile.secondarySpec === node.branch;
            expect(ids.includes(node.learn), node.id).toBe(allowed && branch);
          }
        }
      }
    }
    for (const skill of Object.values(ACTIVE_SKILL_SPECS)) {
      const { id, dmgBase, dmgScale } = skill;
      if (!id.startsWith('atk_')) expect(reachable.has(id), id).toBe(true);
      expect(skillTooltipDescription(id), id).toBeTruthy();
      const times = expeditionTiming(id, { dex: 0, int: 0 });
      for (const n of [dmgBase, dmgScale, times.castMs, times.actionMs, times.cooldownMs]) {
        expect(Number.isFinite(n) && n >= 0, id).toBe(true);
      }
    }
  });

  it('六招混合技能按指定比例拆分物理與魔法', () => {
    const mixed = Object.values(ACTIVE_SKILL_SPECS).filter(skill => skill.tags.includes('hybrid'));
    expect(Object.fromEntries(mixed.map(({ id }) => [id, physicalShare(id)]))).toEqual({
      arcane_shot: 0.7, fire_arrow: 0.7, advanced_magic_crasher: 0.3,
      advanced_soul_rend: 0.5, advanced_acid_bomb: 0.5, advanced_sphere_mine: 0.5,
    });
  });
});
