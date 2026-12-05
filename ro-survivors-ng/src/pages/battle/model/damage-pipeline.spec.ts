import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';

import {
  EMPTY_BUFF_SNAPSHOT,
  applyHitStatuses,
  computeMonsterDamageToPlayer,
  computeSkillDamage,
  computeSkillPower,
  createEmptyMonsterStatuses,
  tickMonsterStatuses,
} from './damage-pipeline';
import { ACTIVE_SKILL_SPECS } from './data/skill-specs.data';
import { computeBattleStats } from './player-init';

function buildFixture(job: 'swordsman' | 'mage' = 'swordsman', promotion?: 'knight') {
  const base = createCharacter(
    { name: 'Tester', job, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'dmg-test', createdAt: 1, characters: [] },
  );
  const character = {
    ...base,
    stats: { str: 25, agi: 10, vit: 15, int: 25, dex: 15, luk: 10 },
    ...(promotion ? { promotion } : {}),
  };
  return computeBattleStats({
    character,
    stash: normalizeAccountStash({}),
    runLevel: 1,
    passives: {},
    runItems: {},
  });
}

describe('damage-pipeline 傷害與狀態管線', () => {
  it('computeSkillPower 區分物理／魔法與普攻 basicExp 指數縮減', () => {
    const { derived } = buildFixture('swordsman');
    const bashPow = computeSkillPower(ACTIVE_SKILL_SPECS['bash']!, derived);
    const basicPow = computeSkillPower(ACTIVE_SKILL_SPECS['atk_sword']!, derived);
    expect(bashPow).toBeGreaterThan(basicPow);
    expect(basicPow).toBeGreaterThan(1);
  });

  it('computeSkillDamage 支援元素相剋（1.5x / 0.75x）、暴擊與非簡易模式 Boss 減傷', () => {
    const { stats, derived } = buildFixture('mage');
    const statuses = createEmptyMonsterStatuses();

    // 火打地（fabre 為 earth）→ 1.5x；火打火（drops 為 fire）→ 0.75x
    const fireVsEarth = computeSkillDamage({
      rawDamage: 100,
      skillId: 'firebolt',
      isBasic: false,
      element: 'fire',
      stats,
      derived,
      buffs: EMPTY_BUFF_SNAPSHOT,
      playerJobId: 'mage',
      lowHp: false,
      playerStill: false,
      comboDmgMult: 1,
      easyMode: false,
      monsterDefId: 'fabre',
      monsterIsBoss: false,
      monsterIsElite: false,
      monsterStatuses: statuses,
      rng: () => 0.5, // variance = 1.0, no crit
    });

    const fireVsFire = computeSkillDamage({
      rawDamage: 100,
      skillId: 'firebolt',
      isBasic: false,
      element: 'fire',
      stats,
      derived,
      buffs: EMPTY_BUFF_SNAPSHOT,
      playerJobId: 'mage',
      lowHp: false,
      playerStill: false,
      comboDmgMult: 1,
      easyMode: false,
      monsterDefId: 'drops',
      monsterIsBoss: false,
      monsterIsElite: false,
      monsterStatuses: statuses,
      rng: () => 0.5,
    });

    expect(fireVsEarth.elementMult).toBe(1.5);
    expect(fireVsFire.elementMult).toBe(0.75);
    expect(fireVsEarth.amount).toBe(Math.round(fireVsFire.amount * 2));

    // 必定暴擊（rng = 0 → variance = 0.9, crit = true）
    const critHit = computeSkillDamage({
      rawDamage: 100,
      skillId: 'firebolt',
      isBasic: false,
      element: 'neutral',
      stats,
      derived,
      buffs: EMPTY_BUFF_SNAPSHOT,
      playerJobId: 'mage',
      lowHp: false,
      playerStill: false,
      comboDmgMult: 1,
      easyMode: false,
      monsterDefId: 'lunatic',
      monsterIsBoss: false,
      monsterIsElite: false,
      monsterStatuses: statuses,
      rng: () => 0,
    });
    expect(critHit.crit).toBe(true);
    expect(critHit.amount).toBeGreaterThan(130);

    // Boss 技能倍率（firebolt = 0.4）在非簡易模式生效、簡易模式不生效
    const bossNormal = computeSkillDamage({
      rawDamage: 100,
      skillId: 'firebolt',
      isBasic: false,
      element: 'neutral',
      stats,
      derived,
      buffs: EMPTY_BUFF_SNAPSHOT,
      playerJobId: 'mage',
      lowHp: false,
      playerStill: false,
      comboDmgMult: 1,
      easyMode: false,
      monsterDefId: 'mastering',
      monsterIsBoss: true,
      monsterIsElite: false,
      monsterStatuses: statuses,
      rng: () => 0.5,
    });
    const bossEasy = computeSkillDamage({
      rawDamage: 100,
      skillId: 'firebolt',
      isBasic: false,
      element: 'neutral',
      stats,
      derived,
      buffs: EMPTY_BUFF_SNAPSHOT,
      playerJobId: 'mage',
      lowHp: false,
      playerStill: false,
      comboDmgMult: 1,
      easyMode: true,
      monsterDefId: 'mastering',
      monsterIsBoss: true,
      monsterIsElite: false,
      monsterStatuses: statuses,
      rng: () => 0.5,
    });
    expect(bossNormal.amount).toBe(Math.round(bossEasy.amount * 0.4));
  });

  it('computeMonsterDamageToPlayer 正確處理閃避、凱巫佩、護盾吸收與 DEF/DR', () => {
    const { stats } = buildFixture('swordsman');
    const customStats = { ...stats, armor: 10, def: 80, damageReduction: 0.25, flee: 0.2 };

    // 凱巫佩充能優先完全閃避
    const kaupeRes = computeMonsterDamageToPlayer({
      rawDamage: 100,
      stats: customStats,
      buffs: { ...EMPTY_BUFF_SNAPSHOT, kaupeCharges: 2 },
      shield: 0,
      rng: () => 0.99,
    });
    expect(kaupeRes.consumedKaupe).toBe(true);
    expect(kaupeRes.hpDamage).toBe(0);

    // 命中計算：(100 - 10) * (1 - 0.25) * (1 - 0.5) = 33.75 -> 34，護盾吸收 20 剩 14
    const hitRes = computeMonsterDamageToPlayer({
      rawDamage: 100,
      stats: customStats,
      buffs: EMPTY_BUFF_SNAPSHOT,
      shield: 20,
      rng: () => 0.99,
    });
    expect(hitRes.dodged).toBe(false);
    expect(hitRes.shieldAbsorbed).toBe(20);
    expect(hitRes.hpDamage).toBe(14);
  });

  it('applyHitStatuses 與 tickMonsterStatuses 正確結算 0.5 秒 DoT 且 Boss 免疫硬控', () => {
    const { stats, derived } = buildFixture('swordsman');
    const normalStatuses = createEmptyMonsterStatuses();
    const bossStatuses = createEmptyMonsterStatuses();

    applyHitStatuses({
      statuses: normalStatuses,
      hitDamage: 120,
      crit: false,
      skillId: 'envenom',
      hitFlags: { stun: 2, poison: 0.5, bleed: 0.3, burn: 0.3 },
      stats,
      derived,
      lowHp: false,
      monsterIsBoss: false,
      rng: () => 0.5,
    });
    applyHitStatuses({
      statuses: bossStatuses,
      hitDamage: 120,
      crit: false,
      skillId: 'envenom',
      hitFlags: { stun: 2, freeze: 2, poison: 0.5 },
      stats,
      derived,
      lowHp: false,
      monsterIsBoss: true,
      rng: () => 0.5,
    });

    expect(normalStatuses.stunMs).toBe(2000);
    expect(bossStatuses.stunMs).toBe(0);
    expect(bossStatuses.freezeMs).toBe(0);

    const ticks = tickMonsterStatuses({
      statuses: normalStatuses,
      dtMs: 500,
      stats,
      derived,
      buffs: EMPTY_BUFF_SNAPSHOT,
      monsterIsBoss: false,
      easyMode: false,
      rng: () => 0.5,
    });
    expect(ticks.map((t) => t.status).sort()).toEqual(['bleed', 'burn', 'poison']);
    expect(ticks.every((t) => t.amount > 0)).toBe(true);
  });
});
