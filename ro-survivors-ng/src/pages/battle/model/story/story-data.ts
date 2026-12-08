// 原作對話及任務鍵取自 build/soul_linker-JI7_ZzFw.js。
// 船艙位置參考 my-ro-survivors 的 story-data.ts，傳送點直接使用原作 map.json。
export const STORY_MAPS = { sunken_story: 'sunken', prt_castle: 'prt_throne' } as const;
export type StoryId = keyof typeof STORY_MAPS;
export type StoryPoint = { readonly x: number; readonly y: number };
export type Cell = readonly [number, number];

export const SUNKEN_CELLS = {
  island: [474, 48],
  entrance: [69, 168],
  stairs: [68.5, 24],
  prison: [164, 136],
  barrier: [301.5, 98],
  drake: [302, 45],
} as const;
export const LOCK_CELLS = [[249, 58], [354, 58], [243, 154]] as const;
export const CASTLE_OUTSIDE = [248, 92] as const;
export const STORY_BOSS_HP: Readonly<Record<string, number>> = { ghostring: 1700, drake: 8000 };
export const LOCK_RADIUS = 1.8 * 32;
export const LOCK_CHARGE_MS = 1500;

type Line = readonly [speaker: string, text: string];

export const SCENES = {
  shipIntro: [
    ['battle.story.selene', 'battle.story.welcomeToYourFirstOfficialMissionIAmSeleneOfTheProntera'],
    ['battle.story.lain', 'battle.story.heyYouDidYouComeToTheShipTooIMLain'],
    ['battle.story.lain', 'battle.story.myBrotherHaruCameToLookIntoTheRumorsAboutThisShipThreeD'],
    ['battle.story.lain', 'battle.story.theySayAtNightYouCanHearTheCrewOfDrakeThePirateCaptainH'],
  ],
  kidnap: [
    ['battle.story.lain', 'battle.story.theseAreTheStairsToTheHoldHaruMustHaveGoneDownHere'],
    ['battle.story.ghostring', 'battle.story.anotherLivingSoulOnMyShipSoWarmYouReComingWithMe'],
    ['battle.story.lain', 'battle.story.helpMeItSTakingMeToTheEastOfTheShip'],
  ],
  ghost: [
    ['battle.story.lain', 'battle.story.youReHereCarefulItSVeryFast'],
    ['battle.story.ghostring', 'battle.story.haveYouComeForHerHerSoulIsAlreadyMineAndYoursWillBeToo'],
  ],
  rescue: [
    ['battle.story.lain', 'battle.story.thankYouIThoughtIWasStuckHereForever'],
    ['battle.story.lain', 'battle.story.withThatGhostGoneTheStairsToTheHoldHaveOpenedHaruMustBe'],
  ],
  barrier: [
    ['battle.story.lain', 'battle.story.aMagicBarrierICanHearVoicesOnTheOtherSideThatSHaruSVoic'],
    ['battle.story.lain', 'battle.story.itLooksLikeALockMechanismItHasThreeTriggersTheyMustBeIn'],
    ['battle.story.lain', 'battle.story.ifWeActivateAllThreeTheBarrierShouldFall'],
    ['battle.story.lain', 'battle.story.standOnTheCircleForAMomentAndLetSSeeIfItActivates'],
  ],
  open: [
    ['battle.story.lain', 'battle.story.theBarrierHasDissolved'],
    ['battle.story.lain', 'battle.story.thisShouldBeTheLastOneLetSHeadBackToTheBarrier'],
  ],
  drake: [
    ['battle.story.lain', 'battle.story.haru'],
    ['battle.story.haruX96753e', 'battle.story.lainNoItSATrapGetOutOfHere'],
    ['battle.story.drake', 'battle.story.yoHoHoMoreSoulsForMyCrewThisGunslingerIsAlreadyMineAndY'],
    ['battle.story.lain', 'battle.story.letMyBrotherGoPirate'],
  ],
  shipEnd: [
    ['battle.story.drake', 'battle.story.arghYouVeWonThisTimeLandlubbers'],
    ['battle.story.drake', 'battle.story.butTheSeaAlwaysCollectsItsDebtsWeLlMeetAgain'],
    ['battle.story.lain', 'battle.story.haruAreYouOkay'],
    ['battle.story.haruX96753e', 'battle.story.iAmNowIVeBeenLockedDownHereForDaysIThoughtNoOneWouldCom'],
    ['battle.story.lain', 'battle.story.thankYouReallyWeOweYouBigTime'],
  ],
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
  castleEnd: [
    ['battle.story.selene', 'battle.story.theKingIsSafeWithTheChurchHealersButThePrincessIsStillI'],
    ['battle.story.selene', 'battle.story.theOrcsDidnTComeOutOfNowhereTheirTribesHideInTheFieldsO'],
    ['battle.story.haruX96753e', 'battle.story.weReComingTooThisTimeIWonTRushAheadMuch'],
  ],
} satisfies Record<string, readonly Line[]>;

export const storyPoint = ([x, y]: Cell): StoryPoint => ({ x: x * 32, y: y * 32 });
export const distance = (left: StoryPoint, right: StoryPoint): number => Math.hypot(left.x - right.x, left.y - right.y);
