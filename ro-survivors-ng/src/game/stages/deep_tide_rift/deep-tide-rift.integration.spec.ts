import { withBossHp } from '../../testing/snapshot-fixture';
import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../../characters/character.rules';
import { initialStats } from '../../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { MonsterTier } from '../../monsters/monster.constants';
import { decodeRunSnapshot, encodeRunSnapshot } from '../../saves/run-session/snapshot-codec';
import { evaluateStageUnlockById, getStageById, getStageEncounters } from '../stage.rules';
import { createBattleSimulator } from '../../runtime/battle-simulator';
import type { BattleInitConfig } from '../../runtime/battle-init';
import type { BattleSimulator } from '../../runtime/simulator';
import { isInsideBossArea } from '../../bosses/geometry';
import { resolveStageScript } from '../../spawning/wave-spawner';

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
  it('開啟擴充即可自由進入，二轉、玩具工廠通關與 GS 只當建議資訊', () => {
    const progress = { gearScore: 935, jobLevel: 30, job: 'knight',
      mvpsDefeated: ['stormy_knight'], stagesCleared: ['toy_factory'] };
    expect(getStageById(stageId)).toBeUndefined();
    expect(evaluateStageUnlockById(progress, stageId, true)?.unlocked).toBe(true);
    expect(evaluateStageUnlockById({ ...progress, job: 'swordsman' }, stageId, true)?.unlocked).toBe(true);
    expect(evaluateStageUnlockById({ ...progress, stagesCleared: [] }, stageId, true)?.unlocked).toBe(true);
    expect(evaluateStageUnlockById({ ...progress, mvpsDefeated: [] }, stageId, true)?.mvpOk).toBe(false);
    expect(evaluateStageUnlockById({ ...progress, gearScore: 934 }, stageId, true)).toMatchObject({ gsOk: false, unlocked: true });
    expect(getStageById(stageId, false)).toBeUndefined();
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
      ...withBossHp(sim.toSnapshot(0), 1, boss.defId), player: { x: boss.x - 31, y: boss.y },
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

  it('環形的安全缺口可通過', () => {
    const area = { kind: 'ring', x: 0, y: 0, radius: 200, innerRadius: 90,
      gap: { angle: 0, width: 0.8 } } as const;
    expect(isInsideBossArea(area, 150, 0)).toBe(false);
    expect(isInsideBossArea(area, -150, 0)).toBe(true);
    expect(isInsideBossArea(area, 0, 0)).toBe(false);
  });
});
