import type { StageDefinition } from '../types';

/**
 * E6-1 莫洛克金字塔。
 * 入口與門檻來自 main-B5fPZH1M.js 的 We（@73528、@73714）及 Ym（@74229）。
 * 波次沿用 goblin_throne 的時間梯度，另編金字塔怪物組合。
 * 起點來自 moc_pryd04/map.json 的 start 欄位。
 */
export const EXPANDED_STAGES: readonly StageDefinition[] = [
  {
    id: 'pyramid',
    name: 'Pirámides de Morroc',
    place: 'Desierto de Morroc',
    description: 'Atraviesa las cámaras funerarias y derrota a Osiris.',
    levels: '41–50',
    tier: 3,
    gsMin: 1200,
    expanded: true,
    prerequisiteStageId: 'goblin_throne',
    map: 'moc_pryd04',
    spawnCell: [131, 108],
    bgm: 'glast',
    runLength: 600,
    jobCap: 20,
    gemExp: 1,
    monsters: ['verit', 'mummy', 'matyr', 'isis', 'minorous', 'side_winder'],
    minis: [{ id: 'ancient_mummy', t: 300 }],
    // 以 geffen 和 goblin_camp 的正式 MVP 為基準，保留原作 Osiris 的招式。
    mvp: { id: 'osiris', t: 600, stats: { level: 50, hp: 3_100_000, damage: 108, exp: 2200 } },
    waves: [
      { from: 0, to: 90, pool: ['verit', 'mummy'], perSecond: 1.4, maxAlive: 30 },
      { from: 90, to: 240, pool: ['verit', 'mummy', 'matyr', 'isis'], perSecond: 2.4, maxAlive: 50 },
      { from: 240, to: 420, pool: ['mummy', 'matyr', 'isis', 'minorous'], perSecond: 3.2, maxAlive: 70 },
      { from: 420, to: 600, pool: ['matyr', 'isis', 'minorous', 'side_winder'], perSecond: 4, maxAlive: 85 },
    ],
  },
  {
    id: 'maze',
    name: 'Bosque Laberinto',
    place: 'Norte de Prontera',
    description: 'Adéntrate en el bosque laberinto y derrota a Baphomet.',
    levels: '51–60',
    tier: 3,
    gsMin: 1400,
    expanded: true,
    prerequisiteStageId: 'pyramid',
    map: 'prt_maze02',
    spawnCell: [85, 127],
    bgm: 'payon',
    runLength: 600,
    jobCap: 20,
    gemExp: 1,
    monsters: ['argos', 'argiope', 'side_winder', 'hunter_fly', 'killer_mantis', 'baphomet_jr'],
    // RO prt_maze02 既有 Mini（流浪之狼、龍蠅）依金字塔狂暴木乃伊曲線延伸；MVP 巴風特沿用原作 4 招（main @396550）。
    minis: [
      { id: 'vagabond_wolf', t: 240, stats: { level: 55, hp: 540_000, damage: 86, exp: 1100 } },
      { id: 'dragon_fly', t: 420, stats: { level: 58, hp: 620_000, damage: 92, exp: 1250 } },
    ],
    mvp: { id: 'baphomet', t: 600, stats: { level: 60, hp: 3_850_000, damage: 122, exp: 2600 } },
    waves: [
      { from: 0, to: 90, pool: ['argos', 'argiope', 'side_winder'], perSecond: 1.5, maxAlive: 32 },
      { from: 90, to: 240, pool: ['argiope', 'side_winder', 'hunter_fly'], perSecond: 2.5, maxAlive: 52 },
      { from: 240, to: 420, pool: ['side_winder', 'hunter_fly', 'killer_mantis'], perSecond: 3.4, maxAlive: 72 },
      { from: 420, to: 600, pool: ['hunter_fly', 'killer_mantis', 'baphomet_jr'], perSecond: 4.2, maxAlive: 88 },
    ],
  },
];
