import { expect, it } from 'vitest';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createWaveSpawnerState, resolveStageScript, tickWaveSpawner } from './wave-spawner';

it('王座混合池排除六個屬性別名，舊波次抽中這些識別碼時沿用波利回退', () => {
  const current = resolveStageScript('goblin_throne', true);
  const legacy = resolveStageScript('goblin_throne', true, false);
  const aliases = ['goblin_1_t', 'goblin_2_t', 'goblin_3_t', 'goblin_4_t', 'goblin_5_t', 'goblin_archer_t'];
  expect(current.mixPool).toContain('goblin_steam');
  expect(legacy.mixPool).toBeUndefined();
  for (const id of aliases) {
    expect(current.mixPool).not.toContain(id);
    const wave = legacy.waves.find(entry => entry.pool.includes(id))!;
    const state = createWaveSpawnerState(legacy, DEFAULT_DIFFICULTY);
    // 只觸發一次普通生成，避開首領、獸潮和精英替換。亂數落在指定物種的區間中央。
    state.nextBossIndex = legacy.bosses.length;
    state.nextEliteAtSec = state.nextHordeAtSec = Infinity;
    state.spawnAcc = 1;
    const spawned: string[] = [];
    tickWaveSpawner(state, {
      elapsedSec: wave.from + 1, dtSec: 0, playerX: 1024, playerY: 1024,
      bounds: { width: 2048, height: 2048, spawnX: 1024, spawnY: 1024 },
      difficulty: DEFAULT_DIFFICULTY, isStory: false, monsters: [],
      rng: () => (wave.pool.indexOf(id) + 0.5) / wave.pool.length,
      nextMonsterId: () => 1, addMonster: monster => spawned.push(monster.defId),
      onBossAnnounce: () => {}, onBossEnrage: () => {}, onHordeAnnounce: () => {},
      onMeteorHurtPlayer: () => {}, emitFx: () => {},
    });
    expect(spawned, id).toEqual(['poring']);
  }
});
