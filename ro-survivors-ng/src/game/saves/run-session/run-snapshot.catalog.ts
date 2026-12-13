import festivalSnapshot from './data/festival-snapshot.data.json';
import snapshotStages from './data/snapshot-stages.data.json';
import type { FestivalSnapshotBoss } from './festival-snapshot.schema';
import type { RunSnapshotStage } from './snapshot-stages.schema';

export const FESTIVAL_BOSS_BALLS = festivalSnapshot.FESTIVAL_BOSS_BALLS as readonly FestivalSnapshotBoss[];

/** v1 存檔允許的關卡及只供匯入的劇情旗標。 */
export const RUN_SNAPSHOT_STAGES = snapshotStages.stages as readonly RunSnapshotStage[];
