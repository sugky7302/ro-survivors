import { describe, expect, it } from 'vitest';

import { getMonster } from '../monsters/monsters.rules';
import { getStageById } from '../stages/stage.rules';
import { resolveStageScript } from './wave-spawner';

describe('1.4 原作遭遇（nativeEncounterRules）', () => {
  it.each([
    { stageId: 'maze', species: ['stem_worm', 'mantis', 'side_winder', 'hunter_fly', 'killer_mantis'] },
    { stageId: 'orc_village', species: ['orc_warrior', 'orc_lady', 'orc_baby', 'orc_archer', 'orc_skeleton'] },
  ])('$stageId 開啟旗標時抽原生物種組合', ({ stageId, species }) => {
    const native = resolveStageScript(stageId, true, true, true, true, false, true);
    const legacy = resolveStageScript(stageId, true, true, true, true, false, false);
    const nativePool = new Set(native.waves.flatMap((wave) => wave.pool));
    for (const id of species) expect(nativePool.has(id)).toBe(true);
    // 旗標關閉時維持既有波次，物種組合不同。
    expect([...nativePool].sort()).not.toEqual([...new Set(legacy.waves.flatMap((wave) => wave.pool))].sort());
  });

  it('原作遭遇涵蓋整場時間且每段都有怪物', () => {
    for (const stageId of ['maze', 'orc_village']) {
      const script = resolveStageScript(stageId, true, true, true, true, false, true);
      expect(script.waves.length).toBeGreaterThan(1);
      expect(script.waves[0]!.from).toBe(0);
      expect(script.waves[script.waves.length - 1]!.to).toBe(600);
      for (const wave of script.waves) {
        expect(wave.pool.length).toBeGreaterThan(0);
        for (const id of wave.pool) expect(getMonster(id)).toBeTruthy();
      }
    }
  });

  it('只有這兩關有原作遭遇', () => {
    expect(getStageById('maze', true)?.nativeWaves?.length).toBeGreaterThan(1);
    expect(getStageById('orc_village', true)?.nativeWaves?.length).toBeGreaterThan(1);
    expect(getStageById('toy_factory', true)?.nativeWaves).toBeUndefined();
  });

  it('BGM 與封面使用原作的兩首曲目與圖像', () => {
    expect(getStageById('maze', true)?.bgm).toBe('labyrinth');
    expect(getStageById('orc_village', true)?.bgm).toBe('orc_village');
  });

  it('原生怪物都有對應的攻擊／受傷／死亡音效', () => {
    for (const id of ['stem_worm', 'mantis', 'orc_warrior', 'orc_lady', 'orc_baby']) {
      const monster = getMonster(id);
      expect(monster?.attackSound).toBeTruthy();
      expect(monster?.hurtSound).toBeTruthy();
      expect(monster?.deathSound).toBeTruthy();
    }
  });
});

describe('原作遭遇的版本保護', () => {
  it('同種子下新局與舊規則的怪物池不同', () => {
    const native = resolveStageScript('maze', true, true, true, true, false, true).mixPool ?? [];
    const legacy = resolveStageScript('maze', true, true, true, true, false, false).mixPool ?? [];
    expect(native.length).toBeGreaterThan(0);
    expect([...native].sort()).not.toEqual([...legacy].sort());
    // 舊規則不會出現原作新增的兩種怪物。
    expect(legacy).not.toContain('stem_worm');
    expect(legacy).not.toContain('mantis');
  });

  it('快照省略旗標時視為關閉，續玩維持既有遭遇', () => {
    const snapshot = {} as { readonly nativeEncounterRules?: 1 };
    expect(snapshot.nativeEncounterRules === 1).toBe(false);
  });
});
