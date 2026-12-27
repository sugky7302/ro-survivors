import type { BattleSimulationContext } from './battle-simulation-context';

/** 三張試玩卡可使用的單局狀態。額外命中只走無觸發的結算入口。 */
export type AssassinBattleHost = Pick<BattleSimulationContext,
  'assassinTrial' | 'config' | 'stats' | 'derived' | 'difficulty' | 'elapsedMs' | 'skills' | 'events' |
  'facingX' | 'facingY' | 'playerX' | 'playerY' | 'nextEntityId' | 'projectiles' |
  'monstersById' | 'canTargetMonster' | 'findNearestEnemies' | 'findEnemiesInRadius' | 'applyRawDamageToMonster'>;
