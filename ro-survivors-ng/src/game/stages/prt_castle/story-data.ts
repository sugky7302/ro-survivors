/** 城堡故事與王座地圖的識別碼分開保存。 */
export const CASTLE_STAGE_ID = 'prt_castle';
export const CASTLE_MAP_ID = 'prt_throne';

export const CASTLE_OUTSIDE = [248, 92] as const;

// 城堡對話鍵取自原作 build/soul_linker-JI7_ZzFw.js。
export const CASTLE_SCENES = {
  castleIntro: [
    ['battle.story.haruX96753e', 'battle.story.seeThatLainInvitedByTheKingHimselfAfterTheShipBusinessW'],
    ['battle.story.lain', 'battle.story.famousForWalkingIntoAPirateSCabinOnYourOwnBehaveTodayIt'],
    ['battle.story.guard', 'battle.story.iKnewItThatPrinceSmelledOfOrcFromTheDoor'],
    ['battle.story.orcHero', 'battle.story.thePrincessIsComingWithMeIfTheKingWantsHerBackLetHimCom'],
    ['battle.story.haruX96753e', 'battle.story.thoseOrcsWillPayForThisLainCoverTheLeftDonTLetThemReach'],
  ],
  castleBoss: [
    ['battle.story.highOrc', 'battle.story.threeWhelpsAndNoGrownUpToProtectThemFinishThem'],
    ['battle.story.lain', 'battle.story.itSThePronteraEliteAndSeleneIsWithThem'],
  ],
  awakening: [
    ['battle.story.selene', 'battle.story.awakeningCall'],
    ['battle.story.selene', 'battle.story.awakeningGift'],
  ],
  castleEnd: [
    ['battle.story.selene', 'battle.story.theKingIsSafeWithTheChurchHealersButThePrincessIsStillI'],
    ['battle.story.selene', 'battle.story.theOrcsDidnTComeOutOfNowhereTheirTribesHideInTheFieldsO'],
    ['battle.story.haruX96753e', 'battle.story.weReComingTooThisTimeIWonTRushAheadMuch'],
  ],
} as const;

/** 城堡任務沿用現有的翻譯鍵。 */
export const CASTLE_QUEST_KEYS = {
  defend: 'battle.dataLabel.holdOffTheOrcAssaultBesideTheKingTimeX160f332b',
  orc: 'battle.dataLabel.defeatMvpXe3435dc7',
  finished: 'global.storyReward.completed',
} as const;
