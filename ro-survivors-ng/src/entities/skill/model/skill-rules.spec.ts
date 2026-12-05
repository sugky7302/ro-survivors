import { describe, expect, it } from 'vitest';
import { effectValue, getJobSkillPool, getSkill, hasTag, skillsByKind } from './skill-rules';

describe('skill-rules', () => {
  it('收錄 179 種技能（active 84 / basic 64 / passive 29 / companion 2）', () => {
    expect(skillsByKind('active')).toHaveLength(84);
    expect(skillsByKind('basic')).toHaveLength(64);
    expect(skillsByKind('passive')).toHaveLength(29);
    expect(skillsByKind('companion')).toHaveLength(2);
  });

  it('getSkill 以內部 id 查詢，含名稱與圖示', () => {
    const charge = getSkill('charge_attack');
    expect(charge?.name).toBe('Charge Attack');
    expect(charge?.icon).toBe('kn_chargeatk');
    expect(charge?.kind).toBe('active');
    expect(charge?.cd).toBe(9);
    expect(charge?.type).toBe('single');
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
    const effect = { key: 'stun', label: 'Aturdimiento', base: 0.8, step: 0.15, fmt: 's' as const };
    expect(effectValue(effect, 1)).toBeCloseTo(0.8);
    expect(effectValue(effect, 3)).toBeCloseTo(1.1);
    const haste = { key: 'haste', label: 'Celeridad', base: 25, step: 4, max: 60, fmt: 'n' as const };
    expect(effectValue(haste, 20)).toBe(60);
  });
});
