/** 戰場與選單 BGM（原作 `assets/bgm/`，含 1.4 新增的獸人村與迷宮）。 */
export const BgmId = {
  AntHell: 'ant_hell',
  Title: 'title',
  Prontera: 'prontera',
  Field: 'field',
  Boss: 'boss',
  Byalan: 'byalan',
  BiolabB1: 'biolab_b1',
  ClockTower: 'clock_tower',
  Endless: 'endless',
  Geffen: 'geffen',
  GeffenDungeon: 'geffen_dungeon',
  Glast: 'glast',
  GlastHeim: 'glast_heim',
  Labyrinth: 'labyrinth',
  Louyang: 'louyang',
  OrcVillage: 'orc_village',
  Payon: 'payon',
  PayonCave: 'payon_cave',
  Sewer: 'sewer',
  Sunken: 'sunken',
} as const;
/** 由 BgmId 常數取得可用值。 */
export type BgmId = (typeof BgmId)[keyof typeof BgmId];
