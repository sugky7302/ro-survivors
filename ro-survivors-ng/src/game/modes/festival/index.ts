import type { BossAtom } from '../../monsters/boss-trees.schema';
import type { BossAtomHost } from '../../bosses/boss-atom-queue';
import { festivalRareAtStart, restoreFestivalSchedule } from './festival-rare';
import { startSpringHops } from './spring-hops';

export { advanceFestivalJob, captureFestivalPeers, enrageFestivalBossBrain, executeFestivalCue, festivalImpacts,
  festivalProjectileEvent, festivalWoodBurst, festivalWoodImpact, findFestivalPeer, resolveFestivalPeerPoint,
  type FestivalPeer, type FestivalRuntime } from './festival-encounter-runtime';
export { legacyFestival, type FestivalJob, type FestivalCue } from './festival-encounter-queue';
export { awakenFestivalRare, captureFestivalRare, festivalReplacesMvpClock, isFestivalRarePending,
  tickFestivalRare, viewFestivalRare, type FestivalRare } from './festival-rare';
export { festivalLoot } from './festival-loot';

/** 以場地掛接的跳躍規則建立春兔預警。 */
function startBossAtom(_atom: Extract<BossAtom, { type: 'SpringHops' }>, host: BossAtomHost): void {
  startSpringHops(host);
}

/** 稀有首領排程僅掛接有儀式的活動場地。 */
export const festivalRareHooks = { initialize: festivalRareAtStart, restore: restoreFestivalSchedule };

/** 節慶首領與選用的場地規則可分開掛接。 */
export interface FestivalActivity {
  readonly startBossAtom: typeof startBossAtom;
  readonly rare?: typeof festivalRareHooks;
}

/** 塔、競技場和野外可共用節慶首領，但是否出現儀式由場地登記。 */
export const festivalActivity: FestivalActivity = { startBossAtom };
