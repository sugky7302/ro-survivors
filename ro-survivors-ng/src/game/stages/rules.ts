import type { GrowthProfile } from '../characters/character-growth.rules';
import type { WalkGrid } from '@engine';
import type { StoryController, StoryMap, StoryRestoreState } from '../story';
import type { BattleEvent } from '../events/battle-event';
import type { BattleMapBounds } from '../runtime/battle-input';
import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';

/** 供劇情專屬首領演出共用目前的演員、事件及震動。 */
export interface StageEncounterHost<Actor> {
  readonly elapsedMs: number;
  storyActor?: Actor;
  readonly events: BattleEvent[];
  /** 使用同一模擬時鐘與事件佇列。 */
  emitShake(durationMs: number, magnitude: number): void;
}

/** 首領演出建立顯示物時，仍由模擬器分配唯一實體 ID。 */
export interface StageCueHost<Actor> {
  readonly simulation: StageEncounterHost<Actor>;
  readonly playerX: number;
  /** 使用當前關卡倍率建立獨立演員。 */
  createActor(id: string, x: number, y: number): Actor | undefined;
}

/** 依局型接管特定劇情首領。其他首領繼續由共用模擬器處理。 */
export interface StageEncounterHooks<Actor, BossAtom, BossAtomHost> {
  /** 專屬過場稍後啟動首領限時。續玩忽略早於終局階段的舊限時。 */
  readonly deferredMvpClock?: { readonly bossId: string; readonly earliestDeadlineSec: number };
  /** 前置機制可接管原子。回傳 true 表示已登記工作。 */
  startBossAtom?(atom: BossAtom, host: BossAtomHost): boolean;
  /** 依場地替換首領原本要召喚的物種。 */
  mapSummonId?(bossId: string, minionId: string): string;
  /** 共用模擬器已建立首領，加入實戰前呼叫。回傳 true 表示只播放演出。 */
  useStoryBossCue?(host: StageEncounterHost<Actor>, boss: Actor): boolean;
  /** 播放指定時間點的預備或命中演出。 */
  playStoryBossCue?(host: StageCueHost<Actor>, phase: 'windup' | 'impact', x: number, y: number): void;
  /** 確認實戰擊殺後，在既有音效位置覆寫劇情音量。 */
  storyDeathVolume?(monsterId: string): number | undefined;
}

/** 接在 v1 共用快照恢復之後，重新接上關卡劇情與已建立的實體。 */
export interface StageSnapshotHooks<StoryController, State> {
  /** 依已解碼的舊欄位及復原後的狀態調整本局劇情。 */
  restoreStory(story: StoryController, snapshot: RunSnapshotV1, state: State): void;
}

/** 以地圖格座標定義劇情的小地圖區域。 */
export interface StageMinimapArea {
  /** 由戰鬥頁依目前語系翻譯的區域名稱鍵。 */
  readonly nameKey: string;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** 同一步已登場的怪物位置及共用亂數。位置規則只需讀取這些資料。 */
export interface StageBossSpawnHost {
  readonly monsters: readonly {
    readonly dead: boolean;
    readonly x: number;
    readonly y: number;
    readonly def: { readonly group?: string };
  }[];
  readonly rng: () => number;
}

/** 依目前玩家位置與原局 RNG 排列獸潮。 */
export interface StageHordeSpawnHost {
  readonly playerX: number;
  readonly playerY: number;
  readonly rng: () => number;
}

/** 可接受每座圖騰獨立脈衝的現有怪物。 */
export interface TotemUnit {
  readonly defId: string;
  readonly dead: boolean;
  readonly x: number;
  readonly y: number;
  readonly isT3Unit: boolean;
  readonly statuses: { totemArmorMs: number };
  pyramidTotemPulseAtSec?: number;
}

/** 維持詞綴生成、脈衝及最後首領出場的相對順序。 */
export interface TotemSchedule {
  readonly script: { readonly runLengthSec: number; readonly bosses: readonly { readonly id: string }[] };
  readonly nextBossIndex: number;
  t3TotemTimerSec: number;
}

/** 讓關卡重用同一步的實體、時間及效果佇列。 */
export interface TotemHost<Unit extends TotemUnit> {
  readonly elapsedSec: number;
  readonly monsters: readonly Unit[];
  /** 通知單局清除詞綴單位。 */
  onDismissShaman?(unit: Unit): void;
  /** 將脈衝效果排入本步事件。 */
  emitFx(x: number, y: number, radius: number, sprite: string, durationMs: number): void;
}

/** 依目前生成時機提供關卡專屬的首領位置。回傳 undefined 時使用共用生成點。 */
export interface StageSpawningHooks<MonsterDef, StageWaveDefinition> {
  /** 擴充關卡在當局的原生遭遇旗標生效時採用原生波次資料。 */
  readonly nativeEncounterWaves?: true;
  /** 普通怪物只從與玩家出生點連通的區域生成。 */
  readonly connectedToStart?: boolean;
  /** 最終首領出場時保留當前小怪。 */
  readonly keepMobsForMvp?: true;
  /** 各座圖騰分別發出脈衝。詞綴單位使用連通的場地範圍。 */
  tickTotems?<Unit extends TotemUnit>(
    state: TotemSchedule, host: TotemHost<Unit>, casterIntervalSec: number,
    spawn: (scheduled: number) => Unit | undefined, recomputeDamage: (unit: Unit) => void,
  ): void;
  /** 提供普通怪物的原生血量、傷害及經驗結晶倍率。 */
  scaleMonster?(
    monster: MonsterDef, script: { readonly waves: readonly StageWaveDefinition[]; readonly runLengthSec: number },
    elapsed: number, hpDifficulty: number, damageDifficulty: number, elite: boolean,
  ): { readonly hp: number; readonly damage: number; readonly gems: number };
  /** 同一輪只建一次落點查詢。缺少有效落點時略過該隻怪物。 */
  prepareHordePoint?(host: StageHordeSpawnHost, bounds: BattleMapBounds):
    (index: number, count: number) => { readonly x: number; readonly y: number } | undefined;
  /** 使用同一步的 RNG 與已登場實體，避免改變後續生成順序。 */
  chooseBossSpawnPoint?(
    bossId: string,
    script: { readonly stageRampRules?: boolean },
    host: StageBossSpawnHost,
    bounds: Pick<BattleMapBounds, 'width' | 'height' | 'isWalkable'>,
  ): { readonly x: number; readonly y: number } | undefined;
}

/** 決定正式局的結算、升級及 v1 快照相容欄位。 */
export interface StageExpeditionRules {
  /** 保存首領、詞綴、地面掉落與玩家的專屬快照欄位。 */
  readonly nativeCombatSnapshot?: true;
  /** 打倒最終首領後清場，再吸取掉落。 */
  readonly clearMobsOnVictory?: true;
  /** 選完神祇後接續尚未處理的普通升級。 */
  readonly continueLevelPickerAfterDeity?: true;
  /** 召喚物的經驗結晶沿用關卡倍率。 */
  readonly scaleSummonGems?: true;
}

/** 劇情入口可與戰鬥共用地圖，由單局建立控制器。 */
export interface StageStory<StoryMap, StoryController> {
  /** 同一模組也支援一般戰鬥時，指定唯一的劇情入口 ID。 */
  readonly entryId?: string;
  readonly mapId: string;
  readonly completionBossId?: string;
  /** 一對一決鬥清除追兵，開局和續玩都採用固定傷害。 */
  readonly duelDamage?: Readonly<Partial<Record<string, number>>>;
  readonly bossHp?: Readonly<Partial<Record<string, number>>>;
  readonly minimapAreas?: readonly StageMinimapArea[];
  /** 地圖與碰撞載入完成後建立新局控制器。 */
  create(map: StoryMap, walkable: (x: number, y: number) => boolean, grid?: WalkGrid | null, hero?: GrowthProfile): StoryController;
}

/** 關卡的模擬能力。未提供的能力由共用規則處理，所有回呼只在當局有效。 */
export interface StageRules<Spawning, Story, Encounter, Snapshot> {
  readonly id: string;
  readonly aliases?: readonly string[];
  readonly spawning?: Spawning;
  readonly expedition?: StageExpeditionRules;
  readonly story?: Story;
  readonly encounter?: Encounter;
  readonly snapshot?: Snapshot;
}

/** 劇情借用單局的演員，額外的戰鬥欄位由建立者保留。 */
export interface StoryActor {
  readonly defId: string;
  readonly x: number;
  readonly y: number;
  readonly bossAttackAnimMs?: number;
}

/** 劇情掛鉤只能操作當局演員，不需要知道首領排程器或畫面介面。 */
interface StoryEncounter {
  /** 回傳真值時，這次生成只供演出使用。 */
  useStoryBossCue?<Actor extends StoryActor>(host: StageEncounterHost<Actor>, boss: Actor): boolean;
  /** 使用同一局的演員編號與事件佇列播放預備或命中演出。 */
  playStoryBossCue?<Actor extends StoryActor>(
    host: StageCueHost<Actor>, phase: 'windup' | 'impact', x: number, y: number,
  ): void;
  /** 回傳劇情專用音量。未指定時沿用一般音量。 */
  storyDeathVolume?(monsterId: string): number | undefined;
}

/** 劇情關卡以共用識別碼連接地圖、單局控制器與選用的舊存檔還原規則。 */
export interface StoryStage extends StageRules<
  never, StageStory<StoryMap, StoryController>, StoryEncounter, StageSnapshotHooks<StoryController, StoryRestoreState>
> {
  readonly story: StageStory<StoryMap, StoryController>;
}
