import { ELITE_MULTIPLIERS, getMonster } from '../../monsters/monsters.rules';
import { MonsterTier } from '../../monsters/monster.constants';
import type { MonsterDef } from '../../monsters/monsters.schema';
import { getStageById } from '../stage.rules';
import type { StageWaveDefinition } from '../stages.schema';
import { DEFAULT_HP_GROWTH_SEC, NON_ENDLESS_HP_FACTOR } from '../../combat/battle-constants';
import type { StageSpawningHooks } from '../stage-module';

const payonCave = getStageById('payon_cave')!;
const PYRAMID_CURVE_MULT = 1.3 * 1.15 * 1.1 * 1.12;

/** 原作 soul_linker `cO`、`iw`、`SX`、`mO`（@2686040）及 main `spawnEnemy`（@605727）。 */
export function pyramidMobStats(
  monster: MonsterDef,
  script: Parameters<NonNullable<StageSpawningHooks['scaleMonster']>>[1],
  elapsed: number,
  hpDifficulty: number,
  damageDifficulty: number,
  elite: boolean,
): { hp: number; damage: number; gems: number } {
  /** 早期血量爬升與每局固定的傷害、結晶曲線。 */
  const ramp = (time: number) => {
    const progress = Math.min(1, time / 450);
    const early = 0.24 + 0.76 * Math.min(1, time / 60);
    return { hp: (0.104 + 0.896 * progress) * early, damage: 0.3 + 0.7 * progress, gems: 0.25 + 0.75 * progress };
  };
  /** 以該波的普通怪物建立曲線換算基準。 */
  const average = (waves: readonly StageWaveDefinition[], time: number) => {
    const wave = waves.find((row) => time >= row.from && time < row.to) ?? waves.at(-1)!;
    const pool = wave.pool.map(getMonster).filter((def): def is MonsterDef => def?.tier === MonsterTier.Normal);
    const size = Math.max(1, pool.length);
    return { hp: pool.reduce((sum, def) => sum + def.hp, 0) / size,
      damage: pool.reduce((sum, def) => sum + def.damage, 0) / size };
  };
  const caveTime = elapsed <= 120 ? elapsed : 120 + (elapsed - 120) * ((payonCave.runLength ?? 1020) - 120) / 600;
  const cave = average(payonCave.waves!, caveTime);
  const caveRamp = ramp(caveTime);
  const current = average(script.waves, elapsed);
  const currentRamp = ramp(elapsed);
  const timeGrowth = 1 + elapsed / DEFAULT_HP_GROWTH_SEC;
  const climbProgress = Math.min(1, elapsed / script.runLengthSec);
  const climb = 1 + (2.059 - 1) * climbProgress;
  const hpClimb = 1 + (2.091 - 1) * Math.sqrt(climbProgress);
  const currentHp = current.hp * timeGrowth * currentRamp.hp * 0.791 * climb * hpClimb;
  const currentDamage = current.damage * currentRamp.damage * 0.857 * climb * 0.75;
  const hpCurve = cave.hp * (1 + caveTime / DEFAULT_HP_GROWTH_SEC) * caveRamp.hp * PYRAMID_CURVE_MULT / currentHp;
  const damageCurve = cave.damage * caveRamp.damage * 0.75 * PYRAMID_CURVE_MULT / currentDamage;

  let hp = Math.round(monster.hp * timeGrowth * hpDifficulty * (elite ? ELITE_MULTIPLIERS.hp : 1));
  hp = Math.max(1, Math.round(hp * currentRamp.hp * 0.791));
  hp = Math.round(Math.round(hp * climb) * hpClimb);
  hp = Math.max(1, Math.round(hp * hpCurve)) * NON_ENDLESS_HP_FACTOR;
  let damage = Math.round(monster.damage * (elite ? ELITE_MULTIPLIERS.damage : 1));
  damage = Math.max(1, Math.round(damage * currentRamp.damage * 0.857));
  damage = Math.max(1, Math.round(Math.round(damage * climb) * damageCurve)) * damageDifficulty * 0.75;
  return { hp, damage, gems: currentRamp.gems };
}
