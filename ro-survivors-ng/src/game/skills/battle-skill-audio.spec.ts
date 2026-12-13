import { describe, expect, it } from 'vitest';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import {
  BASIC_HIT_VOLUME,
  battleSkillHitSound,
  SKILL_CAST_VOLUME,
  SKILL_HIT_VOLUME,
  skillCastVolume,
  skillHitVolume,
  thunderstormImpactSound,
} from './battle-skill-audio';

describe('技能音效音量規則（使用者 2026-12-08：所有技能的出手與命中都要加大）', () => {
  it('技能出手聲以 0.6 為基準，比原本的 0.35～0.5 大聲，且依素材 RMS 正規化', () => {
    expect(SKILL_CAST_VOLUME).toBe(0.6);
    // 出手聲一律不比原本小（原本呼叫點是 0.35～0.5）。
    for (const [sound, old] of [['ef_firearrow', 0.5], ['ef_endure', 0.5], ['ef_bash', 0.5], ['ef_beginspell', 0.4]] as const) {
      expect(skillCastVolume(sound, old), sound).toBeGreaterThanOrEqual(old);
    }
    // 安靜的素材（ef_bash 實測 −21.6 dBFS）補更多增益。
    expect(skillCastVolume('ef_bash')).toBeGreaterThan(skillCastVolume('ef_hit2'));
    // 不論素材多小聲都不超過 1。
    for (const sound of ['ef_bash', 'bs_refinesuccess', 'water_spray']) {
      expect(skillCastVolume(sound)).toBeLessThanOrEqual(1);
    }
  });

  it('技能命中聲以 0.5 為基準，普攻命中固定 0.3', () => {
    expect(SKILL_HIT_VOLUME).toBe(0.5);
    expect(BASIC_HIT_VOLUME).toBe(0.3);
    expect(battleSkillHitSound('atk_sword', 0, 'hit_sword')?.volume).toBe(BASIC_HIT_VOLUME);
    expect(battleSkillHitSound('atk_bow', 0)?.volume).toBe(BASIC_HIT_VOLUME);
    expect(battleSkillHitSound('frost_nova', 0)?.volume).toBeGreaterThan(BASIC_HIT_VOLUME);
  });

  it('每個技能的命中增益都大於普攻命中增益', () => {
    for (const skillId of Object.keys(ACTIVE_SKILL_SPECS)) {
      const explicit = ACTIVE_SKILL_SPECS[skillId]?.hit?.['sound'];
      const hit = battleSkillHitSound(skillId, 0, typeof explicit === 'string' ? explicit : undefined);
      if (!hit) continue;
      if (skillId.startsWith('atk_')) {
        expect(hit.volume, skillId).toBe(BASIC_HIT_VOLUME);
        continue;
      }
      expect(hit.volume, skillId).toBeGreaterThan(BASIC_HIT_VOLUME);
    }
    // 雷暴術落雷也走同一條命中規則。
    expect(thunderstormImpactSound(0).volume).toBeGreaterThan(BASIC_HIT_VOLUME);
  });

  it('手杖命中聲不再與火箭術共用 ef_firehit，改用較輕的 ef_hit2', () => {
    const rod = battleSkillHitSound('atk_rod', 0);
    expect(rod?.sound).toBe('ef_hit2');
    expect(rod?.sound).not.toBe('ef_firehit');
    // 火箭術命中聲仍是火系音效。
    expect(battleSkillHitSound('firebolt', 0, 'ef_firehit')?.sound).toBe('ef_firehit');
  });

  it('拳刃和元素注入普攻沿用各自的命中聲規則', () => {
    expect(battleSkillHitSound('atk_katar', 0)).toBeUndefined();
    expect(battleSkillHitSound('atk_infused', 0, undefined, 'wind')).toEqual({
      sound: 'hit_fist1', volume: BASIC_HIT_VOLUME, limit: 4,
    });
  });

  it('命中音量不會低於原本的 0.3，也不會超過 1', () => {
    for (const skillId of Object.keys(ACTIVE_SKILL_SPECS)) {
      const explicit = ACTIVE_SKILL_SPECS[skillId]?.hit?.['sound'];
      const hit = battleSkillHitSound(skillId, 0, typeof explicit === 'string' ? explicit : undefined);
      if (!hit) continue;
      expect(hit.volume, skillId).toBeGreaterThanOrEqual(0.3);
      expect(hit.volume, skillId).toBeLessThanOrEqual(1);
    }
  });
});
