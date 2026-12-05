import type { BgmId } from './types';

/** 原作 `assets/bgm/` 的 13 首 BGM 清單。 */
export const BGM_IDS: readonly BgmId[] = [
  'title',
  'prontera',
  'field',
  'boss',
  'byalan',
  'endless',
  'geffen',
  'glast',
  'louyang',
  'payon',
  'payon_cave',
  'sewer',
  'sunken',
];

/** 依 BGM id 產生素材 URL。素材經 `game-assets` 符號連結提供。 */
export function bgmUrl(id: BgmId): string {
  return `assets/bgm/${id}.mp3`;
}
