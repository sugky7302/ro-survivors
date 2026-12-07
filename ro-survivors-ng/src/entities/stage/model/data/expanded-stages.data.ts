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
  {
    id: 'orc_village',
    name: 'Aldea orca',
    place: 'Este de Geffen',
    description: 'Recorre la aldea orca y derrota a Orc Hero.',
    levels: '61–70',
    tier: 3,
    gsMin: 1600,
    expanded: true,
    prerequisiteStageId: 'maze',
    map: 'gef_fild10',
    spawnCell: [200, 216],
    bgm: 'geffen',
    runLength: 600,
    jobCap: 20,
    gemExp: 1,
    monsters: ['orc_skeleton', 'orc_warrior', 'orc_lady', 'orc_baby', 'orc_zombie', 'orc_archer'],
    // Mini 獸人戰士長沿用原作 sprite；MVP 獸人英雄沿用原作 sprite 與原作已移植之四招（main @396186）。
    minis: [{ id: 'high_orc', t: 300, stats: { level: 68, hp: 720_000, damage: 102, exp: 1450 } }],
    mvp: { id: 'orc_hero', t: 600, stats: { level: 70, hp: 4_750_000, damage: 138, exp: 3100 } },
    waves: [
      { from: 0, to: 90, pool: ['orc_skeleton', 'orc_warrior', 'orc_lady'], perSecond: 1.6, maxAlive: 34 },
      { from: 90, to: 240, pool: ['orc_warrior', 'orc_lady', 'orc_baby'], perSecond: 2.6, maxAlive: 54 },
      { from: 240, to: 420, pool: ['orc_baby', 'orc_zombie', 'orc_archer'], perSecond: 3.6, maxAlive: 75 },
      { from: 420, to: 600, pool: ['orc_baby', 'orc_zombie', 'orc_archer'], perSecond: 4.4, maxAlive: 90 },
    ],
  },
  {
    id: 'toy_factory',
    name: 'Fábrica de juguetes',
    place: 'Lutie',
    description: 'Cruza Lutie y derrota a Garm y Stormy Knight.',
    levels: '71–80',
    tier: 3,
    gsMin: 1800,
    expanded: true,
    prerequisiteStageId: 'orc_village',
    map: 'xmas',
    spawnCell: [150, 195],
    bgm: 'byalan',
    runLength: 600,
    jobCap: 20,
    gemExp: 1,
    monsters: ['cookie', 'christmas_goblin', 'myst_case', 'cruiser', 'siroma', 'gazeti', 'ice_titan'],
    // 10 分鐘三段節奏：3:30 卡崙寶寶暖身 → 6:30 卡崙高階冰雪 Mini（3 招）→ 10:00 冰暴騎士壓軸 MVP（4 招）。
    minis: [
      { id: 'baby_hatii', t: 210 },
      { id: 'hatii', t: 390 },
    ],
    mvp: { id: 'stormy_knight', t: 600 },
    waves: [
      { from: 0, to: 90, pool: ['cookie', 'christmas_goblin', 'myst_case'], perSecond: 1.6, maxAlive: 36 },
      { from: 90, to: 240, pool: ['christmas_goblin', 'myst_case', 'cruiser'], perSecond: 2.7, maxAlive: 56 },
      { from: 240, to: 420, pool: ['cruiser', 'siroma', 'gazeti'], perSecond: 3.7, maxAlive: 78 },
      { from: 420, to: 600, pool: ['siroma', 'gazeti', 'ice_titan'], perSecond: 4.6, maxAlive: 92 },
    ],
  },
];
