import type { BgmId } from '@web/adapters/audio';
import type { StageModule as GameplayStage } from '@game/stages';
import type { StagePresentation } from '@renderer';
export type { StageView, StageViewHost } from '@renderer';
export type { StageMinimapArea, StageSnapshotHooks } from '@game/stages';

/** 在遊戲規則上掛載畫面工廠、音樂與場景素材。 */
export interface StageModule extends GameplayStage, StagePresentation {
  readonly bgm?: BgmId;
}
