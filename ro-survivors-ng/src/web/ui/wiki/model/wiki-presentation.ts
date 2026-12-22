import type { WikiSectionId } from './wiki.catalog';

type WikiFace =
  | { readonly kind: 'emoji' | 'sprite' | 'image'; readonly value: string }
  | { readonly kind: 'quality' };

interface WikiPresentation {
  readonly face: WikiFace;
  readonly subtitleKey: string;
  readonly banner: {
    readonly titleKey: string;
    readonly subtitleKey: string;
    readonly tagKey: string;
    readonly art?: string;
    readonly sprite?: string;
    readonly tone?: 'blue' | 'green' | 'orange' | 'violet';
  };
}

/** 原作 D0 各章的導覽圖示、副標與橫幅。 */
export const WIKI_PRESENTATION: Readonly<Record<WikiSectionId, WikiPresentation>> = {
  start: {
    face: { kind: 'emoji', value: '📖' },
    subtitleKey: 'wiki.guide.theLoopOfARun',
    banner: {
      titleKey: 'wiki.guide.welcomeToTheLibrary',
      subtitleKey: 'wiki.guide.everythingYouNeedToSurviveTheHorde',
      tagKey: 'wiki.guide.wiki',
      art: 'prontera',
      sprite: 'npc_librarian',
    },
  },
  stats: {
    face: { kind: 'emoji', value: '📊' },
    subtitleKey: 'wiki.guide.strAgiVitIntDexLuk',
    banner: { titleKey: 'wiki.guide.roStats', subtitleKey: 'wiki.guide.spentOutsideRunsTheyApplyToEveryRun', tagKey: 'wiki.guide.character', tone: 'blue' },
  },
  damage: {
    face: { kind: 'emoji', value: '💥' },
    subtitleKey: 'wiki.guide.howEveryHitIsComputed',
    banner: { titleKey: 'wiki.guide.atkMatkAndPower', subtitleKey: 'wiki.guide.oneNumberScalesEverySkill', tagKey: 'wiki.guide.combat', tone: 'orange' },
  },
  curves: {
    face: { kind: 'emoji', value: '📉' },
    subtitleKey: 'wiki.guide.capsAndCurvesOfEveryBonus',
    banner: { titleKey: 'wiki.guide.diminishingReturnsX948d52c2', subtitleKey: 'wiki.guide.stackingASingleBonusGetsLessAndLessEffective', tagKey: 'wiki.guide.mechanics', tone: 'violet' },
  },
  survival: {
    face: { kind: 'emoji', value: '🛡️' },
    subtitleKey: 'wiki.guide.damageTakenHealingStatuses',
    banner: { titleKey: 'wiki.guide.holdingTheHorde', subtitleKey: 'wiki.guide.howIncomingDamageIsReduced', tagKey: 'wiki.guide.mechanics', tone: 'green' },
  },
  skills: {
    face: { kind: 'image', value: 'icons/sm_bash.png' },
    subtitleKey: 'wiki.guide.typesUpgradesAndEverySkill',
    banner: { titleKey: 'wiki.guide.skills', subtitleKey: 'wiki.guide.earnedAndUpgradedByLevelingUpDuringTheRun', tagKey: 'wiki.guide.combat', tone: 'blue' },
  },
  quality: {
    face: { kind: 'quality' },
    subtitleKey: 'wiki.guide.fromCommonToLegendary',
    banner: { titleKey: 'wiki.guide.qualities', subtitleKey: 'wiki.guide.theSameFiveColoursForEverythingYouFind', tagKey: 'wiki.guide.loot', tone: 'violet' },
  },
  run: {
    face: { kind: 'emoji', value: '🎁' },
    subtitleKey: 'wiki.guide.elitesHordesChestsAndDifficulty',
    banner: { titleKey: 'wiki.guide.insideARun', subtitleKey: 'wiki.guide.whatHappensDuringEachStageSMinutes', tagKey: 'wiki.guide.run', art: 'payon' },
  },
  jobs: {
    face: { kind: 'image', value: 'icons/job_knight.png' },
    subtitleKey: 'wiki.guide.label0Jobs1stY2ndJob',
    banner: { titleKey: 'wiki.guide.jobs', subtitleKey: 'wiki.guide.from1stJobTo2ndJobAtPronteraCastle', tagKey: 'wiki.guide.character', art: 'prt_castle' },
  },
  progress: {
    face: { kind: 'emoji', value: '🌳' },
    subtitleKey: 'wiki.guide.baseLvJobLvAndTrees',
    banner: { titleKey: 'wiki.guide.growingYourCharacter', subtitleKey: 'wiki.guide.whatStaysBetweenRuns', tagKey: 'wiki.guide.progress', tone: 'green' },
  },
  gear: {
    face: { kind: 'image', value: 'items/1201.png' },
    subtitleKey: 'wiki.guide.tiersAffixesCardsSmith',
    banner: { titleKey: 'wiki.guide.equipment', subtitleKey: 'wiki.guide.whatBossesDropAndWhatTheSmithDoes', tagKey: 'wiki.guide.loot', art: 'sewer', sprite: 'npc_smith' },
  },
  equip: {
    face: { kind: 'image', value: 'items/2302.png' },
    subtitleKey: 'wiki.guide.itsAndWhereItDrops',
    banner: { titleKey: 'wiki.guide.gearBySlot', subtitleKey: 'wiki.guide.everythingThatDropsInTheStages', tagKey: 'wiki.guide.loot', art: 'sewer', tone: 'green' },
  },
  collection: {
    face: { kind: 'image', value: 'items/13301.png' },
    subtitleKey: 'wiki.guide.collectionEquipmentSubtitle',
    banner: { titleKey: 'wiki.guide.collectionEquipment', subtitleKey: 'wiki.guide.collectionEquipmentSubtitle',
      tagKey: 'wiki.guide.loot', art: 'prontera', tone: 'green' },
  },
  cards: {
    face: { kind: 'image', value: 'cards/4001.png' },
    subtitleKey: 'wiki.guide.theirBonusesAndWhoDropsThem',
    banner: { titleKey: 'wiki.guide.cardsBySlot', subtitleKey: 'wiki.guide.everyCardThatDropsInTheStages', tagKey: 'wiki.guide.loot', art: 'payon_cave', tone: 'violet' },
  },
  stages: {
    face: { kind: 'sprite', value: 'mastering' },
    subtitleKey: 'wiki.guide.mapsBossesAndRequirements',
    banner: { titleKey: 'wiki.guide.stages', subtitleKey: 'wiki.guide.eachOneOpensByBeatingThePreviousMvp', tagKey: 'wiki.guide.world', art: 'payon_cave' },
  },
  plaza: {
    face: { kind: 'sprite', value: 'npc_knight' },
    subtitleKey: 'wiki.guide.whoIsWho',
    banner: { titleKey: 'wiki.guide.theFountainPlaza', subtitleKey: 'wiki.guide.whereEveryJourneyBeginsAndEnds', tagKey: 'wiki.guide.world', art: 'prontera', sprite: 'npc_kafra' },
  },
  pets: {
    face: { kind: 'sprite', value: 'poring_pet' },
    subtitleKey: 'wiki.guide.label0CompanerosConBonus',
    banner: { titleKey: 'wiki.guide.pets', subtitleKey: 'wiki.guide.theyFollowYouInRunsAndGrantTheirBonus', tagKey: 'wiki.guide.companions', tone: 'green', sprite: 'poring_pet' },
  },
  more: {
    face: { kind: 'sprite', value: 'npc_minister' },
    subtitleKey: 'wiki.guide.chroniclerAndStoryMode',
    banner: { titleKey: 'wiki.guide.deedsAndStories', subtitleKey: 'wiki.guide.whatCountsForTheWholeAccount', tagKey: 'wiki.guide.account', art: 'sunken' },
  },
  tower: {
    face: { kind: 'sprite', value: 'npc_tower' },
    subtitleKey: 'wiki.guide.endlessWaves',
    banner: { titleKey: 'wiki.guide.endlessTower', subtitleKey: 'wiki.guide.keepKilling', tagKey: 'wiki.guide.endgame', tone: 'blue', sprite: 'npc_tower' },
  },
  monsters: {
    face: { kind: 'sprite', value: 'poring' },
    subtitleKey: 'wiki.atlas.monstersSub',
    banner: { titleKey: 'wiki.atlas.monsters', subtitleKey: 'wiki.atlas.monstersSub', tagKey: 'wiki.guide.wiki', tone: 'green', sprite: 'poring' },
  },
  talents: {
    face: { kind: 'emoji', value: '🌟' },
    subtitleKey: 'wiki.atlas.talentsSub',
    banner: { titleKey: 'wiki.atlas.talents', subtitleKey: 'wiki.atlas.talentsSub', tagKey: 'wiki.guide.wiki', tone: 'violet' },
  },
  events: {
    face: { kind: 'emoji', value: '🎉' },
    subtitleKey: 'wiki.atlas.eventsSub',
    banner: { titleKey: 'wiki.atlas.events', subtitleKey: 'wiki.atlas.eventsSub', tagKey: 'wiki.guide.wiki', tone: 'orange' },
  },
  saves: {
    face: { kind: 'emoji', value: '💾' },
    subtitleKey: 'wiki.atlas.savesSub',
    banner: { titleKey: 'wiki.atlas.saves', subtitleKey: 'wiki.atlas.savesSub', tagKey: 'wiki.guide.wiki', tone: 'blue' },
  },
};
