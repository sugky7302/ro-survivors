/** 波次與計時狀態。 */
export interface BattleWaveState {
  readonly stageId: string;
  readonly mapId: string;
  readonly stageTier: import('../stages/stages.schema').StageTier;
  readonly elapsedMs: number;
  readonly runLengthMs: number;
  readonly waveIndex: number;
  readonly hordeActive: boolean;
  readonly hordeRemainingMs: number;
  readonly nextBossIndex: number;
  readonly nextBossId: string | null;
  readonly nextBossAtMs: number | null;
  readonly activeBossIds: readonly number[];
  readonly festivalRitual?: { readonly x: number; readonly y: number; readonly elapsedMs: number };
  readonly mvpEnrageAtMs: number | null;
  readonly mvpEnraged: boolean;
  /** 勝利後 15 秒撿寶倒數截止時間（與 elapsedMs 同軸；非撿寶階段為 null）。 */
  readonly lootUntilMs: number | null;
  readonly kills: number;
  readonly bossKills: number;
  readonly killsByMonster: Readonly<Record<string, number>>;
}
