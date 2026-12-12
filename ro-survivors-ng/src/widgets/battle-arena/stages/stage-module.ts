import type { BossAtom, MonsterDef } from '@entities/monster';
import type { Camera, Scene } from 'three';
import type { CharacterLook } from '@entities/character';
import type { RunSnapshotV1 } from '@entities/run-session';
import type { StageWaveDefinition } from '@entities/stage';
import type { BgmId } from '@shared/lib/audio';
import type { AssetManifest, PaperdollEquipmentLook } from '@shared/lib/assets';
import type { BattlePlayerAppearance } from '../lib/actors/battle-player-visuals';
import type { BossAtomHost } from '../model/boss-runtime/boss-atom-queue';
import type { BattleEvent, BattleMapBounds, BattleMonsterState, BattleState } from '../model/battle-state';
import type { StoryFrame } from '../model/story/story-frame';
import type { StoryController, StoryMap } from '../model/story/story-runtime';

/** 以既有世界場景建立一局專用的視覺資源。 */
export interface StageViewHost {
  readonly scene: Scene;
  readonly manifest: AssetManifest;
  readonly loadPaperdoll: (look: CharacterLook, parts: PaperdollEquipmentLook) => Promise<BattlePlayerAppearance | null>;
  readonly heightAt: (x: number, y: number) => number;
}

/** 依場景順序消費事件，並持有本關卡可獨立釋放的視覺資源。 */
export interface StageView {
  /** 回傳 true 表示本模組已呈現事件。 */
  handleEvent(event: BattleEvent): boolean;
  /** 推進特效與演員，即使當前影格無演員也會播放尚未結束的效果。 */
  render(frame: StoryFrame | undefined, camera: Camera, opacity: number, deltaMs: number): void;
  /** 場景卸載時釋放本關卡建立的物件。 */
  dispose(): void;
}

/** 供劇情專屬首領演出共用目前的演員、事件及震動。 */
export interface StageEncounterHost {
  readonly elapsedMs: number;
  storyActor?: BattleMonsterState;
  readonly events: BattleEvent[];
  /** 使用同一模擬時鐘與事件佇列。 */
  emitShake(durationMs: number, magnitude: number): void;
}

/** 首領演出建立顯示物時，仍由模擬器分配唯一實體 ID。 */
export interface StageCueHost {
  readonly simulation: StageEncounterHost;
  readonly playerX: number;
  /** 使用當前關卡倍率建立獨立演員。 */
  createActor(id: string, x: number, y: number): BattleMonsterState | undefined;
}

/** 依局型接管特定劇情首領。其他首領繼續由共用模擬器處理。 */
export interface StageEncounterHooks {
  /** 專屬過場稍後啟動首領限時。續玩忽略早於終局階段的舊限時。 */
  readonly deferredMvpClock?: { readonly bossId: string; readonly earliestDeadlineSec: number };
  /** 前置機制可接管原子。回傳 true 表示已登記工作。 */
  startBossAtom?(atom: BossAtom, host: BossAtomHost): boolean;
  /** 依場地替換首領原本要召喚的物種。 */
  mapSummonId?(bossId: string, minionId: string): string;
  /** 共用模擬器已建立首領，加入實戰前呼叫。回傳 true 表示只播放演出。 */
  useStoryBossCue?(host: StageEncounterHost, boss: BattleMonsterState): boolean;
  /** 播放指定時間點的預備或命中演出。 */
  playStoryBossCue?(host: StageCueHost, phase: 'windup' | 'impact', x: number, y: number): void;
  /** 確認實戰擊殺後，在既有音效位置覆寫劇情音量。 */
  storyDeathVolume?(monsterId: string): number | undefined;
}

/** 接在 v1 共用快照恢復之後，重新接上關卡劇情與已建立的實體。 */
export interface StageSnapshotHooks {
  /** 依已解碼的舊欄位及復原後的狀態調整本局劇情。 */
  restoreStory(story: StoryController, snapshot: RunSnapshotV1, state: BattleState): void;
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

/** 依目前生成時機提供關卡專屬的首領位置。回傳 undefined 時使用共用生成點。 */
export interface StageSpawningHooks {
  /** 擴充關卡在當局的原生遭遇旗標生效時採用原生波次資料。 */
  readonly nativeEncounterWaves?: true;
  /** 普通怪物只從與玩家出生點連通的區域生成。 */
  readonly connectedToStart?: boolean;
  /** 最終首領出場時保留當前小怪。 */
  readonly keepMobsForMvp?: true;
  /** 各座圖騰分別發出脈衝。詞綴單位使用連通的場地範圍。 */
  readonly separateTotemPulses?: true;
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

/** 關卡可以提供劇情、遭遇、專屬視覺及舊快照復原。缺少能力時採共用流程。 */
export interface StageModule {
  readonly id: string;
  readonly aliases?: readonly string[];
  readonly bgm?: BgmId;
  readonly spawning?: StageSpawningHooks;
  readonly expedition?: StageExpeditionRules;
  readonly mapFirePoints?: true;
  readonly bossEffectSprites?: readonly string[];
  readonly story?: {
    /** 同一模組也支援一般戰鬥時，指定唯一的劇情入口 ID。 */
    readonly entryId?: string;
    readonly mapId: string;
    readonly completionBossId?: string;
    readonly bossHp?: Readonly<Partial<Record<string, number>>>;
    readonly minimapAreas?: readonly StageMinimapArea[];
    /** 地圖與碰撞載入完成後建立新局控制器。 */
    create(map: StoryMap, walkable: (x: number, y: number) => boolean): StoryController;
  };
  readonly encounter?: StageEncounterHooks;
  readonly snapshot?: StageSnapshotHooks;
  readonly view?: (host: StageViewHost) => StageView;
}
