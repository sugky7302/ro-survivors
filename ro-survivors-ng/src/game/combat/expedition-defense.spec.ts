import { describe, expect, it } from 'vitest';
import { computeLoadoutStats } from '../characters/stats/battle-stat-projection';
import { ForgeQuality } from '../equipment/forge.constants';
import { rollForgePilot } from '../equipment/forge.rules';
import { normalizeAccountStash } from '../inventory/account-stash';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import { legacyExpedition } from '../testing/legacy-expedition';
import { computeMonsterDamageToPlayer, computeSkillDamage, createEmptyMonsterStatuses, EMPTY_BUFF_SNAPSHOT } from './damage-pipeline';
import { monsterHitModifiers } from './monster-hit';

describe('新制實戰攻防與配裝來源', () => {
  const { first, setup } = legacyExpedition();
  const character = { ...first, equipped: {} };
  const { stats, derived } = computeLoadoutStats({ character, stash: normalizeAccountStash({}) });
  const hit = {
    rawDamage: 100, stats: { ...stats, armor: 0, def: 0, mdef: 0, damageMult: 1, damageReduction: 0 },
    derived, buffs: EMPTY_BUFF_SNAPSHOT, playerJobId: 'swordsman', shield: 0,
    skillId: 'bash', element: 'neutral', monsterDefId: 'poring', monsterStatuses: createEmptyMonsterStatuses(),
    lowHp: false, playerStill: false, isBasic: false, monsterIsBoss: false, monsterIsElite: false,
    easyMode: true, comboDmgMult: 1, rng: () => 0.5,
  };

  it('雙持威力強化同組相加，在技能加算之後乘入一次', () => {
    const dual = { ...character, job: 'assassin' as const, promotion: 'assassin' as const, equipped: { weapon: 'a', shield: 'b' } };
    const inventory = [1207, 1219].map((itemId, i) => ({
      uid: i ? 'b' : 'a', itemId, cards: [], baseProgress: { tier: 3, fp: 14, branch: 'power' } as const,
    }));
    const [base, boosted] = [0, 10].map(refine => computeLoadoutStats({
      character: dual, stash: normalizeAccountStash({ inventory: inventory.map(item => ({ ...item, refine })) }),
    }).stats);
    expect(boosted.damageMult / base.damageMult).toBeCloseTo(1.12, 6);
    const roll = computeSkillDamage({ ...hit, stats: boosted, modifiers: { details: true, increased: 0.3 } });
    expect(roll.factors?.independent).toBeCloseTo(1.12);
    expect(roll.factors?.additive).toBeCloseTo(base.damageMult + 0.3);
  });

  it('等級雙防按物魔拆分，破甲及無視物防不削弱魔防與抗性', () => {
    const attack = { ...hit, monsterLevel: 200, element: 'neutral' };
    expect(computeSkillDamage(attack).amount).toBe(50);
    expect(computeSkillDamage({ ...attack, skillId: 'firebolt' }).amount).toBe(67);
    expect(computeSkillDamage({ ...attack, skillId: 'advanced_soul_rend' }).amount).toBe(58);
    const broken = { ...attack, monsterStatuses: { ...attack.monsterStatuses, shadowStacks: 5 } };
    expect(computeSkillDamage(broken).amount).toBe(67);
    const modifiers = { ignoreDef: 0.5, target: { resistances: { neutral: 0.25 } } };
    expect(computeSkillDamage({ ...broken, modifiers }).amount).toBe(60);
    expect(computeSkillDamage({ ...broken, modifiers, skillId: 'firebolt' }).amount).toBe(50);
  });

  it('首領魔法和火系遠攻走魔防，卡片與其他抗性合計封頂', () => {
    const incoming = { ...hit, stats: { ...hit.stats, def: 100, mdef: 300 }, expandedContent: true };
    expect(computeMonsterDamageToPlayer(incoming).hpDamage).toBe(50);
    const wind = monsterHitModifiers('Thunderstorm');
    expect(computeMonsterDamageToPlayer({ ...incoming, modifiers: wind }).hpDamage).toBe(25);
    const fire = monsterHitModifiers(undefined, 'greatest_general');
    expect(computeMonsterDamageToPlayer({ ...incoming, modifiers: fire }).hpDamage).toBe(25);
    const mixed = computeMonsterDamageToPlayer({
      ...incoming, modifiers: { ...fire, ignoreMdef: 1, target: { resistances: { fire: 0.5 } } },
      expandedCardDefenseModifiers: [{ kind: 'elementResist', target: 'fire', value: 0.5 }],
    });
    expect(mixed.hpDamage).toBe(25);
  });

  it('正式受擊依來源區分物理、法術，真實傷害跳過雙防', () => {
    const sim = new DefaultBattleSimulator();
    sim.init({ ...setup, character, rng: () => 0.5 });
    sim.stats = { ...hit.stats, def: 100, mdef: 300 };
    sim.hp = 1000;
    sim.hurtPlayer(100, undefined, false, undefined, { melee: true });
    expect(sim.hp).toBe(950);
    sim.invulnMs = 0;
    sim.hurtPlayer(100, undefined, false, undefined, { kind: 'boss', skillKey: 'Thunderstorm' });
    expect(sim.hp).toBe(925);
    sim.invulnMs = 0;
    sim.hurtPlayer(100, undefined, true);
    expect(sim.hp).toBe(825);
  });

  it('幽靈波利啟用念防禦，無屬性魔法與物理減傷不重疊', () => {
    const equipped = computeLoadoutStats({ character: { ...character, equipped: { armor: 'ghost' } },
      stash: normalizeAccountStash({ inventory: [{ uid: 'ghost', itemId: 2357, cards: [4047] }] }) });
    expect(equipped.stats.ghostDefense).toBe(true);
    const incoming = { ...hit, stats: { ...hit.stats, ghostDefense: equipped.stats.ghostDefense } };
    expect(computeMonsterDamageToPlayer(incoming).hpDamage).toBe(65);
    expect(computeMonsterDamageToPlayer({ ...incoming, modifiers: { physicalShare: 0 } }).hpDamage).toBe(65);
    expect(computeMonsterDamageToPlayer({ ...incoming, modifiers: monsterHitModifiers('Thunderstorm') }).hpDamage).toBe(125);
    // 物理 50 × 0.5 × 0.65，魔法 50 × 1.25，兩者合計再四捨五入。
    expect(computeMonsterDamageToPlayer({ ...incoming, stats: { ...incoming.stats, def: 100 },
      modifiers: { physicalShare: 0.5, element: 'fire' } }).hpDamage).toBe(79);
    expect(computeSkillDamage({ ...hit, stats: { ...hit.stats, ghostBonus: 0.1 } }).amount).toBe(110);
  });

  it('保留寵物與舊符文持有紀錄，但不從這兩個來源疊加戰力', () => {
    const hero = { ...character, pet: 'poring', equipped: { shield: 'old' } };
    const old = rollForgePilot({ uid: 'old', itemId: 2104, quality: ForgeQuality.Epic, cards: [] }, () => 0)!;
    const before = computeLoadoutStats({ character: hero, stash: normalizeAccountStash({ inventory: [old] }) });
    const after = computeLoadoutStats({ character: hero, pets: { pets: { poring: { intimacy: 100, acc: true } },
      training: { shared: {}, signatures: {} } },
      stash: normalizeAccountStash({ inventory: [{ ...old, runes: ['poringGel', 'thiefBugShell'] }] }) });
    expect(after.stats).toEqual(before.stats);
  });
});
