import type { AccountStash } from '@entities/account-stash';
import type { Character } from '@entities/character';
import type { WornCosmetics } from '@entities/cosmetics';
import type { PetCollection } from '@entities/pet';

/** 未來訓練戰場讀取的初始記憶體配置。 */
export interface PracticeConfig {
  readonly stageId: 'prontera';
  readonly mapId: 'prt_fild08';
  readonly spawnArea: 'flat-walkable';
  readonly dummyRespawn: 'next-step-same-slot';
  readonly character: Character;
  readonly stash: AccountStash;
  readonly pets: PetCollection;
  readonly cosmetics: WornCosmetics;
  readonly expandedContent: boolean;
}

/** 複製配裝及戰鬥設定。只保留這名角色穿戴的裝備實體。 */
export function clonePracticeConfig(
  character: Character,
  stash: AccountStash,
  pets: PetCollection,
  cosmetics: WornCosmetics,
  expandedContent: boolean,
): PracticeConfig {
  const equippedIds = new Set(Object.values(character.equipped));
  return structuredClone({
    stageId: 'prontera', mapId: 'prt_fild08', spawnArea: 'flat-walkable', dummyRespawn: 'next-step-same-slot',
    character, stash: { ...stash, inventory: stash.inventory.filter(({ uid }) => equippedIds.has(uid)) },
    pets, cosmetics, expandedContent,
  });
}
