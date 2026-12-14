import type { BattleEvent, StoryFrame, CharacterLook } from '@game/presentation';
import type { BattlePlayerAppearance } from '../sprites/battle-player-visuals';
import type { AssetManifest } from '../resources/manifest.types';
import type { PaperdollEquipmentLook } from '../resources/paperdoll.types';
import type { Camera, Scene } from 'three';

/** 以既有世界場景建立一局專用的視覺資源。 */
export interface StageViewHost {
  readonly scene: Scene;
  readonly cameraYaw?: () => number;
  readonly hideTerrain?: () => void;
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

/** 以關卡識別碼選擇素材及演出工廠，不包含任何遊戲規則。 */
export interface StagePresentation {
  readonly mapFirePoints?: true;
  readonly bossEffectSprites?: readonly string[];
  readonly view?: (host: StageViewHost) => StageView;
}
