import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createStaticModuleLoader } from '../scripts/load-static-module.mjs';

const root = resolve(import.meta.dirname, '..');
const load = createStaticModuleLoader(root);
const { createGallopTrial, GALLOP_TRIAL_DURATION_MS, GALLOP_TRIAL_SPAWN_CELL } = load('src/game/modes/training/gallop-trial-config.ts');
const { startExpedition } = load('src/game/modes/expedition/start.ts');
const { resolveStageScript } = load('src/game/spawning/wave-spawner.ts');
const { steeringInput } = load('src/game/testing/expedition-movement.ts');
const { isWalkableCell } = load('src/engine/navigation/walk-grid/index.ts');
const { computeCharacterGearScore } = load('src/game/equipment/stats/gear-score.ts');
const { CELL_SIZE } = load('src/renderer/terrain/terrain.ts');

const stepMs = 1000 / 60;
const seeds = [40702, 40703, 40704];

/** 以實際地形、固定種子及同一套自動走位跑至死亡或試玩時限。 */
function sample(enabled, seed) {
  const config = createGallopTrial(enabled);
  const script = resolveStageScript(config.stageId);
  const mapDir = resolve(root, 'game-assets/maps', script.mapId);
  const map = JSON.parse(readFileSync(resolve(mapDir, 'map.json'), 'utf8'));
  const width = map.width * CELL_SIZE;
  const height = map.height * CELL_SIZE;
  const walkGrid = {
    width: map.collision.w, height: map.collision.h,
    cellSize: width / map.collision.w, mask: readFileSync(resolve(mapDir, map.collision.file)),
  };
  const isWalkable = (x, y) => isWalkableCell(walkGrid, x, y);
  const fieldBounds = {
    width, height, isWalkable, walkGrid, walkCells: { cellSize: walkGrid.cellSize },
    spawnX: (GALLOP_TRIAL_SPAWN_CELL[0] + 0.5) * CELL_SIZE / 2,
    spawnY: (GALLOP_TRIAL_SPAWN_CELL[1] + 0.5) * CELL_SIZE / 2,
  };
  const { simulator } = startExpedition(config, { seed, debugEvents: false, fieldBounds, walkGrid, isWalkable });
  simulator.setAutoSelectSkills(true);
  simulator.setAutoSelectChests(true);
  let state = simulator.getState();
  let input = { moveX: 0, moveY: 0 };
  let damageTaken = 0;
  for (let tick = 0; tick < Math.ceil(GALLOP_TRIAL_DURATION_MS / stepMs) && !state.player.dead; tick++) {
    if (tick % 12 === 0) {
      input = steeringInput(state.player.x, state.player.y, fieldBounds, state.monsters, state.pickups);
    }
    state = simulator.step(stepMs, input);
    for (const event of simulator.drainEvents()) {
      if (event.type === 'damage' && event.isPlayerTarget) damageTaken += event.amount;
    }
    assert.equal(state.phase, 'running', '自動選卡應讓試玩繼續推進');
  }
  const trial = config.gallopTrial.read();
  assert.ok(trial.movementRatio > 0.25, '樣本需有足夠實際位移');
  return {
    seed, enabled, elapsedSec: Math.round(state.wave.elapsedMs / 1000),
    kills: state.wave.kills, killsPerMinute: +(state.wave.kills * 60000 / state.wave.elapsedMs).toFixed(1),
    damageTaken, movementPercent: +(trial.movementRatio * 100).toFixed(1),
    ready: trial.readyCount, thrusts: trial.castCount, targetsPerThrust: +trial.targetsPerCast.toFixed(2),
    stopped: trial.stoppedCount,
  };
}

const config = createGallopTrial(false);
console.log('裝備評分', computeCharacterGearScore(config.character, config.stash));
console.table(seeds.flatMap(seed => [sample(false, seed), sample(true, seed)]));
