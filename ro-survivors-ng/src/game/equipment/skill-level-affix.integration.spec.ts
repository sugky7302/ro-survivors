import { describe, expect, it, vi } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { calculateItemGearScore } from './gearscore.rules';
import type { GearAffix, GearInstance } from './equipment.types';
import type { SkillLevelTarget } from './skill-level-affix.rules';
import { isRunSnapshotV1 } from '../saves/run-session/snapshot-codec';
import { createBattleSimulator } from '../runtime/battle-simulator';
import { BattlePickerChoiceKind } from '../progression/picker-state';
import type { BattleInitConfig } from '../runtime/battle-init';
import { rollDroppedGearInstance } from '../loot/loot-system';
import { createRuntimeSkillSlot } from '../skills/skill-slots';
import { sharedSkillUpgrades } from '../skills/skill-modifiers';
import { computeBattleStats } from '../characters/stats/compute-battle-stats';

/** 兩組樣本使用相同裝備與種子，只更換有效等級詞條。 */
function scenario(target?: SkillLevelTarget, learned?: SkillLevelTarget, enabled = true): BattleInitConfig {
  const character = createCharacter(
    { name: 'Mage', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'skill-affix', createdAt: 1, characters: [] },
  );
  const weapon: GearInstance = {
    uid: 'wand', itemId: 1604, quality: 3, tier: 2, refine: 3, cards: [], affixPoolRules: 1,
    ...(target && { affixes: [{ stat: 'skillLevel', skill: target, value: 1 }] }),
  };
  return {
    character: { ...character, equipped: { weapon: weapon.uid } },
    stash: normalizeAccountStash({ inventory: [{ ...weapon }] }),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
    isStory: true,
    testInitialSkills: learned ? [learned] : [],
    skillLevelAffixRules: enabled,
    rng: () => 0.5,
  };
}

/** 用正常模擬器收集首次施放的實際傷害事件。 */
function firstCast(skill: SkillLevelTarget, target?: SkillLevelTarget) {
  const sim = createBattleSimulator();
  sim.init(scenario(target, skill));
  sim.spawnTestMonster({ defId: 'poring', x: 1340, y: 1200, hp: 100_000, statuses: { stunMs: 10_000 } });
  const amounts: number[] = [];
  let castAt: number | undefined;
  for (let tick = 0; tick < 220; tick++) {
    sim.step(25, { moveX: 0, moveY: 0 });
    for (const event of sim.drainEvents()) {
      if (event.type === 'skill_cast' && event.skillId === skill) castAt ??= tick;
      if (event.type === 'damage' && event.skillId === skill && !event.status) amounts.push(event.amount);
    }
    if (castAt !== undefined && tick - castAt >= 38) break;
  }
  return { sim, amounts };
}

describe('指定技能有效等級詞條', () => {
  it.each([
    ['soul_strike', 3], ['firebolt', 1], ['coldbolt', 1], ['lightning', 1],
  ] as const)('%s 裝備加級提高單段傷害，維持發數', (skill, count) => {
    const plain = firstCast(skill);
    const bonus = firstCast(skill, skill);
    expect(plain.amounts).toHaveLength(count);
    expect(bonus.amounts).toHaveLength(count);
    expect(bonus.amounts[0]).toBeGreaterThan(plain.amounts[0]);
    const info = bonus.sim.getSkillTooltipStats(skill);
    expect(info?.damagePerHit).toBeCloseTo(plain.sim.getSkillTooltipStats(skill)!.damagePerHit * 1.15);
    expect(info?.detail).toContainEqual(expect.objectContaining({ labelKey: 'skill.tooltip.hitsPerTarget', value: count }));
    expect(info?.gearLevel).toEqual({ run: 1, shared: 0, gear: 1, effective: 2, capped: false });
    expect(bonus.sim.getState().player.skills.find(({ id }) => id === skill))
      .toMatchObject({ level: 1, history: [], gearLevel: { effective: 2 } });
  });

  it('多件裝備加級累加，箭術之間不共享等級', () => {
    const config = scenario();
    const { derived } = computeBattleStats({ ...config, runLevel: 1, passives: {}, runItems: {} });
    const fire = createRuntimeSkillSlot('firebolt', false);
    const ice = createRuntimeSkillSlot('coldbolt', false);
    fire.level = 2;
    ice.level = 3;
    const scope = { ...derived, ext: { allColdBolt: 1 }, skillLevelSources: { firebolt: 2 } };
    expect(sharedSkillUpgrades(fire, [fire, ice], scope)).toEqual({
      rank: 4, up: fire.mods, gearLevel: { run: 2, shared: 0, gear: 2, effective: 4, capped: false },
    });
    expect(sharedSkillUpgrades(ice, [fire, ice], scope)).toEqual({ rank: 3, up: ice.mods });
    expect(fire.history).toEqual([]);
    expect(ice.level).toBe(3);
  });

  it('未取得時不授予技能。取得預覽採加值後的等級', () => {
    const sim = createBattleSimulator();
    sim.init(scenario('coldbolt'));
    expect(sim.getState().player.skills.some(({ id }) => id === 'coldbolt')).toBe(false);
    expect(sim.getSkillTooltipStats('coldbolt')).toBeUndefined();
    expect(sim.previewPickerChoice({
      kind: BattlePickerChoiceKind.NewSkill, targetId: 'coldbolt',
    } as Parameters<typeof sim.previewPickerChoice>[0])?.skill?.after.gearLevel).toMatchObject({ run: 1, effective: 2 });
  });

  it('新旗標可續玩，舊旗標即使穿戴新裝備也照舊', () => {
    const config = scenario('firebolt', 'firebolt');
    const sim = createBattleSimulator();
    sim.init(config);
    const saved = sim.toSnapshot(1);
    expect(saved).toMatchObject({
      affixPoolRules: 2, skillLevelAffixRules: 1, bossLootRules: 1, meatPickupRules: 1,
      deityCombatRules: 1, damagePotionRules: 1, earlyExpRules: 1, zeroDamageSkillRules: 1,
    });
    expect(isRunSnapshotV1(saved)).toBe(true);
    expect(isRunSnapshotV1({ ...saved, skillLevelAffixRules: 2 })).toBe(false);
    sim.fromSnapshot(saved, scenario(undefined, 'firebolt'));
    expect(sim.getSkillTooltipStats('firebolt')?.gearLevel?.effective).toBe(2);
    const { skillLevelAffixRules: _rules, ...prior } = saved;
    const old = { ...prior, affixPoolRules: 1 as const };
    sim.fromSnapshot(old, config);
    expect(sim.getSkillTooltipStats('firebolt')?.gearLevel).toBeUndefined();
    expect(sim.toSnapshot(2)).toMatchObject({
      affixPoolRules: 1, bossLootRules: 1, meatPickupRules: 1, zeroDamageSkillRules: 1,
    });
    expect(sim.toSnapshot(2).skillLevelAffixRules).toBeUndefined();
  });

  it('符合資格時只占第四欄一個名額，保留擲骰次數，詞條給 0 GS', () => {
    const params = { uid: 'drop', itemId: 1604, quality: 3, tier: 1, itemLevel: 1, affixPoolRules: 1 } as const;
    const rng = vi.fn(() => 0.999);
    const gear = rollDroppedGearInstance({ ...params, rng, skillLevelAffixRules: 1 });
    expect(rng).toHaveBeenCalledTimes(4);
    expect(gear.affixes).toHaveLength(4);
    expect(gear.affixes?.at(-1)).toEqual({ stat: 'skillLevel', value: 1, skill: 'lightning' });
    const typed = { ...gear, affixes: gear.affixes as readonly GearAffix[] };
    const score = calculateItemGearScore(typed, 'mage');
    expect(score).toBe(calculateItemGearScore({ ...typed, affixes: typed.affixes.slice(0, -1) }, 'mage'));
    for (const drop of [
      rollDroppedGearInstance({ ...params, rng }),
      rollDroppedGearInstance({ ...params, rng, quality: 2, skillLevelAffixRules: 1 }),
      rollDroppedGearInstance({ ...params, rng, itemId: 1107, skillLevelAffixRules: 1 }),
      rollDroppedGearInstance({ ...params, rng, itemId: 2357, skillLevelAffixRules: 1 }),
    ]) expect(drop.affixes).not.toContainEqual(expect.objectContaining({ stat: 'skillLevel' }));
  });
});

it('新基底耗盡 FP 仍可穿戴，T5 加級只套用一次且不增加局內技能等級', () => {
  const config = scenario(undefined, 'firebolt');
  const gear = { ...config.stash.inventory[0]!, baseProgress: { tier: 1, fp: 0 } as const,
    affixes: [{ stat: 'skillLevel', skill: 'firebolt', value: 2, tier: 5 }] };
  const sim = createBattleSimulator();
  sim.init({ ...config, stash: { ...config.stash, inventory: [gear] } });
  const tooltip = sim.getSkillTooltipStats('firebolt');
  expect(tooltip?.gearLevel).toMatchObject({ run: 1, gear: 2, effective: 3 });
  const control = createBattleSimulator();
  control.init({ ...config, stash: { ...config.stash, inventory: [{ ...gear, affixes: [] }] } });
  expect(tooltip?.damagePerHit).toBeCloseTo(control.getSkillTooltipStats('firebolt')!.damagePerHit * 1.3);
});
