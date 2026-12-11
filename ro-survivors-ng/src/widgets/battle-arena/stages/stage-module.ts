import type { RunSnapshotV1 } from '@entities/run-session';

/** 區分保存進度用的關卡與載入素材用的地圖。別名保留在 stageId。 */
export interface StageContext {
  readonly stageId: string;
  readonly mapId: string;
  readonly isStory: boolean;
  readonly expandedContent: boolean;
}

/** 關卡可宣告的固定策略。省略時採戰場的共用規則。 */
export interface StagePolicies {
  readonly chestBaseCost?: number;
  readonly requireReachableSpawn?: boolean;
  readonly mvpLimitMs?: number;
  readonly pickAfterClear?: boolean;
  readonly bgm?: string;
}

/**
 * 指定各掛鉤的資料契約。第一個關卡遷移時由戰場核心綁定具體 host。
 * 每個欄位只供對應的掛鉤使用，呼叫端可獨立提供測試替身。
 */
export interface StagePorts {
  readonly script: unknown;
  readonly scriptInput: StageContext;
  readonly spawnScaleInput: StageContext;
  readonly spawnScale: unknown;
  readonly spawnPointInput: StageContext;
  readonly spawnPoint: { readonly x: number; readonly y: number };
  readonly bossSpawnInput: StageContext;
  readonly bossSpawnPlan: unknown;
  readonly bossRegistration: unknown;
  readonly initHost: StageContext;
  readonly stepHost: StageContext;
  readonly spawnControls: unknown;
  readonly bossHost: StageContext;
  readonly bossContext: object;
  readonly deathHost: StageContext;
  readonly finishHost: StageContext;
  readonly story: unknown;
  readonly snapshotHost: StageContext;
  readonly view: unknown;
}

/** 從正式快照保存或恢復關卡資料。恢復時實體和索引已建立。 */
export interface StageSnapshotHooks<Ports extends StagePorts> {
  /** 將關卡欄位寫入當前快照。 */
  capture(host: Ports['snapshotHost'], snapshot: RunSnapshotV1): RunSnapshotV1;
  /** 重新連接關卡快照內的實體。 */
  restore(host: Ports['snapshotHost'], snapshot: RunSnapshotV1): void;
}

/** 將專屬規則掛在固定模擬階段。缺少掛鉤時執行共用規則。 */
export interface StageModule<Ports extends StagePorts = StagePorts> {
  readonly id: string;
  readonly aliases?: readonly string[];
  readonly rules?: Readonly<StagePolicies>;
  readonly spawning?: {
    readonly resolveScript?: (script: Ports['script'], input: Ports['scriptInput']) => Ports['script'];
    readonly scaleMonster?: (input: Ports['spawnScaleInput'], base: Ports['spawnScale']) => Ports['spawnScale'];
    readonly choosePoint?: (input: Ports['spawnPointInput']) => Ports['spawnPoint'] | undefined;
    readonly planBossSpawn?: (input: Ports['bossSpawnInput']) => Ports['bossSpawnPlan'];
  };
  readonly encounter?: {
    readonly register?: (registry: Ports['bossRegistration']) => void;
    readonly initialize?: (host: Ports['initHost']) => void;
    readonly beforeSpawning?: (host: Ports['stepHost']) => Ports['spawnControls'];
    readonly buildBossContext?: (host: Ports['bossHost']) => Partial<Ports['bossContext']>;
    readonly mapSummonId?: (bossId: string, summonId: string) => string;
    readonly onDeath?: (host: Ports['deathHost']) => void;
    readonly onFinish?: (host: Ports['finishHost']) => void;
  };
  readonly story?: (context: StageContext) => Ports['story'];
  readonly snapshot?: StageSnapshotHooks<Ports>;
  readonly view?: (context: StageContext) => Ports['view'];
}
