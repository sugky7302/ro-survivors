import { describe, expect, it } from 'vitest';

import {
  MONSTER_SUMMON_RING_RADIUS,
  MONSTER_SUMMON_SPECS,
  canMonsterSprout, canSpawnMonster,
  evaluateMonsterFlee,
  evaluateMonsterFuse,
  evaluateMonsterHatch,
  getMonsterSummonSpecs,
  planMonsterSplit,
  shouldCountMonsterKill,
} from './monster-behaviors.rules';

describe('怪物特殊行為（Porings 分裂、孵化、自爆、破土、擊殺計數）', () => {
  it('Mastering「¡Me parto en Porings!」在半徑 110 環形分裂出 8 隻 Poring（對齊 main Ec.mastering @386234 與 Co.summon @581552）', () => {
    const specs = getMonsterSummonSpecs('mastering');
    expect(specs).toHaveLength(1);
    const splitSpec = specs[0]!;
    expect(splitSpec.minionId).toBe('poring');
    expect(splitSpec.count).toBe(8);
    expect(splitSpec.cooldownSec).toBe(20);
    expect(splitSpec.range).toBe(700);

    const spawns = planMonsterSplit({
      spec: splitSpec,
      originX: 1000,
      originY: 1000,
      waveTimeSec: 240,
      mobHpMult: 1.5,
      rng: () => 0,
    });
    expect(spawns).toHaveLength(8);
    expect(spawns.every((s) => s.defId === 'poring')).toBe(true);
    // (1 + 240/240) * 1.5 = 3.0
    expect(spawns[0]!.hpMult).toBeCloseTo(3, 6);
    for (const s of spawns) {
      expect(Math.hypot(s.x - 1000, s.y - 1000)).toBeCloseTo(MONSTER_SUMMON_RING_RADIUS, 4);
    }

    // 支援可行走座標夾限（對齊 walk.nearestWalkable）
    const clamped = planMonsterSplit({
      spec: splitSpec,
      originX: 1000,
      originY: 1000,
      waveTimeSec: 0,
      mobHpMult: 1,
      clampWalkable: (x, y) => [Math.min(1050, x), Math.min(1050, y)],
      rng: () => 0,
    });
    expect(clamped.every((s) => s.x <= 1050 && s.y <= 1050)).toBe(true);
  });

  it('涵蓋首領召喚與分裂規則，包括蟻后兩種召喚物', () => {
    expect(MONSTER_SUMMON_SPECS).toHaveLength(32);
    expect(getMonsterSummonSpecs('maya').map(row => row.minionId)).toEqual(['soldier_andre', 'ant_egg']);
    expect(getMonsterSummonSpecs('toad')[0]?.minionId).toBe('roda_frog');
    expect(getMonsterSummonSpecs('penomena')[0]?.minionId).toBe('hydra');
    expect(getMonsterSummonSpecs('skeleton_general')).toHaveLength(2);
  });

  it('thief_bug_egg 滿 15 秒孵化成 thief_bug（對齊 soul_linker @2386721 與 main Co.hatch @598973）', () => {
    expect(evaluateMonsterHatch({ defId: 'thief_bug_egg', ageSec: 14.9, waveTimeSec: 120, mobHpMult: 1 }).shouldHatch).toBe(false);
    const res = evaluateMonsterHatch({ defId: 'thief_bug_egg', ageSec: 15, waveTimeSec: 120, mobHpMult: 1 });
    expect(res.shouldHatch).toBe(true);
    expect(res.spawnId).toBe('thief_bug');
    expect(res.hpMult).toBeCloseTo(1.5, 6);
  });

  it('marine_sphere（10s 引信 3x）與 ink_snake（7s 或觸碰 0.95x）自爆判定正確（對齊 main Co.blowUp @599241）', () => {
    const msEarly = evaluateMonsterFuse({
      defId: 'marine_sphere',
      ageSec: 5,
      monsterRadius: 15,
      monsterDamage: 16,
      distToPlayer: 30,
      playerDead: false,
    });
    expect(msEarly.detonated).toBe(false);

    const msBoom = evaluateMonsterFuse({
      defId: 'marine_sphere',
      ageSec: 10,
      monsterRadius: 15,
      monsterDamage: 16,
      distToPlayer: 100, // < 2*60 + 10 = 130
      playerDead: false,
    });
    expect(msBoom.detonated).toBe(true);
    expect(msBoom.hitsPlayer).toBe(true);
    expect(msBoom.damage).toBe(48);

    const inkTouch = evaluateMonsterFuse({
      defId: 'ink_snake',
      ageSec: 2,
      monsterRadius: 16,
      monsterDamage: 70,
      distToPlayer: 30, // < 16 + 26 = 42
      playerDead: false,
    });
    expect(inkTouch.detonated).toBe(true);
    expect(inkTouch.isInk).toBe(true);
    expect(inkTouch.damage).toBe(Math.round(70 * 0.95));
  });

  it('mandragora/flora 破土上限 6 隻，且 T3 臨時單位不計入 killsBy（對齊 main Co.killEnemy @632945）', () => {
    expect(canMonsterSprout('mandragora', 5)).toBe(true);
    expect(canMonsterSprout('mandragora', 6)).toBe(false);
    expect(canMonsterSprout('flora', 6)).toBe(false);
    expect(canMonsterSprout('poring', 100)).toBe(true);
    const alive = { dead: false, defId: 'flora' };
    const mob = Array(5).fill(alive);
    expect(canSpawnMonster('flora', [...mob, { ...alive, dead: true }])).toBe(true);
    const trap = new Proxy(alive, { get: () => { throw Error('不應繼續掃描'); } });
    expect(canSpawnMonster('poring', [trap])).toBe(true);
    expect(canSpawnMonster('flora', [...mob, alive, trap])).toBe(false);

    expect(shouldCountMonsterKill('poring', false)).toBe(true);
    expect(shouldCountMonsterKill('mastering', false)).toBe(true);
    expect(shouldCountMonsterKill('t3_totem', false)).toBe(false);
    expect(shouldCountMonsterKill('t3_caster', false)).toBe(false);
    expect(shouldCountMonsterKill('poring', true)).toBe(false);
  });
});

describe('evaluateMonsterFlee（原作 goblin_king flee）', () => {
  const fleeDef = { flee: { at: 0.1, line: '¡Bah! Quedaos con esa chatarra... ¡El rey de los goblins volverá, y entonces os arrepentiréis!' } };

  it('HP 跌破門檻（≤ maxHp*0.1）時觸發逃跑並回傳台詞', () => {
    const res = evaluateMonsterFlee({ def: fleeDef, hp: 1000, maxHp: 10000 });
    expect(res.shouldFlee).toBe(true);
    expect(res.line).toBe(fleeDef.flee.line);
  });

  it('HP 高於門檻不觸發', () => {
    expect(evaluateMonsterFlee({ def: fleeDef, hp: 1001, maxHp: 10000 }).shouldFlee).toBe(false);
  });

  it('無 flee 定義的怪物不觸發', () => {
    expect(evaluateMonsterFlee({ def: {}, hp: 1, maxHp: 100 }).shouldFlee).toBe(false);
  });
});
