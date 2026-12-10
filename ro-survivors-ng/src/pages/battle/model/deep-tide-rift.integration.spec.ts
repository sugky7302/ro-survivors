import { describe, expect, it, vi } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { MonsterTier } from '@entities/monster';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';
import { evaluateStageUnlockById, getStageById, getStageEncounters } from '@entities/stage';
import { createBattleSimulator } from './simulation/battle-simulator';
import type { BattleInitConfig, BattleSimulator } from './battle-state';
import { isInsideBossArea } from './bosses/geometry';
import { bossAttackDefinitions } from './bosses/catalog';
import type { BossCast } from './bosses/cast';
import { resolveStageScript } from './spawning/wave-spawner';

const stageId = 'deep_tide_rift';
const idle = { moveX: 0, moveY: 0 };

/** 建立固定種子場次，測試正常的波次與結算路徑。 */
function configuration(): BattleInitConfig {
  const base = createCharacter({ name: 'Rift', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK,
    stats: initialStats() }, { id: 'rift-test', createdAt: 1, characters: [] });
  return {
    character: { ...base, promotion: 'knight', level: 81, jobLevel: 30 },
    stash: normalizeAccountStash({}), stageId, expandedContent: true, difficulty: DEFAULT_DIFFICULTY, seed: 278,
    mapBounds: { width: 5000, height: 5000, spawnX: 2500, spawnY: 2500 },
  };
}

/** 推進固定步進並收集招式、登場與結算事件。 */
function advance(sim: BattleSimulator, steps: number) {
  return Array.from({ length: steps }, () => {
    sim.step(50, idle);
    return sim.drainEvents();
  }).flat();
}

describe('深潮裂口', () => {
  it('只在開啟擴充、完成二轉、正式通關玩具工廠及實際 GS 達標時解鎖', () => {
    const progress = { gearScore: 2000, jobLevel: 30, job: 'knight',
      mvpsDefeated: ['stormy_knight'], stagesCleared: ['toy_factory'] };
    expect(getStageById(stageId)).toBeUndefined();
    expect(evaluateStageUnlockById(progress, stageId, true)?.unlocked).toBe(true);
    expect(evaluateStageUnlockById({ ...progress, job: 'swordsman' }, stageId, true)?.unlocked).toBe(false);
    expect(evaluateStageUnlockById({ ...progress, stagesCleared: [] }, stageId, true)?.unlocked).toBe(false);
    expect(evaluateStageUnlockById({ ...progress, mvpsDefeated: [] }, stageId, true)?.unlocked).toBe(false);
    expect(evaluateStageUnlockById({ ...progress, gearScore: 1999, forgeStageEligibility: [stageId] },
      stageId, true)?.unlocked).toBe(false);
  });

  it('依序生成三名頭目，保存 MVP 倒數及殘血，並可於續玩後結算', () => {
    const config = configuration();
    const sim = createBattleSimulator();
    sim.init(config);
    const start = { ...sim.toSnapshot(0), expNext: 1e12 };
    const script = resolveStageScript(stageId, true);
    expect(script).toMatchObject({ stageTier: 3, mapId: 'byalan_field', mvpTimeSec: 120, jobCap: 35 });
    for (const [index, boss] of script.bosses.entries()) {
      sim.fromSnapshot({ ...start, time: boss.t - 0.05, nextBoss: index }, config);
      expect(advance(sim, 2)).toContainEqual(expect.objectContaining({ type: 'boss_announce', defId: boss.id }));
    }
    const boss = sim.getState().monsters.find(({ defId }) => defId === 'deep_tide_lord')!;
    expect(boss.maxHp).toBe(3_420_000);
    expect(sim.getState().wave.mvpEnrageAtMs).toBe(720_000);
    const saved = decodeRunSnapshot(encodeRunSnapshot({
      ...sim.toSnapshot(0), player: { x: boss.x - 31, y: boss.y },
      bosses: sim.toSnapshot(0).bosses.map((entry) => ({ ...entry, hp: 1 })),
    }))!;
    const state = sim.fromSnapshot(saved, config);
    expect(state.wave.mvpEnrageAtMs).toBe(720_000);
    expect(state.monsters).toContainEqual(expect.objectContaining({ defId: boss.defId, hp: 1 }));
    expect(advance(sim, 420)).toContainEqual({ type: 'battle_end', victory: true });
    expect(sim.getState().summary).toMatchObject({ stageId, victory: true, mvpsDefeated: ['deep_tide_lord'] });
    expect(getStageEncounters(true)['deep_tide_lord']?.gear).toEqual(getStageEncounters()['kraken']?.gear);
  });

  it('中後段菁英魚人會施放有一秒預警的衝鋒', () => {
    const config = configuration();
    const sim = createBattleSimulator();
    const { player } = sim.init(config);
    sim.spawnTestMonster({ defId: 'tide_merman', x: player.x + 220, y: player.y, elite: true });
    expect(advance(sim, 61)).toContainEqual(expect.objectContaining({
      type: 'boss_cast', nameKey: 'battle.deepTide.charge',
    }));
    expect(sim.getState().monsters.find(({ elite }) => elite)?.bossTelegraphs).toContainEqual(
      expect.objectContaining({ kind: 'line', totalMs: 1000 }),
    );
    expect(advance(sim, 24)).toContainEqual(expect.objectContaining({ type: 'boss_area_fx', style: 'wave' }));
  });

  it('正式快照會保存並還原菁英魚人與它的衝鋒預警', () => {
    const config = { ...configuration(), skillAtomsRules: false };
    const original = createBattleSimulator();
    const { player } = original.init(config);
    const id = original.spawnTestMonster({ defId: 'tide_merman', x: player.x + 220, y: player.y, elite: true });
    advance(original, 61);
    const before = original.getState().monsters.find((monster) => monster.id === id)!;
    expect(before.bossTelegraphs).toHaveLength(1);

    const saved = decodeRunSnapshot(encodeRunSnapshot(original.toSnapshot(0)))!;
    expect(saved.bosses).toEqual([]);
    expect(saved.skillAtomState).toBeDefined();
    const continued = createBattleSimulator();
    continued.fromSnapshot(saved, config);
    const restored = continued.getState().monsters.find((monster) => monster.id === id)!;
    expect(restored.bossTelegraphs).toEqual(before.bossTelegraphs);

    const charge = expect.objectContaining({ type: 'boss_area_fx', style: 'wave' });
    expect(advance(original, 25)).toContainEqual(charge);
    expect(advance(continued, 25)).toContainEqual(charge);
    expect(continued.getState().monsters.find((monster) => monster.id === id)).toMatchObject(
      { x: original.getState().monsters.find((monster) => monster.id === id)?.x, bossTelegraphs: [] },
    );
  });

  it('正式快照會以實體 ID 將潮柱接回未結算的預警', () => {
    const config = { ...configuration(), seed: 3, skillAtomsRules: false };
    const original = createBattleSimulator();
    const { player } = original.init(config);
    const bossId = original.spawnTestMonster({ defId: 'deep_tide_lord', x: player.x + 180, y: player.y, tier: MonsterTier.Mvp });
    let pillars = original.getState().monsters.filter(({ defId }) => defId === 'tide_pillar');
    for (let frame = 0; frame < 600 && pillars.length === 0; frame++) {
      advance(original, 1);
      pillars = original.getState().monsters.filter(({ defId }) => defId === 'tide_pillar');
    }
    expect(pillars).toHaveLength(2);

    const saved = decodeRunSnapshot(encodeRunSnapshot(original.toSnapshot(0)))!;
    const continued = createBattleSimulator();
    continued.fromSnapshot(saved, config);
    const restored = continued.getState().monsters;
    expect(restored.filter(({ defId }) => defId === 'tide_pillar').map(({ id }) => id)).toEqual(pillars.map(({ id }) => id));
    expect(restored.find(({ id }) => id === bossId)?.bossTelegraphs).toHaveLength(2);

    const originalHits = advance(original, 72).filter((event) => event.type === 'boss_area_fx' && event.style === 'deep_tide_wave');
    expect(originalHits).toHaveLength(2);
    expect(advance(continued, 72).filter((event) => event.type === 'boss_area_fx' && event.style === 'deep_tide_wave')).toEqual(originalHits);
    expect(continued.getState().monsters.filter(({ defId }) => defId === 'tide_pillar')).toHaveLength(0);
  });

  it('深潮領主的內外圈共用安全缺口與低遮蔽特效', () => {
    const warn = vi.fn<BossCast['warn']>();
    const at = vi.fn<BossCast['at']>();
    const cast = {
      origin: () => ({ x: 1000, y: 1000 }),
      aim: () => ({ x: 1300, y: 1000 }),
      face: () => undefined,
      warn,
      at,
    } as unknown as BossCast;
    bossAttackDefinitions('deep_tide_lord').find(({ nameKey }) => nameKey === 'battle.deepTide.doubleRing')!.run(cast);
    const [delay, outer] = at.mock.calls[0]!;
    expect(delay).toBe(550);
    outer();
    const expectedImpact = expect.objectContaining({ tint: 'deepTide', areaFx: 'deep_tide_wave' });
    for (const [area, , , impact] of warn.mock.calls) {
      expect(impact).toEqual(expectedImpact);
      expect(area).toMatchObject({ kind: 'ring', gap: { angle: 0.75, width: 0.9 } });
      if (area.kind !== 'ring') throw new Error('深潮領主應施放環形預警。');
      const radius = (area.innerRadius + area.radius) / 2;
      expect(isInsideBossArea(area, area.x + Math.cos(0.75) * radius, area.y + Math.sin(0.75) * radius)).toBe(false);
      expect(isInsideBossArea(area, area.x - radius, area.y)).toBe(true);
    }
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('環形缺口可通過，破壞一根潮柱只解除該側的預警', () => {
    const area = { kind: 'ring', x: 0, y: 0, radius: 200, innerRadius: 90,
      gap: { angle: 0, width: 0.8 } } as const;
    expect(isInsideBossArea(area, 150, 0)).toBe(false);
    expect(isInsideBossArea(area, -150, 0)).toBe(true);
    expect(isInsideBossArea(area, 0, 0)).toBe(false);
    const pillars = [{ dead: false }, { dead: false }];
    const canceled: number[] = [];
    const ticks: Array<() => void> = [];
    let spawned = 0;
    let warnings = 0;
    const fake = {
      origin: () => ({ x: 1000, y: 1000 }), aim: () => ({ x: 1300, y: 1000 }), face: () => undefined,
      jumpLanding: (point: unknown) => point, spawnMinion: () => pillars[spawned++],
      warn: () => {
        const id = warnings++;
        return { cancel: () => canceled.push(id) };
      },
      during: (_duration: number, tick: () => void) => ticks.push(tick), at: () => undefined,
    } as unknown as BossCast;
    bossAttackDefinitions('deep_tide_lord').find(({ nameKey }) => nameKey === 'battle.deepTide.pillars')!.run(fake);
    expect(warnings).toBe(2);
    pillars[0]!.dead = true;
    for (const tick of ticks) tick();
    expect(canceled).toEqual([0]);
  });
});
