import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TranslateService } from '@shared/lib/i18n';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';
import { effectValue, getJobSkillPool, getSkill, getSkillTags, hasTag, skillsByKind } from './skill-rules';

import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from './skill-specs';
import { skills as SKILLS } from '../data/skills.data.json';
import { SkillTag } from './skill';
import { skillTooltipDescription } from './skill-tooltip';

useLocaleFixtures();

describe('skill-rules', () => {
  it('收錄 181 種技能（active 86 / basic 64 / passive 29 / companion 2）', () => {
    expect(skillsByKind('active')).toHaveLength(86);
    expect(skillsByKind('basic')).toHaveLength(64);
    expect(skillsByKind('passive')).toHaveLength(29);
    expect(skillsByKind('companion')).toHaveLength(2);
  });

  it('getSkill 以內部 id 查詢，含名稱與圖示', () => {
    const charge = getSkill('charge_attack');
    expect(charge?.name).toBe('skill.chargeAttack.name');
    expect(charge?.originalNameKey).toBe('skill.chargeAttack.originalName');
    expect(charge?.icon).toBe('kn_chargeatk');
    expect(charge?.kind).toBe('active');
    expect(charge?.cd).toBe(9);
    expect(charge?.type).toBe('single');
  });

  it('技能原名保留，兩種普攻提示皆使用目前語系', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['skill']);
    await i18n.setLocale('zh-TW');
    expect(i18n.t(getSkill('charge_attack')!.originalNameKey)).toBe('Charge Attack');
    expect(i18n.t(skillTooltipDescription('atk_bow'))).toBe('向最近的敵人射出一支箭。');
    expect(i18n.t(skillTooltipDescription('atk_bow', 'battle'))).toBe('向最近的敵人射出一支箭。');
    await i18n.setLocale('en');
    expect(i18n.t(skillTooltipDescription('atk_bow', 'battle'))).toBe('Fires an arrow at the nearest enemy.');
  });

  it('基本武器攻擊（basic）收錄職業起始技能', () => {
    for (const id of ['bash', 'firebolt', 'double_strafe', 'mammonite', 'envenom', 'heal', 'tornado_kick', 'shuriken', 'triple_action']) {
      expect(getSkill(id)?.kind).toBe('basic');
    }
  });

  it('hasTag 判斷標籤', () => {
    const skill = getSkill('brandish_spear');
    expect(skill && hasTag(skill, 'physical')).toBe(true);
    expect(skill && hasTag(skill, 'fire')).toBe(false);
  });

  it('getJobSkillPool 回傳一轉職業的技能池', () => {
    expect(getJobSkillPool('swordsman')).toEqual(['bash', 'magnum', 'sword_dance', 'shield_bash', 'provoke', 'demoralizing_shout', 'endure', 'hp_recovery']);
    expect(getJobSkillPool('taekwon')).toContain('tornado_kick');
  });

  it('effectValue 依 rank 線性成長，有 max 時夾到上限', () => {
    const effect = { key: 'stun', label: 'skill.effectLabel.stun', base: 0.8, step: 0.15, fmt: 's' as const };
    expect(effectValue(effect, 1)).toBeCloseTo(0.8);
    expect(effectValue(effect, 3)).toBeCloseTo(1.1);
    const haste = { key: 'haste', label: 'skill.effectLabel.haste', base: 25, step: 4, max: 60, fmt: 'n' as const };
    expect(effectValue(haste, 20)).toBe(60);
  });
});

describe('技能標籤完整性', () => {
  it('技能目錄和武器普通攻擊都有元素及攻擊型態標籤', () => {
    const known = new Set(Object.values(SkillTag));
    const elements = new Set<SkillTag>([
      SkillTag.Neutral, SkillTag.Fire, SkillTag.Water, SkillTag.Wind,
      SkillTag.Earth, SkillTag.Holy, SkillTag.Ghost,
    ]);
    const modes = new Set<SkillTag>([
      SkillTag.Single, SkillTag.Area, SkillTag.Melee, SkillTag.RangedStrike,
      SkillTag.Projectile, SkillTag.Ground, SkillTag.Aura, SkillTag.Persistent,
      SkillTag.Multi, SkillTag.Burst, SkillTag.Buff, SkillTag.Orbit,
    ]);
    const ids = new Set([
      ...SKILLS.map(({ id }) => id),
      ...Object.keys(ACTIVE_SKILL_SPECS),
      ...Object.keys(PASSIVE_SKILL_SPECS),
    ]);
    for (const id of ids) {
      const tags = getSkillTags(id);
      expect(tags.every((tag) => known.has(tag)), id).toBe(true);
      expect(tags.some((tag) => elements.has(tag)), id).toBe(true);
      expect(tags.some((tag) => modes.has(tag)), id).toBe(true);
    }
  });
});
