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
];
