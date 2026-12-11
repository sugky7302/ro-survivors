import type { StageModule } from '../stage-module';
import { startKrakenEncounter } from './kraken-encounter';

/** 提供海底洞窟的場地設定。該關首領可在其他場地沿用同一套招式。 */
export const byalanStage: StageModule = {
  id: 'byalan',
  bgm: 'byalan',
  encounter: { startBossAtom: startKrakenEncounter },
};
