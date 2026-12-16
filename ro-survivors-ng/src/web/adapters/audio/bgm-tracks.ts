import type { BgmId } from './types';

/** 原作 `assets/bgm/` 的 BGM 清單，含 1.4 的獸人村與迷宮。 */
export const BGM_IDS: readonly BgmId[] = [
  'ant_hell',
  'title',
  'prontera',
  'field',
  'boss',
  'biolab_b1',
  'byalan',
  'clock_tower',
  'endless',
  'geffen',
  'geffen_dungeon',
  'glast',
  'glast_heim',
  'labyrinth',
  'louyang',
  'orc_village',
  'payon',
  'payon_cave',
  'sewer',
  'sunken',
];

/** 依 BGM id 產生素材 URL。素材經 `game-assets` 符號連結提供。 */
export function bgmUrl(id: BgmId): string {
  return `assets/bgm/${id}.mp3`;
}
