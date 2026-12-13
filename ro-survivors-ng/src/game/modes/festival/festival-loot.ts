import { FESTIVAL_SNAKE_PET_ID } from '../../pets/pet.constants';
import { festivalBallForDefeat } from '../../saves/run-session/snapshot-codec';

/** 節慶掉落策略保留一般掉落 RNG 順序；活動球不消耗 RNG。 */
export const festivalLoot = {
  suppressBossCards: true,
  ballForDefeat: festivalBallForDefeat,
  /** 只有登記稀有首領儀式的活動場地能掉落蛇王蛋。 */
  allowsEgg(petId: string, hasRareEncounter: boolean): boolean {
    return hasRareEncounter && petId === FESTIVAL_SNAKE_PET_ID;
  },
};
