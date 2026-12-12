import type { BossAtom } from '@entities/monster';
import type { BossAtomHost } from '../../model/boss-runtime/boss-atom-queue';
import { startFestivalEncounterAtom } from './festival-encounter-atoms';
import { festivalRareAtStart, restoreFestivalSchedule } from './festival-rare';
import { startInkEncounterAtom } from './ink-encounter-atoms';
import { startSpringHops } from './spring-hops';

export { advanceFestivalJob, captureFestivalPeers, enrageFestivalBossBrain, executeFestivalCue, festivalImpacts,
  festivalProjectileEvent, festivalWoodBurst, festivalWoodImpact, findFestivalPeer, resolveFestivalPeerPoint,
  type FestivalPeer, type FestivalRuntime } from './festival-encounter-runtime';
export type { FestivalJob } from './festival-encounter-queue';
export { awakenFestivalRare, captureFestivalRare, festivalReplacesMvpClock, isFestivalRarePending,
  tickFestivalRare, viewFestivalRare, type FestivalRare } from './festival-rare';
export { festivalLoot } from './festival-loot';
export { advanceInkJob, inkEyesHit, type InkRuntime } from './ink-encounter-atoms';
export type { InkJob } from './ink-encounter-queue';

/** 執行節慶首領原子。首領跨關卡使用時仍沿用同一執行器。 */
function startBossAtom(
  atom: Extract<BossAtom, { type: 'FestivalEncounter' | 'InkEncounter' | 'SpringHops' }>, host: BossAtomHost,
): void {
  switch (atom.type) {
    case 'FestivalEncounter': startFestivalEncounterAtom(atom, host); break;
    case 'InkEncounter': startInkEncounterAtom(atom, host); break;
    case 'SpringHops': startSpringHops(host); break;
  }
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
