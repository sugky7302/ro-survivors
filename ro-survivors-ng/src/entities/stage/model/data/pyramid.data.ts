import type { StageDefinition, StageWaveDefinition } from '../types';

/** 原作 `standalone-pyramid.js` 的 PYRAMID_WAVES。 */
const PYRAMID_WAVES: readonly StageWaveDefinition[] = [
  { from: 0, to: 90, pool: ['mummy', 'skeleton', 'familiar'], perSecond: 1.2, maxAlive: 55 },
  { from: 90, to: 180, pool: ['mummy', 'skeleton', 'isis', 'drainliar'], perSecond: 2, maxAlive: 97 },
  { from: 180, to: 330, pool: ['skeleton', 'isis', 'ancient_mummy', 'whisper'], perSecond: 2.8, maxAlive: 138 },
  { from: 330, to: 480, pool: ['isis', 'ancient_mummy', 'mimic', 'mummy', 'matyr'], perSecond: 3.6, maxAlive: 193 },
  { from: 480, to: 600, pool: ['ancient_mummy', 'mimic', 'isis', 'whisper', 'mummy'], perSecond: 4.6, maxAlive: 248 },
  { from: 600, to: 720, pool: ['ancient_mummy', 'isis', 'mimic', 'skeleton', 'mummy'], perSecond: 5.6, maxAlive: 300 },
];

/** 原作 standalone-pyramid.js 的 PYRAMID_GEAR_SOURCES，只套用裝備。 */
export const PYRAMID_GEAR_SOURCES: Readonly<Partial<Record<string, string>>> = {
  mummy: 'zombie', ancient_mummy: 'skel_soldier', isis: 'orc_skeleton',
  matyr: 'baby_desert_wolf', mimic: 'skel_archer',
};

/** 原作 main @74832、soul_linker @2696781、assets/maps/pyramid/map.json。 */
export const PYRAMID_STAGE: StageDefinition = {
  id: 'pyramid',
  name: 'Pirámides de Morroc',
  place: 'Desierto de Morroc',
  levels: '41–44',
  tier: 3,
  gsMin: 370,
  prerequisiteStageId: 'goblin_throne',
  map: 'pyramid',
  spawnCell: [102, 163],
  bgm: 'glast',
  runLength: 720,
  mvpTime: 180,
  mobLevel: 41,
  jobCap: 38,
  jobExp: 3.2,
  gemExp: 1.1,
  monsters: [...new Set(PYRAMID_WAVES.flatMap(({ pool }) => pool))],
  // 原作 spawnEnemy 對三隻頭目套用 mobDmg=.75。鬼波與惡魔波另套用 bossDmg 3 和 2。
  minis: [
    { id: 'ghostring', t: 180, stats: { level: 42, hp: Math.round(950_000 / 0.95), damage: 54, exp: 180 } },
    { id: 'deviling', t: 360, stats: { level: 43, hp: Math.round(1_200_000 / 0.95), damage: 54, exp: 300 } },
  ],
  mvp: { id: 'osiris', t: 540, stats: {
    level: 44, hp: Math.round(2_600_000 / 0.95), damage: 75, exp: 2200, speed: 92, lootRolls: 2,
  } },
  waves: PYRAMID_WAVES,
};
