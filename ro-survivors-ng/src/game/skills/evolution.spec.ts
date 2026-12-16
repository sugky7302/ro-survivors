import { describe, expect, it } from 'vitest';

import { buildEvolutionChoice, rollLevelUpChoices, type LevelPickerRollContext } from '../progression/level-up-options';
import { EVOLUTION_PAIRS } from './evolution-pairs.catalog';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import {
  applyCastCards, eligibleEvolution, evolvedPartner, evolvedPartners, EVOLVE_AREA, EVOLVE_DAMAGE, EVOLVE_EFFECT, EVOLVE_MAX_PER_RUN,
} from './mechanic-cards.catalog';
import { applySkillUpgrade, createRuntimeSkillSlot } from './skill-executor';
import type { JobId } from '../jobs/job.constants';

function slotAt(id: string, level: number) {
  const slot = createRuntimeSkillSlot(id, false);
  slot.level = level;
  return slot;
}

function context(skills: ReturnType<typeof createRuntimeSkillSlot>[]): LevelPickerRollContext {
  return {
    jobId: 'mage' as JobId, maxSkills: 5, learnedTalentSkills: [], hasShield: false,
    slots: skills.map(s => s.id), activeSkills: skills, passiveRanks: {}, discovery: 0, easyMode: false,
    banishedIds: new Set(), focusedIds: new Set(), rng: () => 0.5,
  };
}

describe('進化配對', () => {
  it('每個職業兩組，招式都存在，且同一組不重複', () => {
    expect(EVOLUTION_PAIRS).toHaveLength(34);
    expect(new Set(EVOLUTION_PAIRS.map(pair => pair.id)).size).toBe(34);
    for (const { skills } of EVOLUTION_PAIRS) {
      expect(skills[0]).not.toBe(skills[1]);
      for (const id of skills) expect(ACTIVE_SKILL_SPECS[id], id).toBeDefined();
    }
  });
});

describe('進化卡', () => {
  it('兩招都達 Lv.8 才可進化，缺一招或等級不足都不行', () => {
    const volcano = slotAt('volcano', 8);
    expect(eligibleEvolution([volcano])).toBeUndefined();
    const deluge = slotAt('deluge', 7);
    expect(eligibleEvolution([volcano, deluge])).toBeUndefined();
    deluge.level = 8;
    expect(eligibleEvolution([volcano, deluge])?.pair.id).toBe('sage.elements');
  });

  it('取得後兩招各加傷害並互指搭檔，之後不再出現', () => {
    const volcano = slotAt('volcano', 8);
    const deluge = slotAt('deluge', 8);
    const choice = buildEvolutionChoice(context([volcano, deluge]))!;
    expect(choice.effect).toBe(EVOLVE_EFFECT);
    applySkillUpgrade(volcano, { aspect: 'effect', rarity: 4, amount: 0, effect: EVOLVE_EFFECT, effectArgs: { partner: 'deluge' } });
    applySkillUpgrade(deluge, { aspect: 'effect', rarity: 4, amount: 0, effect: EVOLVE_EFFECT, effectArgs: { partner: 'volcano' } });
    expect(volcano.mods.dmg).toBeCloseTo(EVOLVE_DAMAGE);
    expect(volcano.mods.area).toBeCloseTo(EVOLVE_AREA);
    expect(deluge.mods.dmg).toBeCloseTo(EVOLVE_DAMAGE);
    expect(evolvedPartner(volcano)).toBe('deluge');
    expect(eligibleEvolution([volcano, deluge])).toBeUndefined();
    expect(buildEvolutionChoice(context([volcano, deluge]))).toBeUndefined();
  });

  it('施放一招時搭檔剩餘冷卻減半，基本攻擊不受影響', () => {
    const volcano = slotAt('volcano', 8);
    const deluge = slotAt('deluge', 8);
    const basic = createRuntimeSkillSlot('atk_book', true);
    applySkillUpgrade(volcano, { aspect: 'effect', rarity: 4, amount: 0, effect: EVOLVE_EFFECT, effectArgs: { partner: 'deluge' } });
    deluge.cooldownMs = 8000; basic.cooldownMs = 600;
    applyCastCards([volcano, deluge, basic], 'volcano', () => 0.99);
    expect(deluge.cooldownMs).toBe(4000);
    expect(basic.cooldownMs).toBe(600);
  });

  it('每局最多進化兩次', () => {
    const pairs = [['volcano', 'deluge'], ['hindsight', 'abracadabra'], ['meteor_storm', 'fire_pillar']] as const;
    const slots = pairs.flatMap(([a, b]) => [slotAt(a, 8), slotAt(b, 8)]);
    for (let i = 0; i < EVOLVE_MAX_PER_RUN; i++) {
      const found = eligibleEvolution(slots)!;
      const [first, second] = found.slots;
      applySkillUpgrade(first, { aspect: 'effect', rarity: 4, amount: 0, effect: EVOLVE_EFFECT, effectArgs: { partner: second.id } });
      applySkillUpgrade(second, { aspect: 'effect', rarity: 4, amount: 0, effect: EVOLVE_EFFECT, effectArgs: { partner: first.id } });
    }
    expect(eligibleEvolution(slots)).toBeUndefined();
  });

  it('遠征升級在可進化時保證提供進化卡', () => {
    const volcano = slotAt('volcano', 8);
    const deluge = slotAt('deluge', 8);
    const ctx = {
      ...context([volcano, deluge]), expedition: { core: 'volcano', banished: [], pool: [] },
    } as unknown as LevelPickerRollContext;
    for (let i = 0; i < 20; i++) {
      const choices = rollLevelUpChoices({ ...ctx, rng: () => i / 20 });
      expect(choices.some(c => c.effect === EVOLVE_EFFECT)).toBe(true);
    }
  });
});

describe('兩組配對共用一招（詩人、跆拳）', () => {
  const evolve = (first: ReturnType<typeof slotAt>, second: ReturnType<typeof slotAt>) => {
    applySkillUpgrade(first, { aspect: 'effect', rarity: 4, amount: 0, effect: EVOLVE_EFFECT, effectArgs: { partner: second.id } });
    applySkillUpgrade(second, { aspect: 'effect', rarity: 4, amount: 0, effect: EVOLVE_EFFECT, effectArgs: { partner: first.id } });
  };

  it.each([
    ['bard', ['dissonance', 'lullaby', 'lokis_veil']],
    ['taekwon', ['tornado_kick', 'roundhouse', 'heel_drop']],
  ])('%s 兩組配對都能依序進化', (_job, ids) => {
    const slots = ids.map(id => slotAt(id, 8));
    const first = eligibleEvolution(slots)!;
    evolve(...first.slots);
    const second = eligibleEvolution(slots)!;
    expect(second).toBeDefined();
    expect(second.pair.id).not.toBe(first.pair.id);
    evolve(...second.slots);
    expect(eligibleEvolution(slots)).toBeUndefined();
  });

  it('共用招只加一次傷害，並與兩個搭檔連動冷卻', () => {
    const shared = slotAt('dissonance', 8);
    const lullaby = slotAt('lullaby', 8);
    const veil = slotAt('lokis_veil', 8);
    evolve(shared, lullaby);
    evolve(shared, veil);
    expect(shared.mods.dmg).toBeCloseTo(EVOLVE_DAMAGE);
    expect(evolvedPartners(shared)).toEqual(['lullaby', 'lokis_veil']);
    lullaby.cooldownMs = 8000; veil.cooldownMs = 6000;
    applyCastCards([shared, lullaby, veil], 'dissonance', () => 0.99);
    expect(lullaby.cooldownMs).toBe(4000);
    expect(veil.cooldownMs).toBe(3000);
  });
});
